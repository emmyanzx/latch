import { NextRequest, NextResponse } from "next/server";
import { getRuntime, isDemoSeedId, resolveDeliveryRecord } from "@/lib/runtime";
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
  const { sandbox } = getRuntime();

  if (!sandbox || !isDemoSeedId(id)) {
    return NextResponse.json(
      { error: "Reset is only available for bundled sample deliveries in Sandbox mode" },
      { status: 400 },
    );
  }

  const resolved = await resolveDeliveryRecord(id, sessionId);
  if (!resolved) {
    return NextResponse.json({ error: "Demo seed not found" }, { status: 404 });
  }

  await sandbox.resetSessionInvoice(
    sessionId,
    resolved.record.paymentHash,
    BigInt(resolved.record.amountShannons),
    resolved.record.title,
  );

  const response = NextResponse.json({ ok: true, status: "Open" });
  attachSessionCookie(response, sessionId, isNew);
  return attachSandboxStateCookie(response, sessionId);
}
