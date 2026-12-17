import { NextRequest, NextResponse } from "next/server";
import { type Hex32, normalizeHex32, verifyPreimageMatchesHash } from "@/lib/crypto/vault";
import { formatFiberErrorMessage } from "@/lib/fiber/hex";
import {
  getDeliveryChannelSnapshot,
  getRuntime,
  getSeedDemoCredentials,
  isDemoSeedId,
  resolveDeliveryRecord,
} from "@/lib/runtime";
import {
  attachSandboxStateCookie,
  attachSessionCookie,
  getOrCreateSessionId,
  hydrateSandboxSessionFromRequest,
} from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const { sessionId, isNew } = getOrCreateSessionId(request);
  await hydrateSandboxSessionFromRequest(request, sessionId);
  const { fiber, repo, sandbox } = getRuntime();

  if (isDemoSeedId(id) && !sandbox) {
    return NextResponse.json(
      { error: "Static sandbox demo seeds are disabled while connected to live Fiber nodes" },
      { status: 400 },
    );
  }

  const resolved = await resolveDeliveryRecord(id, sessionId);
  if (!resolved) {
    return NextResponse.json({ error: "Delivery manifest not found" }, { status: 404 });
  }

  const { record, isSeed, scope } = resolved;

  let body: { paymentPreimage?: string; useDemoKey?: boolean };
  try {
    body = (await request.json()) as { paymentPreimage?: string; useDemoKey?: boolean };
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
  }

  let preimageRaw = body.paymentPreimage;
  if (isSeed && sandbox && body.useDemoKey && !preimageRaw) {
    const demoCreds = await getSeedDemoCredentials(record.id);
    preimageRaw = demoCreds?.preimage;
  }

  if (!preimageRaw || typeof preimageRaw !== "string") {
    return NextResponse.json(
      { error: "paymentPreimage is required to settle this Hold Invoice" },
      { status: 400 },
    );
  }

  const valid = await verifyPreimageMatchesHash(preimageRaw, record.paymentHash);
  if (!valid) {
    return NextResponse.json(
      {
        error:
          "Invalid paymentPreimage: SHA-256(preimage) does not match this Hold Invoice's payment_hash",
      },
      { status: 400 },
    );
  }

  const paymentPreimage = normalizeHex32(preimageRaw) as Hex32;

  try {
    const { rpcLog } = await fiber.settleInvoice(
      record.paymentHash,
      paymentPreimage,
      sessionId,
      scope,
    );

    if (!isSeed && rpcLog.length > 0) {
      await repo.appendRpcLog(record.id, rpcLog);
    }

    const [invoiceState, paymentState, channelSnapshot] = await Promise.all([
      fiber.getInvoice(record.paymentHash, sessionId, scope),
      fiber.getPayment(record.paymentHash, sessionId, scope).catch(() => null),
      getDeliveryChannelSnapshot(record, sessionId, scope),
    ]);

    const response = NextResponse.json({
      ok: true,
      invoiceStatus: invoiceState.status,
      paymentState,
      channelSnapshot,
    });
    attachSessionCookie(response, sessionId, isNew);
    return attachSandboxStateCookie(response, sessionId);
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : "Failed to settle Hold Invoice";
    return NextResponse.json(
      { error: formatFiberErrorMessage(rawMsg) },
      { status: 409 },
    );
  }
}
