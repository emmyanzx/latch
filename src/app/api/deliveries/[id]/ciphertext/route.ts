import { NextResponse } from "next/server";
import { resolveCiphertextBytes } from "@/lib/runtime";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const bytes = await resolveCiphertextBytes(id);
  if (!bytes) {
    return NextResponse.json({ error: "Encrypted deliverable not found" }, { status: 404 });
  }

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `attachment; filename="${id.replace(/[^a-zA-Z0-9_-]/g, "")}.latch.enc"`,
      "Cache-Control": "no-store",
    },
  });
}
