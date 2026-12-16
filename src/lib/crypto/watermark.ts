import type { Hex32 } from "./vault";

const WATERMARKABLE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
]);

export async function createWatermarkedPreview(
  file: File,
  paymentHash: Hex32,
): Promise<{ previewBase64: string; mimeType: string } | null> {
  if (typeof document === "undefined" || !WATERMARKABLE_TYPES.has(file.type)) {
    return null;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image for preview watermarking"));
      el.src = objectUrl;
    });

    const maxEdge = 1200;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 600) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#F4F6F9";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    // Subtle flat scrim + diagonal repeating archival watermark
    ctx.fillStyle = "rgba(13, 21, 32, 0.14)";
    ctx.fillRect(0, 0, width, height);

    const shortHash = `${paymentHash.slice(0, 10)}..${paymentHash.slice(-6)}`;
    const watermarkText = `LATCH PREVIEW — UNPAID — ${shortHash}`;

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(-Math.PI / 6);
    const fontSize = Math.max(14, Math.round(width / 38));
    ctx.font = `600 ${fontSize}px "IBM Plex Mono", ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const stepX = Math.max(360, fontSize * 24);
    const stepY = Math.max(96, fontSize * 5.2);
    for (let y = -height * 1.2; y <= height * 1.2; y += stepY) {
      for (let x = -width * 1.2; x <= width * 1.2; x += stepX) {
        ctx.fillStyle = "rgba(13, 21, 32, 0.42)";
        ctx.fillText(watermarkText, x + 1, y + 1);
        ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
        ctx.fillText(watermarkText, x, y);
      }
    }
    ctx.restore();

    let dataUrl = canvas.toDataURL("image/webp", 0.78);
    let mimeType = "image/webp";
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      mimeType = "image/jpeg";
    }
    const comma = dataUrl.indexOf(",");
    if (comma < 0) return null;

    return {
      previewBase64: dataUrl.slice(comma + 1),
      mimeType,
    };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
