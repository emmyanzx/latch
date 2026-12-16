import { NextRequest, NextResponse } from "next/server";
import { resolveDeliveryRecord, resolvePreviewBytes } from "@/lib/runtime";
import { getOrCreateSessionId } from "@/lib/session";

export const dynamic = "force-dynamic";

const ALLOWED_PREVIEW_MIMES = new Set(["image/webp", "image/jpeg", "image/png"]);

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

  const candidateMime = (resolved.record.previewMimeType || "image/webp").toLowerCase();
  const safeMime = ALLOWED_PREVIEW_MIMES.has(candidateMime) ? candidateMime : "image/webp";

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": safeMime,
      "Content-Length": String(bytes.byteLength),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "no-store",
    },
  });
}
