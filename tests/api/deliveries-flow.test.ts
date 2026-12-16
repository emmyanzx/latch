import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { generateDeliveryCredentials, sealFile, unsealFile } from "@/lib/crypto/vault";
import { resetRuntimeForTests } from "@/lib/runtime";

let tempDir = "";

beforeEach(() => {
  tempDir = mkdtempSync(path.join(os.tmpdir(), "latch-api-"));
  process.env.LATCH_DATA_DIR = tempDir;
  delete process.env.FIBER_CREATOR_RPC_URL;
  delete process.env.FIBER_PAYER_RPC_URL;
  delete process.env.LATCH_ALLOW_RUNTIME_RPC;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
  resetRuntimeForTests();
});

afterEach(() => {
  resetRuntimeForTests();
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
});

function bytesToBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}

describe("Latch API route handlers end-to-end", () => {
  it("rejects oversized (>2.5 MB) uploads with 413 and malformed paymentHash with 400", async () => {
    const { POST } = await import("@/app/api/deliveries/route");
    const creds = await generateDeliveryCredentials();

    // Oversized ciphertext (2.6 MB)
    const oversized = new Uint8Array(2_621_441);
    const reqBig = new NextRequest("http://localhost:3000/api/deliveries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deliveryId: creds.deliveryId,
        title: "Too large",
        description: "Oversized test",
        creatorName: "Test",
        filename: "big.bin",
        mimeType: "application/octet-stream",
        fileSizeBytes: oversized.byteLength,
        amountCkb: "10",
        expirySeconds: 3600,
        paymentHash: creds.paymentHash,
        cancelTokenHash: creds.cancelTokenHash,
        plaintextSha256: `0x${"11".repeat(32)}`,
        ivBase64: "AQIDBAUGBwgJCgsM",
        ciphertextBase64: bytesToBase64(oversized),
      }),
    });
    const resBig = await POST(reqBig);
    expect(resBig.status).toBe(413);

    // Malformed paymentHash
    const reqBad = new NextRequest("http://localhost:3000/api/deliveries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deliveryId: creds.deliveryId,
        title: "Bad hash",
        description: "",
        creatorName: "Test",
        filename: "small.txt",
        mimeType: "text/plain",
        fileSizeBytes: 5,
        amountCkb: "10",
        expirySeconds: 3600,
        paymentHash: "not-a-hash",
        cancelTokenHash: creds.cancelTokenHash,
        plaintextSha256: `0x${"11".repeat(32)}`,
        ivBase64: "AQIDBAUGBwgJCgsM",
        ciphertextBase64: Buffer.from("hello").toString("base64"),
      }),
    });
    const resBad = await POST(reqBad);
    expect(resBad.status).toBe(400);
  });

  it("enforces unlisted capability privacy, authenticated cancel, and full cross-session Create -> Pay -> Settle -> Decrypt", async () => {
    const { GET: listDeliveries, POST: createDelivery } = await import("@/app/api/deliveries/route");
    const { GET: getDelivery } = await import("@/app/api/deliveries/[id]/route");
    const { GET: getCiphertext } = await import("@/app/api/deliveries/[id]/ciphertext/route");
    const { POST: payDelivery } = await import("@/app/api/deliveries/[id]/pay/route");
    const { POST: settleDelivery } = await import("@/app/api/deliveries/[id]/settle/route");
    const { POST: cancelDelivery } = await import("@/app/api/deliveries/[id]/cancel/route");

    const creds = await generateDeliveryCredentials();
    const wrong = await generateDeliveryCredentials();
    const plaintext = new TextEncoder().encode("Confidential brand logo SVG payload");
    const sealed = await sealFile({
      deliveryId: creds.deliveryId,
      preimage: creds.preimage,
      paymentHash: creds.paymentHash,
      plaintext,
    });

    // Session A (Creator) seals and creates custom delivery
    const createReq = new NextRequest("http://localhost:3000/api/deliveries", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie: "latch_sid=lchs_aaaaaaaaaaaaaaaa",
      },
      body: JSON.stringify({
        deliveryId: creds.deliveryId,
        title: "Confidential Brand SVG",
        description: "Final deliverable",
        creatorName: "Ada",
        filename: "logo.svg",
        mimeType: "image/svg+xml",
        fileSizeBytes: plaintext.byteLength,
        amountCkb: "75",
        expirySeconds: 3600,
        paymentHash: creds.paymentHash,
        cancelTokenHash: creds.cancelTokenHash,
        plaintextSha256: sealed.plaintextSha256,
        ivBase64: sealed.ivBase64,
        ciphertextBase64: bytesToBase64(sealed.ciphertext),
      }),
    });
    const createRes = await createDelivery(createReq);
    expect(createRes.status).toBe(201);

    // Anonymous stranger calling GET /api/deliveries without ?ids= must NOT see custom delivery
    const anonListRes = await listDeliveries(
      new NextRequest("http://localhost:3000/api/deliveries", {
        headers: { cookie: "latch_sid=lchs_cccccccccccccccc" },
      }),
    );
    const anonList = (await anonListRes.json()) as { deliveries: Array<{ id: string }> };
    expect(anonList.deliveries.some((d) => d.id === creds.deliveryId)).toBe(false);

    // Creator passing ?ids=<id> sees their custom delivery
    const knownListRes = await listDeliveries(
      new NextRequest(`http://localhost:3000/api/deliveries?ids=${creds.deliveryId}`, {
        headers: { cookie: "latch_sid=lchs_aaaaaaaaaaaaaaaa" },
      }),
    );
    const knownList = (await knownListRes.json()) as { deliveries: Array<{ id: string }> };
    expect(knownList.deliveries.some((d) => d.id === creds.deliveryId)).toBe(true);

    // Session B (Client) downloads ciphertext BEFORE paying
    const cipherRes = await getCiphertext(
      new NextRequest(`http://localhost:3000/api/deliveries/${creds.deliveryId}/ciphertext`),
      { params: Promise.resolve({ id: creds.deliveryId }) },
    );
    expect(cipherRes.status).toBe(200);
    const downloadedCipher = new Uint8Array(await cipherRes.arrayBuffer());

    // Session B locks HTLC
    const payRes = await payDelivery(
      new NextRequest(`http://localhost:3000/api/deliveries/${creds.deliveryId}/pay`, {
        method: "POST",
        headers: { cookie: "latch_sid=lchs_bbbbbbbbbbbbbbbb" },
      }),
      { params: Promise.resolve({ id: creds.deliveryId }) },
    );
    expect(payRes.status).toBe(200);

    // Session B cannot cancel without creatorCancelToken
    const unauthCancel = await cancelDelivery(
      new NextRequest(`http://localhost:3000/api/deliveries/${creds.deliveryId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: "latch_sid=lchs_bbbbbbbbbbbbbbbb" },
        body: JSON.stringify({ creatorCancelToken: wrong.creatorCancelToken }),
      }),
      { params: Promise.resolve({ id: creds.deliveryId }) },
    );
    expect(unauthCancel.status).toBe(403);

    // Session A cannot settle with wrong preimage
    const badSettle = await settleDelivery(
      new NextRequest(`http://localhost:3000/api/deliveries/${creds.deliveryId}/settle`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: "latch_sid=lchs_aaaaaaaaaaaaaaaa" },
        body: JSON.stringify({ paymentPreimage: wrong.preimage }),
      }),
      { params: Promise.resolve({ id: creds.deliveryId }) },
    );
    expect(badSettle.status).toBe(400);

    // Session A settles with valid preimage
    const settleRes = await settleDelivery(
      new NextRequest(`http://localhost:3000/api/deliveries/${creds.deliveryId}/settle`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: "latch_sid=lchs_aaaaaaaaaaaaaaaa" },
        body: JSON.stringify({ paymentPreimage: creds.preimage }),
      }),
      { params: Promise.resolve({ id: creds.deliveryId }) },
    );
    expect(settleRes.status).toBe(200);

    // Session B polls GET /api/deliveries/[id], learns paymentPreimage, and decrypts downloaded ciphertext locally!
    const detailRes = await getDelivery(
      new NextRequest(`http://localhost:3000/api/deliveries/${creds.deliveryId}`, {
        headers: { cookie: "latch_sid=lchs_bbbbbbbbbbbbbbbb" },
      }),
      { params: Promise.resolve({ id: creds.deliveryId }) },
    );
    const detail = (await detailRes.json()) as {
      invoiceStatus: string;
      paymentState: { status: string; paymentPreimage?: string };
      delivery: { ivBase64: string; plaintextSha256: `0x${string}` };
    };
    expect(detail.invoiceStatus).toBe("Paid");
    expect(detail.paymentState.paymentPreimage).toBe(creds.preimage);

    const unlocked = await unsealFile({
      deliveryId: creds.deliveryId,
      preimage: detail.paymentState.paymentPreimage as `0x${string}`,
      paymentHash: creds.paymentHash,
      ivBase64: detail.delivery.ivBase64,
      ciphertext: downloadedCipher,
      expectedPlaintextSha256: detail.delivery.plaintextSha256,
    });
    expect(new TextDecoder().decode(unlocked.plaintext)).toBe("Confidential brand logo SVG payload");
  });

  it("blocks runtime RPC overrides without LATCH_ALLOW_RUNTIME_RPC and blocks /pay in Creator-Only Live mode", async () => {
    const { POST: configNodes } = await import("@/app/api/nodes/config/route");
    const cfgRes = await configNodes(
      new NextRequest("http://localhost:3000/api/nodes/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ creatorRpcUrl: "http://169.254.169.254" }),
      }),
    );
    expect(cfgRes.status).toBe(403);

    process.env.FIBER_CREATOR_RPC_URL = "http://127.0.0.1:18227";
    delete process.env.FIBER_PAYER_RPC_URL;
    resetRuntimeForTests();

    const { POST: payDelivery } = await import("@/app/api/deliveries/[id]/pay/route");
    const payRes = await payDelivery(
      new NextRequest("http://localhost:3000/api/deliveries/lch_00000000000000000000000000000001/pay", {
        method: "POST",
      }),
      { params: Promise.resolve({ id: "lch_00000000000000000000000000000001" }) },
    );
    expect(payRes.status).toBe(400);
  });
});
