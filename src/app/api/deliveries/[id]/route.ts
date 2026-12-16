import { NextRequest, NextResponse } from "next/server";
import {
  getDeliveryChannelSnapshot,
  getRuntime,
  isDemoSeedId,
  resolveDeliveryRecord,
} from "@/lib/runtime";
import { attachSessionCookie, getOrCreateSessionId } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const { sessionId, isNew } = getOrCreateSessionId(request);
  const { fiber, sandbox } = getRuntime();

  // In Live mode, static sandbox seeds are intentionally disabled (never reuse public preimages!)
  if (isDemoSeedId(id) && !sandbox) {
    const slug = id.replace(/^demo-/, "");
    const response = NextResponse.json({
      modeMismatch: true,
      slug,
      capabilities: fiber.capabilities,
      message:
        "Static sandbox demo seeds are disabled while connected to a live Fiber node. Launch a fresh live copy encrypted with a new random preimage instead.",
    });
    return attachSessionCookie(response, sessionId, isNew);
  }

  const resolved = await resolveDeliveryRecord(id, sessionId);
  if (!resolved) {
    return NextResponse.json({ error: "Delivery manifest not found" }, { status: 404 });
  }

  const { record, isSeed, scope } = resolved;

  try {
    const [invoiceState, paymentState, channelSnapshot, seedRpcLog] = await Promise.all([
      fiber.getInvoice(record.paymentHash, sessionId, scope),
      fiber.getPayment(record.paymentHash, sessionId, scope).catch(() => null),
      getDeliveryChannelSnapshot(record, sessionId, scope),
      isSeed && sandbox
        ? sandbox.getSessionInvoiceRpcLog(sessionId, record.paymentHash)
        : Promise.resolve([]),
    ]);

    const mergedDelivery =
      seedRpcLog.length > 0
        ? { ...record, rpcLog: [...record.rpcLog, ...seedRpcLog] }
        : record;

    const response = NextResponse.json({
      capabilities: fiber.capabilities,
      delivery: mergedDelivery,
      invoiceStatus: invoiceState.status,
      paymentState,
      channelSnapshot,
      demoRoleAvailable: Boolean(isSeed && sandbox),
    });

    return attachSessionCookie(response, sessionId, isNew);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not read live Hold Invoice state from Fiber node",
      },
      { status: 502 },
    );
  }
}
