import { describe, expect, it } from "vitest";
import { inspectZipEntries } from "@/lib/crypto/zip-inspect";

function createMinimalStoreZip(files: Array<{ name: string; content: string }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const cdHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cdHeader.set(nameBytes, 46);
    centralParts.push(cdHeader);

    offset += localHeader.length + dataBytes.length;
  }

  const cdOffset = offset;
  const cdSize = centralParts.reduce((sum, p) => sum + p.length, 0);

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdOffset, true);

  const totalSize = offset + cdSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

describe("ZIP archive central-directory manifest reader", () => {
  it("extracts paths and uncompressed byte sizes from a valid ZIP buffer", () => {
    const zip = createMinimalStoreZip([
      { name: "brand/logo.svg", content: "<svg></svg>" },
      { name: "brand/README.txt", content: "Kora brand usage guidelines" },
    ]);

    expect(inspectZipEntries(zip)).toEqual([
      { path: "brand/logo.svg", sizeBytes: 11 },
      { path: "brand/README.txt", sizeBytes: 27 },
    ]);
  });

  it("returns undefined without throwing on non-ZIP or truncated binary payloads", () => {
    expect(inspectZipEntries(new TextEncoder().encode("not a zip archive at all"))).toBeUndefined();
    expect(inspectZipEntries(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBeUndefined();
    expect(inspectZipEntries(new Uint8Array(0))).toBeUndefined();
  });
});
