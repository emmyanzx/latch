import { NextResponse } from "next/server";
import { getSeedRawAsset } from "@/lib/demo/seeds";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const asset = await getSeedRawAsset(slug);
  if (!asset) {
    return NextResponse.json({ error: "Demo asset not found" }, { status: 404 });
  }

  return new NextResponse(Buffer.from(asset.bytes), {
    status: 200,
    headers: {
      "Content-Type": asset.mimeType,
      "Content-Length": String(asset.bytes.byteLength),
      "X-Latch-Title": encodeURIComponent(asset.title),
      "X-Latch-Description": encodeURIComponent(asset.description),
      "X-Latch-Creator": encodeURIComponent(asset.creatorName),
      "X-Latch-Filename": encodeURIComponent(asset.filename),
      "X-Latch-Amount-Ckb": asset.amountCkb,
      "Cache-Control": "no-store",
    },
  });
}
