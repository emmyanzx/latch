import { describe, expect, it } from "vitest";
import { unsealFile } from "@/lib/crypto/vault";
import {
  DEMO_SEED_IDS,
  getSeedCiphertext,
  getSeedDelivery,
  getSeedDemoCredentials,
  getSeedPreview,
  getSeedRawAsset,
} from "@/lib/demo/seeds";

describe("Bundled authentic sample deliverables", () => {
  it("encrypts and decrypts all 3 demo seeds via real AES-256-GCM matching committed plaintextSha256", async () => {
    expect(DEMO_SEED_IDS).toEqual(["demo-brand-kit", "demo-pixel-tileset", "demo-security-audit"]);

    for (const id of DEMO_SEED_IDS) {
      const delivery = await getSeedDelivery(id);
      const ciphertext = await getSeedCiphertext(id);
      const creds = await getSeedDemoCredentials(id);
      const raw = await getSeedRawAsset(id.replace("demo-", ""));

      expect(delivery).not.toBeNull();
      expect(ciphertext).not.toBeNull();
      expect(creds).not.toBeNull();
      expect(raw).not.toBeNull();

      const unsealed = await unsealFile({
        deliveryId: delivery!.id,
        preimage: creds!.preimage,
        paymentHash: delivery!.paymentHash,
        ivBase64: delivery!.ivBase64,
        ciphertext: ciphertext!,
        expectedPlaintextSha256: delivery!.plaintextSha256,
      });

      expect(unsealed.plaintext.byteLength).toBe(raw!.bytes.byteLength);
      expect(unsealed.verification.plaintextHashMatched).toBe(true);

      if (delivery!.hasPreviewImage) {
        const preview = await getSeedPreview(id);
        expect(preview).not.toBeNull();
        expect(preview!.byteLength).toBeGreaterThan(500);
      }
    }
  });
});
