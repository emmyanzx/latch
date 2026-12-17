import { NextRequest, NextResponse } from "next/server";
import { verifyPreimageMatchesHash } from "@/lib/crypto/vault";
import { formatFiberErrorMessage } from "@/lib/fiber/hex";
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

  const resolved = await resolveDeliveryRecord(id, sessionId);
  if (!resolved) {
    return NextResponse.json({ error: "Delivery manifest not found" }, { status: 404 });
  }

  const { record, isSeed, scope } = resolved;

  let body: { creatorCancelToken?: string; useDemoKey?: boolean } = {};
  try {
    body = (await request.json()) as { creatorCancelToken?: string; useDemoKey?: boolean };
  } catch {
    body = {};
  }

  // Authenticate cancellation: custom deliveries require valid creatorCancelToken (never preimage!)
  const allowDemoCancel = Boolean(isSeed && sandbox && body.useDemoKey);
  if (!allowDemoCancel) {
    const tokenOk =
      typeof body.creatorCancelToken === "string" &&
      (await verifyPreimageMatchesHash(body.creatorCancelToken, record.cancelTokenHash));
    if (!tokenOk) {
      return NextResponse.json(
        {
          error:
            "Creator authorization required: supply the creatorCancelToken stored in your browser vault or .latchkey file.",
        },
        { status: 403 },
      );
    }
  }

  try {
    const cancelled = await fiber.cancelInvoice(record.paymentHash, sessionId, scope);
    if (!isSeed && cancelled.rpcLog.length > 0) {
      await repo.appendRpcLog(record.id, cancelled.rpcLog);
    }

    const [paymentState, channelSnapshot] = await Promise.all([
      fiber.getPayment(record.paymentHash, sessionId, scope).catch(() => null),
      getDeliveryChannelSnapshot(record, sessionId, scope),
    ]);

    const response = NextResponse.json({
      ok: true,
      invoiceStatus: cancelled.status,
      paymentState,
      channelSnapshot,
    });
    attachSessionCookie(response, sessionId, isNew);
    return attachSandboxStateCookie(response, sessionId);
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : "Failed to cancel Hold Invoice";
    return NextResponse.json(
      { error: formatFiberErrorMessage(rawMsg) },
      { status: 409 },
    );
  }
}
