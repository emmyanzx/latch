import { NextRequest, NextResponse } from "next/server";
import { getRuntime } from "@/lib/runtime";
import {
  attachSessionCookie,
  getOrCreateSessionId,
  hydrateSandboxSessionFromRequest,
} from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { sessionId, isNew } = getOrCreateSessionId(request);
  await hydrateSandboxSessionFromRequest(request, sessionId);
  const { fiber, repo } = getRuntime();

  const [creatorNode, payerNode, creatorChannels, payerChannels] = await Promise.all([
    fiber.getNodeInfo("creator", sessionId),
    fiber.capabilities.hasPayerNode ? fiber.getNodeInfo("payer", sessionId) : Promise.resolve(null),
    fiber.listChannels("creator", sessionId),
    fiber.capabilities.hasPayerNode ? fiber.listChannels("payer", sessionId) : Promise.resolve([]),
  ]);

  const response = NextResponse.json({
    capabilities: fiber.capabilities,
    storageBackend: repo.backend,
    creator: {
      node: creatorNode,
      channels: creatorChannels,
    },
    payer: {
      node: payerNode,
      channels: payerChannels,
    },
  });

  return attachSessionCookie(response, sessionId, isNew);
}
