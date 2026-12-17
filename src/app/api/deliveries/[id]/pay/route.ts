import { NextRequest, NextResponse } from "next/server";
import { formatFiberErrorMessage } from "@/lib/fiber/hex";
import { PayerNodeUnavailableError } from "@/lib/fiber/live-adapter";
import {
  getDeliveryChannelSnapshot,
  getRuntime,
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

  if (!fiber.capabilities.hasPayerNode) {
    return NextResponse.json(
      {
        error: new PayerNodeUnavailableError().message,
      },
      { status: 400 },
    );
  }

  const resolved = await resolveDeliveryRecord(id, sessionId);
  if (!resolved) {
    return NextResponse.json({ error: "Delivery manifest not found" }, { status: 404 });
  }

  const { record, isSeed, scope } = resolved;

  try {
    const paymentState = await fiber.sendPayment(
      record.invoiceAddress,
      record.paymentHash,
      BigInt(record.amountShannons),
      sessionId,
      scope,
    );

    if (!isSeed && paymentState.rpcLog.length > 0) {
      await repo.appendRpcLog(record.id, paymentState.rpcLog);
    }

    const [invoiceState, channelSnapshot] = await Promise.all([
      fiber.getInvoice(record.paymentHash, sessionId, scope),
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
    const status = error instanceof PayerNodeUnavailableError ? 400 : 409;
    const rawMsg =
      error instanceof Error ? error.message : "Failed to lock payment on Nervos Fiber";
    return NextResponse.json(
      { error: formatFiberErrorMessage(rawMsg) },
      { status },
    );
  }
}
