import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import type { NextRequest, NextResponse } from "next/server";
import type { SandboxSessionState } from "@/lib/fiber/types";
import { getRuntime } from "@/lib/runtime";

export const SESSION_COOKIE_NAME = "latch_sid";
export const SANDBOX_STATE_COOKIE_NAME = "latch_sbx";
const SID_REGEX = /^lchs_[0-9a-f]{16}$/;
const MAX_COOKIE_CHARS = 3600;
const MAX_INFLATED_BYTES = 65_536;

function getCookieSigningSecret(): string {
  return (
    process.env.LATCH_COOKIE_SECRET ||
    process.env.VERCEL_PROJECT_ID ||
    "latch-fiber-v1-sandbox-cookie-key"
  );
}

function signPayload(payloadB64: string): string {
  return createHmac("sha256", getCookieSigningSecret())
    .update(payloadB64)
    .digest()
    .subarray(0, 16)
    .toString("base64url");
}

function buildCookieString(state: SandboxSessionState): string {
  const compressed = deflateRawSync(Buffer.from(JSON.stringify(state), "utf8"));
  const payloadB64 = compressed.toString("base64url");
  const sig = signPayload(payloadB64);
  return `v1.${payloadB64}.${sig}`;
}

export function encodeSandboxStateCookie(state: SandboxSessionState): string | null {
  try {
    const full = buildCookieString(state);
    if (full.length <= MAX_COOKIE_CHARS) return full;

    // Trim RPC logs to last 3 entries per invoice if approaching browser 4 KB cookie cap
    const trimmedLogs: SandboxSessionState = {
      ...state,
      invoices: Object.fromEntries(
        Object.entries(state.invoices).map(([k, inv]) => [
          k,
          { ...inv, rpcLog: inv.rpcLog ? inv.rpcLog.slice(-3) : undefined },
        ]),
      ),
    };
    const medium = buildCookieString(trimmedLogs);
    if (medium.length <= MAX_COOKIE_CHARS) return medium;

    // Last resort: preserve balances and statuses without RPC logs
    const minimal: SandboxSessionState = {
      ...state,
      invoices: Object.fromEntries(
        Object.entries(state.invoices).map(([k, inv]) => [k, { ...inv, rpcLog: undefined }]),
      ),
    };
    const compact = buildCookieString(minimal);
    return compact.length <= MAX_COOKIE_CHARS ? compact : null;
  } catch {
    return null;
  }
}

export function decodeSandboxStateCookie(
  raw: string | undefined,
  expectedSessionId: string,
): SandboxSessionState | null {
  if (!raw || raw.length > 4096) return null;
  const parts = raw.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return null;

  const [, payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  try {
    const expectedSig = signPayload(payloadB64);
    const a = Buffer.from(providedSig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return null;
    }

    const inflated = inflateRawSync(Buffer.from(payloadB64, "base64url"), {
      maxOutputLength: MAX_INFLATED_BYTES,
    });
    const parsed = JSON.parse(inflated.toString("utf8")) as SandboxSessionState;

    if (
      !parsed ||
      typeof parsed !== "object" ||
      parsed.sessionId !== expectedSessionId ||
      typeof parsed.clientLocalShannons !== "string" ||
      typeof parsed.clientOfferedTlcShannons !== "string" ||
      typeof parsed.creatorLocalShannons !== "string" ||
      typeof parsed.creatorReceivedTlcShannons !== "string" ||
      !parsed.invoices ||
      typeof parsed.invoices !== "object"
    ) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function getLatestInvoiceTimestamp(state: SandboxSessionState): number {
  let latest = 0;
  for (const inv of Object.values(state.invoices)) {
    if (inv && typeof inv.updatedAtMs === "number" && inv.updatedAtMs > latest) {
      latest = inv.updatedAtMs;
    }
  }
  return latest;
}

/**
 * Hydrates a cold Vercel Serverless instance's `/tmp` sandbox session from the signed `latch_sbx`
 * cookie whenever running on `ephemeral-tmp` storage so multi-container GET/POST calls stay in sync.
 */
export async function hydrateSandboxSessionFromRequest(
  request: NextRequest,
  sessionId: string,
): Promise<void> {
  const { repo, sandbox } = getRuntime();
  if (!sandbox || repo.backend !== "ephemeral-tmp") return;

  const rawCookie = request.cookies.get(SANDBOX_STATE_COOKIE_NAME)?.value;
  const fromCookie = decodeSandboxStateCookie(rawCookie, sessionId);
  if (!fromCookie) return;

  const local = await repo.getSandboxSession(sessionId);
  if (!local) {
    await repo.saveSandboxSession(sessionId, fromCookie);
    return;
  }

  const cookieRev = fromCookie.revision ?? 0;
  const localRev = local.revision ?? 0;
  if (
    cookieRev > localRev ||
    (cookieRev === localRev && getLatestInvoiceTimestamp(fromCookie) > getLatestInvoiceTimestamp(local))
  ) {
    await repo.saveSandboxSession(sessionId, fromCookie);
  }
}

/**
 * Persists the latest mutated SandboxSessionState into a compact signed HttpOnly cookie when
 * running on `ephemeral-tmp` serverless storage (called only by mutating POST routes so polling
 * GETs can never overwrite newer mutations).
 */
export async function attachSandboxStateCookie<T extends NextResponse>(
  response: T,
  sessionId: string,
): Promise<T> {
  const { repo, sandbox } = getRuntime();
  if (!sandbox || repo.backend !== "ephemeral-tmp") return response;

  const current = await repo.getSandboxSession(sessionId);
  if (!current) return response;

  const encoded = encodeSandboxStateCookie(current);
  if (!encoded) return response;

  response.cookies.set(SANDBOX_STATE_COOKIE_NAME, encoded, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
  return response;
}

export function getOrCreateSessionId(request: NextRequest): {
  sessionId: string;
  isNew: boolean;
} {
  const existing = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (existing && SID_REGEX.test(existing)) {
    return { sessionId: existing, isNew: false };
  }
  const sessionId = `lchs_${randomBytes(8).toString("hex")}`;
  return { sessionId, isNew: true };
}

export function attachSessionCookie<T extends NextResponse>(
  response: T,
  sessionId: string,
  isNew: boolean,
): T {
  if (isNew) {
    response.cookies.set(SESSION_COOKIE_NAME, sessionId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  }
  return response;
}
