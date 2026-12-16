import { describe, expect, it } from "vitest";
import {
  base64ToBytes,
  computeSha256Hex,
  generateDeliveryCredentials,
  LatchCryptoError,
  parseRecoveryKey,
  sealFile,
  serializeRecoveryKey,
  unsealFile,
  verifyPreimageMatchesHash,
} from "@/lib/crypto/vault";

describe("Latch client-side cryptographic vault", () => {
  it("generates 128-bit unlisted delivery IDs and independent preimage + cancel token hashes", async () => {
    const creds = await generateDeliveryCredentials();

    expect(creds.deliveryId).toMatch(/^lch_[0-9a-f]{32}$/);
    expect(creds.preimage).toMatch(/^0x[0-9a-f]{64}$/);
    expect(creds.paymentHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(creds.creatorCancelToken).toMatch(/^0x[0-9a-f]{64}$/);
    expect(creds.cancelTokenHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(creds.preimage).not.toBe(creds.creatorCancelToken);

    expect(await verifyPreimageMatchesHash(creds.preimage, creds.paymentHash)).toBe(true);
    expect(await verifyPreimageMatchesHash(creds.creatorCancelToken, creds.cancelTokenHash)).toBe(true);
    expect(await verifyPreimageMatchesHash(creds.creatorCancelToken, creds.paymentHash)).toBe(false);
  });

  it("seals and unseals arbitrary binary bytes with all 5 verification steps passing", async () => {
    const creds = await generateDeliveryCredentials();
    const plaintext = new Uint8Array([0, 1, 2, 3, 255, 128, 64, 32, 16, 8, 4, 2, 1, 99, 107, 98]);

    const sealed = await sealFile({
      deliveryId: creds.deliveryId,
      preimage: creds.preimage,
      paymentHash: creds.paymentHash,
      plaintext,
    });

    expect(sealed.plaintextSha256).toBe(await computeSha256Hex(plaintext));
    expect(sealed.ciphertext.byteLength).toBeGreaterThan(plaintext.byteLength);
    expect(sealed.ivBase64.length).toBeGreaterThan(8);

    const unsealed = await unsealFile({
      deliveryId: creds.deliveryId,
      preimage: creds.preimage,
      paymentHash: creds.paymentHash,
      ivBase64: sealed.ivBase64,
      ciphertext: sealed.ciphertext,
      expectedPlaintextSha256: sealed.plaintextSha256,
    });

    expect(Array.from(unsealed.plaintext)).toEqual(Array.from(plaintext));
    expect(unsealed.verification).toEqual({
      preimageFormatValid: true,
      paymentHashMatched: true,
      keyDerived: true,
      gcmAuthenticated: true,
      plaintextHashMatched: true,
    });
  });

  it("rejects wrong preimage before attempting decryption", async () => {
    const creds = await generateDeliveryCredentials();
    const other = await generateDeliveryCredentials();
    const plaintext = new TextEncoder().encode("secret deliverable");

    const sealed = await sealFile({
      deliveryId: creds.deliveryId,
      preimage: creds.preimage,
      paymentHash: creds.paymentHash,
      plaintext,
    });

    await expect(
      unsealFile({
        deliveryId: creds.deliveryId,
        preimage: other.preimage,
        paymentHash: creds.paymentHash,
        ivBase64: sealed.ivBase64,
        ciphertext: sealed.ciphertext,
        expectedPlaintextSha256: sealed.plaintextSha256,
      }),
    ).rejects.toMatchObject({
      name: "LatchCryptoError",
      code: "PREIMAGE_MISMATCH",
    });
  });

  it("detects a single flipped bit in ciphertext via AES-256-GCM authentication tag", async () => {
    const creds = await generateDeliveryCredentials();
    const plaintext = new TextEncoder().encode("pixel tileset bytes");

    const sealed = await sealFile({
      deliveryId: creds.deliveryId,
      preimage: creds.preimage,
      paymentHash: creds.paymentHash,
      plaintext,
    });

    const tampered = new Uint8Array(sealed.ciphertext);
    tampered[0] ^= 0x01;

    await expect(
      unsealFile({
        deliveryId: creds.deliveryId,
        preimage: creds.preimage,
        paymentHash: creds.paymentHash,
        ivBase64: sealed.ivBase64,
        ciphertext: tampered,
        expectedPlaintextSha256: sealed.plaintextSha256,
      }),
    ).rejects.toMatchObject({
      name: "LatchCryptoError",
      code: "DECRYPT_FAILED",
    });
  });

  it("binds ciphertext to deliveryId via AAD so cross-delivery replay fails", async () => {
    const creds = await generateDeliveryCredentials();
    const plaintext = new TextEncoder().encode("audit report");

    const sealed = await sealFile({
      deliveryId: creds.deliveryId,
      preimage: creds.preimage,
      paymentHash: creds.paymentHash,
      plaintext,
    });

    await expect(
      unsealFile({
        deliveryId: "lch_00000000000000000000000000000000",
        preimage: creds.preimage,
        paymentHash: creds.paymentHash,
        ivBase64: sealed.ivBase64,
        ciphertext: sealed.ciphertext,
        expectedPlaintextSha256: sealed.plaintextSha256,
      }),
    ).rejects.toBeInstanceOf(LatchCryptoError);
  });

  it("detects plaintext SHA-256 commitment mismatch after decryption", async () => {
    const creds = await generateDeliveryCredentials();
    const plaintext = new TextEncoder().encode("original bytes");

    const sealed = await sealFile({
      deliveryId: creds.deliveryId,
      preimage: creds.preimage,
      paymentHash: creds.paymentHash,
      plaintext,
    });

    await expect(
      unsealFile({
        deliveryId: creds.deliveryId,
        preimage: creds.preimage,
        paymentHash: creds.paymentHash,
        ivBase64: sealed.ivBase64,
        ciphertext: sealed.ciphertext,
        expectedPlaintextSha256: `0x${"f".repeat(64)}`,
      }),
    ).rejects.toMatchObject({
      name: "LatchCryptoError",
      code: "PLAINTEXT_HASH_MISMATCH",
    });
  });

  it("serializes and parses .latchkey v1 recovery JSON and rejects malformed payloads", async () => {
    const creds = await generateDeliveryCredentials();
    const raw = serializeRecoveryKey({
      version: 1,
      deliveryId: creds.deliveryId,
      paymentHash: creds.paymentHash,
      preimage: creds.preimage,
      creatorCancelToken: creds.creatorCancelToken,
    });

    const parsed = parseRecoveryKey(raw);
    expect(parsed.deliveryId).toBe(creds.deliveryId);
    expect(parsed.preimage).toBe(creds.preimage);
    expect(parsed.creatorCancelToken).toBe(creds.creatorCancelToken);

    expect(() => parseRecoveryKey("{not json")).toThrow(LatchCryptoError);
    expect(() => parseRecoveryKey(JSON.stringify({ version: 2 }))).toThrow(LatchCryptoError);
  });

  it("rejects malformed base64 in base64ToBytes and unsealFile with typed LatchCryptoError", async () => {
    expect(() => base64ToBytes("AQIDBAUGBwgJCgsM!!!!")).toThrow(LatchCryptoError);
    expect(() => base64ToBytes("not-base64!!!")).toThrow(LatchCryptoError);
    const creds = await generateDeliveryCredentials();
    await expect(
      unsealFile({
        deliveryId: creds.deliveryId,
        preimage: creds.preimage,
        paymentHash: creds.paymentHash,
        ivBase64: "AQIDBAUGBwgJCgsM!!!!",
        ciphertext: new Uint8Array(32),
        expectedPlaintextSha256: `0x${"11".repeat(32)}`,
      }),
    ).rejects.toMatchObject({ name: "LatchCryptoError", code: "INVALID_BASE64" });
  });
});
