export type Hex32 = `0x${string}`;

export type LatchCryptoErrorCode =
  | "INVALID_HEX"
  | "INVALID_BASE64"
  | "PREIMAGE_MISMATCH"
  | "DECRYPT_FAILED"
  | "PLAINTEXT_HASH_MISMATCH"
  | "INVALID_RECOVERY_KEY";

export class LatchCryptoError extends Error {
  readonly code: LatchCryptoErrorCode;

  constructor(code: LatchCryptoErrorCode, message: string) {
    super(message);
    this.name = "LatchCryptoError";
    this.code = code;
  }
}

export interface DeliveryCredentials {
  deliveryId: string;
  preimage: Hex32;
  paymentHash: Hex32;
  creatorCancelToken: Hex32;
  cancelTokenHash: Hex32;
}

export interface RecoveryKeyFile {
  version: 1;
  deliveryId: string;
  paymentHash: Hex32;
  preimage: Hex32;
  creatorCancelToken: Hex32;
}

export interface SealedPayload {
  ciphertext: Uint8Array;
  ivBase64: string;
  plaintextSha256: Hex32;
}

export interface UnsealVerification {
  preimageFormatValid: boolean;
  paymentHashMatched: boolean;
  keyDerived: boolean;
  gcmAuthenticated: boolean;
  plaintextHashMatched: boolean;
}

export interface UnsealResult {
  plaintext: Uint8Array;
  plaintextSha256: Hex32;
  verification: UnsealVerification;
}

const HKDF_INFO = "latch-v1-aes256gcm";
const HEX32_REGEX = /^0x[0-9a-fA-F]{64}$/;
const DELIVERY_ID_REGEX = /^(lch_[0-9a-f]{32}|demo-[a-z0-9-]+)$/;

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("WebCrypto SubtleCrypto is unavailable in this environment");
  }
  return subtle;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function bytesToHex(bytes: Uint8Array, withPrefix = true): string {
  let out = withPrefix ? "0x" : "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const normalized = hex.startsWith("0x") || hex.startsWith("0X") ? hex.slice(2) : hex;
  if (normalized.length === 0 || normalized.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(normalized)) {
    throw new LatchCryptoError("INVALID_HEX", "Expected a valid even-length hex string");
  }
  const bytes = new Uint8Array(normalized.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(normalized.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function normalizeHex32(value: string): Hex32 {
  const trimmed = value.trim();
  if (!HEX32_REGEX.test(trimmed)) {
    throw new LatchCryptoError("INVALID_HEX", "Expected a 32-byte 0x-prefixed hex value");
  }
  return `0x${trimmed.slice(2).toLowerCase()}`;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

const STRICT_BASE64_REGEX = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

export function base64ToBytes(base64: string): Uint8Array {
  if (
    typeof base64 !== "string" ||
    base64.length === 0 ||
    base64.length % 4 !== 0 ||
    !STRICT_BASE64_REGEX.test(base64)
  ) {
    throw new LatchCryptoError("INVALID_BASE64", "Expected a valid standard base64 string");
  }
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(base64, "base64"));
  }
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function computeSha256Hex(bytes: Uint8Array): Promise<Hex32> {
  const digest = await getSubtle().digest("SHA-256", toArrayBuffer(bytes));
  return bytesToHex(new Uint8Array(digest), true) as Hex32;
}

export async function verifyPreimageMatchesHash(
  preimage: string,
  paymentHash: string,
): Promise<boolean> {
  try {
    const normPreimage = normalizeHex32(preimage);
    const normHash = normalizeHex32(paymentHash);
    const computed = await computeSha256Hex(hexToBytes(normPreimage));
    return computed === normHash;
  } catch {
    return false;
  }
}

export async function generateDeliveryCredentials(): Promise<DeliveryCredentials> {
  const idBytes = new Uint8Array(16);
  const preimageBytes = new Uint8Array(32);
  const cancelTokenBytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(idBytes);
  globalThis.crypto.getRandomValues(preimageBytes);
  globalThis.crypto.getRandomValues(cancelTokenBytes);

  const deliveryId = `lch_${bytesToHex(idBytes, false)}`;
  const preimage = bytesToHex(preimageBytes, true) as Hex32;
  const creatorCancelToken = bytesToHex(cancelTokenBytes, true) as Hex32;
  const [paymentHash, cancelTokenHash] = await Promise.all([
    computeSha256Hex(preimageBytes),
    computeSha256Hex(cancelTokenBytes),
  ]);

  return {
    deliveryId,
    preimage,
    paymentHash,
    creatorCancelToken,
    cancelTokenHash,
  };
}

async function deriveAesGcmKey(preimage: Hex32, deliveryId: string): Promise<CryptoKey> {
  const subtle = getSubtle();
  const encoder = new TextEncoder();
  const ikm = await subtle.importKey(
    "raw",
    toArrayBuffer(hexToBytes(preimage)),
    { name: "HKDF" },
    false,
    ["deriveKey"],
  );

  return subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: toArrayBuffer(encoder.encode(deliveryId)),
      info: toArrayBuffer(encoder.encode(HKDF_INFO)),
    },
    ikm,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function sealFile(input: {
  deliveryId: string;
  preimage: Hex32;
  paymentHash: Hex32;
  plaintext: Uint8Array;
  deterministicIv?: Uint8Array;
}): Promise<SealedPayload> {
  const normPreimage = normalizeHex32(input.preimage);
  const normHash = normalizeHex32(input.paymentHash);
  const matches = await verifyPreimageMatchesHash(normPreimage, normHash);
  if (!matches) {
    throw new LatchCryptoError("PREIMAGE_MISMATCH", "Preimage SHA-256 does not match paymentHash");
  }

  const plaintextSha256 = await computeSha256Hex(input.plaintext);
  const key = await deriveAesGcmKey(normPreimage, input.deliveryId);
  const iv = input.deterministicIv ? new Uint8Array(input.deterministicIv) : new Uint8Array(12);
  if (!input.deterministicIv) {
    globalThis.crypto.getRandomValues(iv);
  }
  const aad = new TextEncoder().encode(`${input.deliveryId}:${normHash}`);

  const encrypted = await getSubtle().encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(aad),
    },
    key,
    toArrayBuffer(input.plaintext),
  );

  return {
    ciphertext: new Uint8Array(encrypted),
    ivBase64: bytesToBase64(iv),
    plaintextSha256,
  };
}

export async function unsealFile(input: {
  deliveryId: string;
  preimage: string;
  paymentHash: string;
  ivBase64: string;
  ciphertext: Uint8Array;
  expectedPlaintextSha256: string;
}): Promise<UnsealResult> {
  let normPreimage: Hex32;
  let normHash: Hex32;
  let normExpectedPlaintext: Hex32;
  try {
    normPreimage = normalizeHex32(input.preimage);
    normHash = normalizeHex32(input.paymentHash);
    normExpectedPlaintext = normalizeHex32(input.expectedPlaintextSha256);
  } catch {
    throw new LatchCryptoError("INVALID_HEX", "Preimage or manifest hashes are not valid 32-byte hex values");
  }

  const paymentHashMatched = await verifyPreimageMatchesHash(normPreimage, normHash);
  if (!paymentHashMatched) {
    throw new LatchCryptoError(
      "PREIMAGE_MISMATCH",
      "SHA-256(preimage) does not equal the Fiber Hold Invoice payment_hash",
    );
  }

  const key = await deriveAesGcmKey(normPreimage, input.deliveryId);
  const iv = base64ToBytes(input.ivBase64);
  if (iv.byteLength !== 12) {
    throw new LatchCryptoError("INVALID_BASE64", "AES-GCM IV must decode to exactly 12 bytes");
  }
  const aad = new TextEncoder().encode(`${input.deliveryId}:${normHash}`);

  let decrypted: ArrayBuffer;
  try {
    decrypted = await getSubtle().decrypt(
      {
        name: "AES-GCM",
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(aad),
      },
      key,
      toArrayBuffer(input.ciphertext),
    );
  } catch {
    throw new LatchCryptoError(
      "DECRYPT_FAILED",
      "AES-256-GCM authentication failed — ciphertext, IV, or delivery binding was altered",
    );
  }

  const plaintext = new Uint8Array(decrypted);
  const actualPlaintextSha256 = await computeSha256Hex(plaintext);
  if (actualPlaintextSha256 !== normExpectedPlaintext) {
    throw new LatchCryptoError(
      "PLAINTEXT_HASH_MISMATCH",
      "Decrypted file SHA-256 does not match the manifest plaintext commitment",
    );
  }

  return {
    plaintext,
    plaintextSha256: actualPlaintextSha256,
    verification: {
      preimageFormatValid: true,
      paymentHashMatched: true,
      keyDerived: true,
      gcmAuthenticated: true,
      plaintextHashMatched: true,
    },
  };
}

export function serializeRecoveryKey(cred: RecoveryKeyFile): string {
  return JSON.stringify(
    {
      version: 1,
      deliveryId: cred.deliveryId,
      paymentHash: normalizeHex32(cred.paymentHash),
      preimage: normalizeHex32(cred.preimage),
      creatorCancelToken: normalizeHex32(cred.creatorCancelToken),
    },
    null,
    2,
  );
}

export function parseRecoveryKey(raw: string): RecoveryKeyFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new LatchCryptoError("INVALID_RECOVERY_KEY", "Recovery key file is not valid JSON");
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new LatchCryptoError("INVALID_RECOVERY_KEY", "Recovery key payload must be a JSON object");
  }

  const record = parsed as Record<string, unknown>;
  if (
    record.version !== 1 ||
    typeof record.deliveryId !== "string" ||
    !DELIVERY_ID_REGEX.test(record.deliveryId) ||
    typeof record.paymentHash !== "string" ||
    typeof record.preimage !== "string" ||
    typeof record.creatorCancelToken !== "string"
  ) {
    throw new LatchCryptoError(
      "INVALID_RECOVERY_KEY",
      "Recovery key must be a valid Latch v1 .latchkey file",
    );
  }

  try {
    return {
      version: 1,
      deliveryId: record.deliveryId,
      paymentHash: normalizeHex32(record.paymentHash),
      preimage: normalizeHex32(record.preimage),
      creatorCancelToken: normalizeHex32(record.creatorCancelToken),
    };
  } catch {
    throw new LatchCryptoError("INVALID_RECOVERY_KEY", "Recovery key contains malformed hex fields");
  }
}
