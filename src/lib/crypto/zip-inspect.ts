export interface ZipManifestEntry {
  path: string;
  sizeBytes: number;
}

const EOCD_SIGNATURE = 0x06054b50;
const CD_SIGNATURE = 0x02014b50;
const MAX_ENTRIES = 200;

/**
 * Lightweight pure-TypeScript ZIP Central Directory reader.
 * Extracts file paths and uncompressed sizes without inflating file contents,
 * returning undefined cleanly on any non-ZIP or malformed buffer.
 */
export function inspectZipEntries(bytes: Uint8Array): ZipManifestEntry[] | undefined {
  if (bytes.byteLength < 22) return undefined;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const searchStart = Math.max(0, bytes.byteLength - 65557);
  let eocdOffset = -1;

  for (let pos = bytes.byteLength - 22; pos >= searchStart; pos -= 1) {
    if (view.getUint32(pos, true) === EOCD_SIGNATURE) {
      eocdOffset = pos;
      break;
    }
  }
  if (eocdOffset < 0) return undefined;

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  if (cdOffset + cdSize > bytes.byteLength || totalEntries === 0) {
    return undefined;
  }

  const decoder = new TextDecoder("utf-8", { fatal: false });
  const entries: ZipManifestEntry[] = [];
  let cursor = cdOffset;
  const cdEnd = cdOffset + cdSize;

  for (let i = 0; i < totalEntries && entries.length < MAX_ENTRIES; i += 1) {
    if (cursor + 46 > cdEnd || cursor + 46 > bytes.byteLength) return undefined;
    if (view.getUint32(cursor, true) !== CD_SIGNATURE) return undefined;

    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);

    const nameStart = cursor + 46;
    const nameEnd = nameStart + nameLen;
    if (nameEnd > bytes.byteLength) return undefined;

    const entryPath = decoder.decode(bytes.subarray(nameStart, nameEnd));
    if (entryPath && !entryPath.endsWith("/")) {
      entries.push({ path: entryPath, sizeBytes: uncompressedSize });
    }

    cursor = nameEnd + extraLen + commentLen;
  }

  return entries.length > 0 ? entries : undefined;
}
