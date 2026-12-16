import { NextRequest, NextResponse } from "next/server";
import { isRuntimeRpcOverrideAllowed, setRuntimeRpcOverride } from "@/lib/runtime";
import { attachSessionCookie, getOrCreateSessionId } from "@/lib/session";

export const dynamic = "force-dynamic";

function validateHttpUrl(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") {
    throw new Error("RPC URL must be a string");
  }
  const parsed = new URL(value.trim());
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("RPC URL must start with http:// or https://");
  }
  return parsed.toString().replace(/\/+$/, "");
}

export async function POST(request: NextRequest) {
  if (!isRuntimeRpcOverrideAllowed()) {
    return NextResponse.json(
      {
        error:
          "Runtime RPC URL overrides are disabled on public deployments to prevent SSRF. Set LATCH_ALLOW_RUNTIME_RPC=true on localhost to connect local fnn nodes interactively.",
      },
      { status: 403 },
    );
  }

  const { sessionId, isNew } = getOrCreateSessionId(request);

  try {
    const body = (await request.json()) as {
      creatorRpcUrl?: string | null;
      payerRpcUrl?: string | null;
      resetToSandbox?: boolean;
    };

    if (body.resetToSandbox) {
      const rt = setRuntimeRpcOverride({ creatorRpcUrl: null, payerRpcUrl: null });
      return attachSessionCookie(
        NextResponse.json({ ok: true, capabilities: rt.fiber.capabilities }),
        sessionId,
        isNew,
      );
    }

    const creatorRpcUrl = validateHttpUrl(body.creatorRpcUrl);
    const payerRpcUrl = validateHttpUrl(body.payerRpcUrl);

    if (!creatorRpcUrl && payerRpcUrl) {
      return NextResponse.json(
        { error: "Provide Creator RPC URL when configuring a Payer RPC URL" },
        { status: 400 },
      );
    }

    const rt = setRuntimeRpcOverride({ creatorRpcUrl, payerRpcUrl });
    const [creatorNode, payerNode] = await Promise.all([
      rt.fiber.getNodeInfo("creator", sessionId),
      rt.fiber.capabilities.hasPayerNode
        ? rt.fiber.getNodeInfo("payer", sessionId)
        : Promise.resolve(null),
    ]);

    return attachSessionCookie(
      NextResponse.json({
        ok: true,
        capabilities: rt.fiber.capabilities,
        creatorNode,
        payerNode,
      }),
      sessionId,
      isNew,
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid RPC configuration" },
      { status: 400 },
    );
  }
}
