import { NextRequest, NextResponse } from "next/server";
import { base64ToBytes, type Hex32, normalizeHex32 } from "@/lib/crypto/vault";
import { ckbToShannons, formatFiberErrorMessage, isHex32 } from "@/lib/fiber/hex";
import type { CkbInvoiceStatus } from "@/lib/fiber/types";
import { getAllSeedDeliveries, getRuntime, resolveDeliveryRecord } from "@/lib/runtime";
import {
  attachSessionCookie,
  getOrCreateSessionId,
  hydrateSandboxSessionFromRequest,
} from "@/lib/session";
import type { DeliveryRecord } from "@/lib/store/types";

export const dynamic = "force-dynamic";

const MAX_RAW_UPLOAD_BYTES = 2_621_440; // 2.5 MiB
const CUSTOM_ID_REGEX = /^lch_[0-9a-f]{32}$/;
const ALLOWED_PREVIEW_MIMES = new Set(["image/webp", "image/jpeg", "image/png"]);

interface DeliveryListItem extends DeliveryRecord {
  status: CkbInvoiceStatus;
}

export async function GET(request: NextRequest) {
  const { sessionId, isNew } = getOrCreateSessionId(request);
  await hydrateSandboxSessionFromRequest(request, sessionId);
  const { fiber, sandbox } = getRuntime();
  const idsParam = request.nextUrl.searchParams.get("ids") ?? "";

  const requestedIds = idsParam
    .split(",")
    .map((s) => s.trim())
    .filter((id) => CUSTOM_ID_REGEX.test(id))
    .slice(0, 60);

  const items: DeliveryListItem[] = [];

  // Privacy-preserving: ONLY return explicitly requested local custom IDs matching the active mode
  for (const id of requestedIds) {
    const resolved = await resolveDeliveryRecord(id, sessionId);
    if (!resolved) continue;
    if (resolved.record.fiberMode !== fiber.capabilities.mode) continue;
    let status: CkbInvoiceStatus = "Open";
    try {
      const inv = await fiber.getInvoice(resolved.record.paymentHash, sessionId, resolved.scope);
      status = inv.status;
    } catch {
      status = "Open";
    }
    items.push({ ...resolved.record, status });
  }

  // In Sandbox mode, also include the 3 session-scoped demo seeds
  if (sandbox) {
    const seeds = await getAllSeedDeliveries();
    for (const seed of seeds) {
      const synced = await sandbox.ensureSessionSeedInvoice(sessionId, {
        paymentHash: seed.paymentHash,
        amountShannons: BigInt(seed.amountShannons),
        description: seed.title,
      });
      items.push({
        ...seed,
        invoiceAddress: synced.invoiceAddress,
        status: synced.status,
      });
    }
  }

  const response = NextResponse.json({
    capabilities: fiber.capabilities,
    deliveries: items,
  });

  return attachSessionCookie(response, sessionId, isNew);
}

interface CreateDeliveryPayload {
  deliveryId?: string;
  title?: string;
  description?: string;
  creatorName?: string;
  filename?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  zipEntries?: Array<{ path: string; sizeBytes: number }>;
  amountCkb?: string;
  expirySeconds?: number;
  paymentHash?: string;
  cancelTokenHash?: string;
  plaintextSha256?: string;
  ivBase64?: string;
  ciphertextBase64?: string;
  previewBase64?: string;
  previewMimeType?: string;
}

export async function POST(request: NextRequest) {
  const { sessionId, isNew } = getOrCreateSessionId(request);
  const { fiber, repo } = getRuntime();

  let body: CreateDeliveryPayload;
  try {
    body = (await request.json()) as CreateDeliveryPayload;
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
  }

  if (!body.deliveryId || !CUSTOM_ID_REGEX.test(body.deliveryId)) {
    return NextResponse.json(
      { error: "deliveryId must match lch_<32 lowercase hex chars>" },
      { status: 400 },
    );
  }

  const existingDelivery = await repo.getDelivery(body.deliveryId);
  if (existingDelivery) {
    return NextResponse.json(
      { error: "A delivery manifest with this deliveryId already exists" },
      { status: 409 },
    );
  }

  const title = (body.title ?? "").trim();
  const filename = (body.filename ?? "").trim();
  if (!title || title.length > 140) {
    return NextResponse.json({ error: "Deliverable title is required (max 140 chars)" }, { status: 400 });
  }
  if (!filename || filename.length > 200) {
    return NextResponse.json({ error: "Original filename is required" }, { status: 400 });
  }

  if (
    !body.paymentHash ||
    !isHex32(body.paymentHash) ||
    !body.cancelTokenHash ||
    !isHex32(body.cancelTokenHash) ||
    !body.plaintextSha256 ||
    !isHex32(body.plaintextSha256)
  ) {
    return NextResponse.json(
      { error: "paymentHash, cancelTokenHash, and plaintextSha256 must be 32-byte 0x hex values" },
      { status: 400 },
    );
  }

  if (!body.ivBase64 || typeof body.ivBase64 !== "string") {
    return NextResponse.json({ error: "ivBase64 is required" }, { status: 400 });
  }

  let ivBytes: Uint8Array;
  try {
    ivBytes = base64ToBytes(body.ivBase64);
    if (ivBytes.byteLength !== 12) {
      return NextResponse.json({ error: "AES-GCM IV must be exactly 12 bytes" }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "ivBase64 is not valid base64" }, { status: 400 });
  }

  if (!body.ciphertextBase64 || typeof body.ciphertextBase64 !== "string") {
    return NextResponse.json({ error: "ciphertextBase64 is required" }, { status: 400 });
  }

  if (
    typeof body.fileSizeBytes === "number" &&
    (!Number.isInteger(body.fileSizeBytes) || body.fileSizeBytes < 0)
  ) {
    return NextResponse.json({ error: "fileSizeBytes must be a non-negative integer" }, { status: 400 });
  }

  if (
    typeof body.fileSizeBytes === "number" &&
    body.fileSizeBytes > MAX_RAW_UPLOAD_BYTES
  ) {
    return NextResponse.json(
      { error: "Deliverable exceeds the 2.5 MB MVP upload limit" },
      { status: 413 },
    );
  }

  // Fast base64 byte-size guard before decoding huge buffers
  const estimatedBytes = Math.ceil((body.ciphertextBase64.length * 3) / 4);
  if (estimatedBytes > MAX_RAW_UPLOAD_BYTES + 1024) {
    return NextResponse.json(
      { error: "Encrypted deliverable exceeds the 2.5 MB MVP upload limit" },
      { status: 413 },
    );
  }

  let ciphertextBytes: Uint8Array;
  try {
    ciphertextBytes = base64ToBytes(body.ciphertextBase64);
  } catch {
    return NextResponse.json({ error: "ciphertextBase64 is not valid base64" }, { status: 400 });
  }

  // AES-GCM appends a 16-byte authentication tag to plaintext
  if (ciphertextBytes.byteLength < 16) {
    return NextResponse.json(
      { error: "ciphertextBase64 is too short to be valid AES-256-GCM output" },
      { status: 400 },
    );
  }
  if (ciphertextBytes.byteLength > MAX_RAW_UPLOAD_BYTES + 16) {
    return NextResponse.json(
      { error: "Deliverable exceeds the 2.5 MB MVP upload limit" },
      { status: 413 },
    );
  }

  const canonicalFileSizeBytes = ciphertextBytes.byteLength - 16;

  let previewBytes: Uint8Array | undefined;
  let safePreviewMime: string | undefined;
  if (body.previewBase64) {
    const requestedPreviewMime = (body.previewMimeType ?? "image/webp").trim().toLowerCase();
    if (!ALLOWED_PREVIEW_MIMES.has(requestedPreviewMime)) {
      return NextResponse.json(
        { error: "previewMimeType must be image/webp, image/jpeg, or image/png" },
        { status: 400 },
      );
    }
    try {
      previewBytes = base64ToBytes(body.previewBase64);
      if (previewBytes.byteLength > 1_000_000) {
        return NextResponse.json({ error: "Watermarked preview image exceeds 1 MB cap" }, { status: 413 });
      }
      safePreviewMime = requestedPreviewMime;
    } catch {
      return NextResponse.json({ error: "previewBase64 is not valid base64" }, { status: 400 });
    }
  }

  let amountShannons: bigint;
  try {
    amountShannons = ckbToShannons(body.amountCkb ?? "");
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid CKB amount" },
      { status: 400 },
    );
  }

  const expirySeconds = Math.min(Math.max(Number(body.expirySeconds) || 3600, 300), 86400);
  const paymentHash = normalizeHex32(body.paymentHash) as Hex32;
  const cancelTokenHash = normalizeHex32(body.cancelTokenHash) as Hex32;
  const plaintextSha256 = normalizeHex32(body.plaintextSha256) as Hex32;

  try {
    const holdInvoice = await fiber.createHoldInvoice(
      {
        amountShannons,
        description: `Latch: ${title}`,
        paymentHash,
        expirySeconds,
      },
      sessionId,
      "global",
    );

    const record: DeliveryRecord = {
      id: body.deliveryId,
      isDemoSeed: false,
      title,
      description: (body.description ?? "").trim().slice(0, 600),
      creatorName: (body.creatorName ?? "Independent Creator").trim().slice(0, 80) || "Independent Creator",
      filename,
      mimeType: (body.mimeType ?? "application/octet-stream").trim() || "application/octet-stream",
      fileSizeBytes: canonicalFileSizeBytes,
      zipEntries: Array.isArray(body.zipEntries) ? body.zipEntries.slice(0, 200) : undefined,
      amountCkb: (body.amountCkb ?? "").trim(),
      amountShannons: amountShannons.toString(),
      currency: holdInvoice.currency,
      assetSymbol: "CKB",
      paymentHash,
      cancelTokenHash,
      plaintextSha256,
      ivBase64: body.ivBase64,
      invoiceAddress: holdInvoice.invoiceAddress,
      expirySeconds: holdInvoice.expirySeconds,
      finalExpiryDeltaMs: holdInvoice.finalExpiryDeltaMs,
      createdAtIso: new Date().toISOString(),
      fiberMode: fiber.capabilities.mode,
      hasPreviewImage: Boolean(previewBytes),
      previewMimeType: safePreviewMime,
      rpcLog: holdInvoice.rpcLog,
    };

    await repo.saveDelivery(record, ciphertextBytes, previewBytes);

    const response = NextResponse.json({ delivery: record }, { status: 201 });
    return attachSessionCookie(response, sessionId, isNew);
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : "Failed to issue Fiber Hold Invoice";
    return NextResponse.json(
      { error: formatFiberErrorMessage(rawMsg) },
      { status: 502 },
    );
  }
}
