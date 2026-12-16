import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createDeliveryRepository, resolveStorageBackend } from "@/lib/store/repository";
import type { DeliveryRecord } from "@/lib/store/types";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

function sampleRecord(id: string): DeliveryRecord {
  return {
    id,
    isDemoSeed: false,
    title: "Test Delivery",
    description: "Client test asset",
    creatorName: "Studio",
    filename: "asset.png",
    mimeType: "image/png",
    fileSizeBytes: 12,
    amountCkb: "50",
    amountShannons: "5000000000",
    currency: "Fibt",
    assetSymbol: "CKB",
    paymentHash: `0x${"ab".repeat(32)}`,
    cancelTokenHash: `0x${"cd".repeat(32)}`,
    plaintextSha256: `0x${"ef".repeat(32)}`,
    ivBase64: "AQIDBAUGBwgJCgsM",
    invoiceAddress: "fibt150000000001test",
    expirySeconds: 3600,
    finalExpiryDeltaMs: 86_400_000,
    createdAtIso: "2026-12-16T14:00:00.000Z",
    fiberMode: "sandbox",
    hasPreviewImage: true,
    previewMimeType: "image/webp",
    rpcLog: [],
  };
}

describe("DeliveryRepository persistence and backend selection", () => {
  it("selects upstash, ephemeral-tmp on VERCEL without upstash, or filesystem locally", () => {
    expect(
      resolveStorageBackend({
        UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "tok",
        VERCEL: "1",
      }),
    ).toBe("upstash");

    expect(resolveStorageBackend({ VERCEL: "1" })).toBe("ephemeral-tmp");
    expect(resolveStorageBackend({})).toBe("filesystem");
  });

  it("persists delivery manifest, ciphertext, preview, RPC logs, and sandbox state on filesystem", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "latch-repo-"));
    tempDirs.push(dir);

    const repo = createDeliveryRepository({ rootDir: dir, backendOverride: "filesystem" });
    const rec = sampleRecord("lch_11112222333344445555666677778888");
    const cipher = new Uint8Array([10, 20, 30, 40]);
    const preview = new Uint8Array([99, 98, 97]);

    await repo.saveDelivery(rec, cipher, preview);

    const loaded = await repo.getDelivery(rec.id);
    expect(loaded?.title).toBe("Test Delivery");
    expect(Array.from((await repo.getCiphertext(rec.id)) ?? [])).toEqual([10, 20, 30, 40]);
    expect(Array.from((await repo.getPreview(rec.id)) ?? [])).toEqual([99, 98, 97]);

    await repo.appendRpcLog(rec.id, [
      {
        timestamp: "2026-12-16T14:01:00.000Z",
        role: "creator",
        method: "new_invoice",
        mode: "sandbox",
        durationMs: 2,
        requestPreview: "{}",
        responsePreview: "{}",
      },
    ]);
    const afterLog = await repo.getDelivery(rec.id);
    expect(afterLog?.rpcLog).toHaveLength(1);

    await repo.saveGlobalSandboxInvoice(rec.paymentHash, {
      paymentHash: rec.paymentHash,
      invoiceAddress: rec.invoiceAddress,
      amountShannons: rec.amountShannons,
      description: rec.description,
      status: "Open",
      paymentStatus: null,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    });
    const inv = await repo.getGlobalSandboxInvoice(rec.paymentHash);
    expect(inv?.status).toBe("Open");
  });
});
