import { NextRequest, NextResponse } from "next/server";
import { getRuntime } from "@/lib/runtime";
import { attachSessionCookie, getOrCreateSessionId } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { sessionId, isNew } = getOrCreateSessionId(request);
  const { fiber, repo } = getRuntime();

  const response = NextResponse.json({
    ok: true,
    mode: fiber.capabilities.mode,
    hasPayerNode: fiber.capabilities.hasPayerNode,
    currency: fiber.capabilities.currency,
    allowRuntimeRpc: fiber.capabilities.allowRuntimeRpc,
    storageBackend: repo.backend,
  });

  return attachSessionCookie(response, sessionId, isNew);
}
