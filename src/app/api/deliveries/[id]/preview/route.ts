import { NextRequest, NextResponse } from "next/server";
import { resolveDeliveryRecord, resolvePreviewBytes } from "@/lib/runtime";
import { getOrCreateSessionId } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const { sessionId } = getOrCreateSessionId(request);
  const [resolved, bytes] = await Promise.all([
    resolveDeliveryRecord(id, sessionId),
    resolvePreviewBytes(id),
  ]);

  if (!resolved || !bytes) {
    return NextResponse.json({ error: "Preview image not available" }, { status: 404 });
  }

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": resolved.record.previewMimeType || "image/webp",
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "no-store",
    },
  });
}
