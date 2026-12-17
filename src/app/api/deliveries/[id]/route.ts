import { NextRequest, NextResponse } from "next/server";
import { formatFiberErrorMessage } from "@/lib/fiber/hex";
import {
  getDeliveryChannelSnapshot,
  getRuntime,
  isDemoSeedId,
  resolveDeliveryRecord,
} from "@/lib/runtime";
import {
  attachSessionCookie,
  getOrCreateSessionId,
  hydrateSandboxSessionFromRequest,
} from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const { sessionId, isNew } = getOrCreateSessionId(request);
  await hydrateSandboxSessionFromRequest(request, sessionId);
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

  // Guard cross-mode custom links (e.g. opening a Sandbox delivery while in Live Fiber mode)
  if (!isSeed && record.fiberMode !== fiber.capabilities.mode) {
    const createdLabel = record.fiberMode === "live" ? "Live Fiber" : "Demo Sandbox";
    const activeLabel = fiber.capabilities.mode === "live" ? "Live Fiber" : "Demo Sandbox";
    const response = NextResponse.json({
      modeMismatch: true,
      recordMode: record.fiberMode,
      recordTitle: record.title,
      capabilities: fiber.capabilities,
      message: `“${record.title}” was created in ${createdLabel} mode, while Latch is currently running in ${activeLabel} mode. Switch modes on the Network page to open or settle it.`,
    });
    return attachSessionCookie(response, sessionId, isNew);
  }

  try {
    const [invoiceState, paymentState, channelSnapshot, seedRpcLog, payerNode] = await Promise.all([
      fiber.getInvoice(record.paymentHash, sessionId, scope),
      fiber.getPayment(record.paymentHash, sessionId, scope).catch(() => null),
      getDeliveryChannelSnapshot(record, sessionId, scope),
      isSeed && sandbox
        ? sandbox.getSessionInvoiceRpcLog(sessionId, record.paymentHash)
        : Promise.resolve([]),
      fiber.capabilities.hasPayerNode
        ? fiber.getNodeInfo("payer", sessionId).catch(() => null)
        : Promise.resolve(null),
    ]);

    const mergedDelivery =
      seedRpcLog.length > 0
        ? { ...record, rpcLog: [...record.rpcLog, ...seedRpcLog] }
        : record;

    const payerWallet = payerNode
      ? {
          name:
            payerNode.nodeName ||
            (fiber.capabilities.mode === "live" ? "Connected Fiber Node" : "Demo Sandbox Wallet"),
          pubkey: payerNode.pubkey,
          rpcUrlLabel: payerNode.rpcUrlLabel,
          reachable: payerNode.reachable,
          mode: fiber.capabilities.mode,
        }
      : null;

    const response = NextResponse.json({
      capabilities: fiber.capabilities,
      delivery: mergedDelivery,
      invoiceStatus: invoiceState.status,
      paymentState,
      channelSnapshot,
      payerWallet,
      demoRoleAvailable: Boolean(isSeed && sandbox),
    });

    return attachSessionCookie(response, sessionId, isNew);
  } catch (error) {
    const rawMsg =
      error instanceof Error
        ? error.message
        : "Could not read live Hold Invoice state from Fiber node";
    return NextResponse.json(
      { error: formatFiberErrorMessage(rawMsg) },
      { status: 502 },
    );
  }
}
