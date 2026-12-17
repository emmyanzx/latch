import { describe, expect, it } from "vitest";
import { generateDeliveryCredentials } from "@/lib/crypto/vault";
import { SandboxFiberAdapter } from "@/lib/fiber/sandbox-adapter";
import type { GlobalSandboxInvoiceState, SandboxSessionState, SandboxStateStore } from "@/lib/fiber/types";
import { decodeSandboxStateCookie, encodeSandboxStateCookie } from "@/lib/session";

function createMemorySandboxStore(): SandboxStateStore {
  const sessions = new Map<string, SandboxSessionState>();
  const globalInvoices = new Map<string, GlobalSandboxInvoiceState>();
  return {
    async getSandboxSession(sid) {
      return sessions.get(sid) ?? null;
    },
    async saveSandboxSession(sid, state) {
      sessions.set(sid, structuredClone(state));
    },
    async getGlobalSandboxInvoice(paymentHash) {
      return globalInvoices.get(paymentHash) ?? null;
    },
    async saveGlobalSandboxInvoice(paymentHash, state) {
      globalInvoices.set(paymentHash, structuredClone(state));
    },
  };
}

describe("SandboxFiberAdapter Hold Invoice state machine and isolation", () => {
  it("runs Open -> Received -> Paid with real SHA-256 preimage validation and channel accounting", async () => {
    const adapter = new SandboxFiberAdapter(createMemorySandboxStore());
    const creds = await generateDeliveryCredentials();
    const wrong = await generateDeliveryCredentials();
    const amount = 12_000_000_000n; // 120 CKB

    const inv = await adapter.createHoldInvoice(
      {
        amountShannons: amount,
        description: "Demo brand sheet",
        paymentHash: creds.paymentHash,
        expirySeconds: 3600,
      },
      "sid_A",
      "session",
    );

    expect(inv.invoiceAddress.startsWith("fibt1")).toBe(true);
    expect((await adapter.getInvoice(creds.paymentHash, "sid_A", "session")).status).toBe("Open");

    // Lock HTLC
    const payRes = await adapter.sendPayment(inv.invoiceAddress, creds.paymentHash, amount, "sid_A", "session");
    expect(payRes.status).toBe("Inflight");
    expect(payRes.paymentPreimage).toBeUndefined();
    expect((await adapter.getInvoice(creds.paymentHash, "sid_A", "session")).status).toBe("Received");

    const payerChannelsHeld = await adapter.listChannels("payer", "sid_A");
    expect(BigInt(payerChannelsHeld[0].offeredTlcBalanceShannons)).toBe(amount);
    expect(BigInt(payerChannelsHeld[0].localBalanceShannons)).toBe(500_000_000_000n - amount);

    // Reject wrong preimage!
    await expect(
      adapter.settleInvoice(creds.paymentHash, wrong.preimage, "sid_A", "session"),
    ).rejects.toThrow(/preimage/i);
    expect((await adapter.getInvoice(creds.paymentHash, "sid_A", "session")).status).toBe("Received");

    // Settle with valid preimage
    await adapter.settleInvoice(creds.paymentHash, creds.preimage, "sid_A", "session");
    expect((await adapter.getInvoice(creds.paymentHash, "sid_A", "session")).status).toBe("Paid");

    const finalPay = await adapter.getPayment(creds.paymentHash, "sid_A", "session");
    expect(finalPay?.status).toBe("Success");
    expect(finalPay?.paymentPreimage).toBe(creds.preimage);

    const creatorChannels = await adapter.listChannels("creator", "sid_A");
    expect(BigInt(creatorChannels[0].localBalanceShannons)).toBe(100_000_000_000n + amount);
    expect(BigInt(creatorChannels[0].receivedTlcBalanceShannons)).toBe(0n);
  });

  it("cancels a Received hold invoice immediately with InvoiceCancelled and restores client balance", async () => {
    const adapter = new SandboxFiberAdapter(createMemorySandboxStore());
    const creds = await generateDeliveryCredentials();
    const amount = 6_500_000_000n; // 65 CKB

    const inv = await adapter.createHoldInvoice(
      {
        amountShannons: amount,
        description: "Tileset",
        paymentHash: creds.paymentHash,
        expirySeconds: 3600,
      },
      "sid_cancel",
      "session",
    );

    await adapter.sendPayment(inv.invoiceAddress, creds.paymentHash, amount, "sid_cancel", "session");
    const cancelled = await adapter.cancelInvoice(creds.paymentHash, "sid_cancel", "session");
    expect(cancelled.status).toBe("Cancelled");

    const pay = await adapter.getPayment(creds.paymentHash, "sid_cancel", "session");
    expect(pay?.status).toBe("Failed");
    expect(pay?.failedError).toContain("InvoiceCancelled");

    const payerChannels = await adapter.listChannels("payer", "sid_cancel");
    expect(BigInt(payerChannels[0].localBalanceShannons)).toBe(500_000_000_000n);
    expect(BigInt(payerChannels[0].offeredTlcBalanceShannons)).toBe(0n);
  });

  it("isolates session-scoped demo seeds between sessions while sharing global custom deliveries", async () => {
    const adapter = new SandboxFiberAdapter(createMemorySandboxStore());
    const demoCreds = await generateDeliveryCredentials();
    const customCreds = await generateDeliveryCredentials();

    // Session-scoped demo invoice paid by sid_A does not affect sid_B
    const invA = await adapter.createHoldInvoice(
      { amountShannons: 5_000_000_000n, description: "Demo A", paymentHash: demoCreds.paymentHash, expirySeconds: 3600 },
      "sid_A",
      "session",
    );
    await adapter.createHoldInvoice(
      { amountShannons: 5_000_000_000n, description: "Demo B", paymentHash: demoCreds.paymentHash, expirySeconds: 3600 },
      "sid_B",
      "session",
    );
    await adapter.sendPayment(invA.invoiceAddress, demoCreds.paymentHash, 5_000_000_000n, "sid_A", "session");

    expect((await adapter.getInvoice(demoCreds.paymentHash, "sid_A", "session")).status).toBe("Received");
    expect((await adapter.getInvoice(demoCreds.paymentHash, "sid_B", "session")).status).toBe("Open");

    // Global custom delivery created by sid_A, paid by sid_B, settled by sid_A, seen Paid by sid_B
    const customInv = await adapter.createHoldInvoice(
      { amountShannons: 10_000_000_000n, description: "Custom", paymentHash: customCreds.paymentHash, expirySeconds: 3600 },
      "sid_A",
      "global",
    );
    await adapter.sendPayment(customInv.invoiceAddress, customCreds.paymentHash, 10_000_000_000n, "sid_B", "global");
    expect((await adapter.getInvoice(customCreds.paymentHash, "sid_A", "global")).status).toBe("Received");

    await adapter.settleInvoice(customCreds.paymentHash, customCreds.preimage, "sid_A", "global");
    const payerSeen = await adapter.getPayment(customCreds.paymentHash, "sid_B", "global");
    expect(payerSeen?.status).toBe("Success");
    expect(payerSeen?.paymentPreimage).toBe(customCreds.preimage);

    // Duplicate global paymentHash must be rejected instead of overwriting Settled invoice
    await expect(
      adapter.createHoldInvoice(
        { amountShannons: 10_000_000_000n, description: "Overwrite", paymentHash: customCreds.paymentHash, expirySeconds: 3600 },
        "sid_C",
        "global",
      ),
    ).rejects.toThrow(/already exists/i);
  });

  it("round-trips signed SandboxSessionState across isolated serverless containers and rejects tampered or cross-session cookies", async () => {
    const storeA = createMemorySandboxStore();
    const storeB = createMemorySandboxStore();
    const containerA = new SandboxFiberAdapter(storeA);
    const containerB = new SandboxFiberAdapter(storeB);
    const creds = await generateDeliveryCredentials();
    const amount = 12_000_000_000n;
    const sid = "lchs_0123456789abcdef";

    // Container A seeds and holds payment
    const inv = await containerA.createHoldInvoice(
      { amountShannons: amount, description: "Kora Brand Sheet", paymentHash: creds.paymentHash, expirySeconds: 3600 },
      sid,
      "session",
    );
    await containerA.sendPayment(inv.invoiceAddress, creds.paymentHash, amount, sid, "session");

    const stateA = await storeA.getSandboxSession(sid);
    expect(stateA).not.toBeNull();
    expect(stateA?.revision).toBeGreaterThanOrEqual(1);

    const cookie = encodeSandboxStateCookie(stateA!);
    expect(cookie).not.toBeNull();
    expect(cookie!.length).toBeLessThan(3600);

    // Rejects tampered signature or mismatched sessionId
    const tampered = `${cookie!.slice(0, -4)}AAAA`;
    expect(decodeSandboxStateCookie(tampered, sid)).toBeNull();
    expect(decodeSandboxStateCookie(cookie!, "lchs_fedcba9876543210")).toBeNull();

    // Container B starts completely empty (cold serverless instance), hydrates from cookie, and settles on first try
    expect(await storeB.getSandboxSession(sid)).toBeNull();
    const decoded = decodeSandboxStateCookie(cookie!, sid);
    expect(decoded).not.toBeNull();
    await storeB.saveSandboxSession(sid, decoded!);

    expect((await containerB.getInvoice(creds.paymentHash, sid, "session")).status).toBe("Received");
    await containerB.settleInvoice(creds.paymentHash, creds.preimage, sid, "session");
    expect((await containerB.getInvoice(creds.paymentHash, sid, "session")).status).toBe("Paid");

    const stateB = await storeB.getSandboxSession(sid);
    expect((stateB?.revision ?? 0)).toBeGreaterThan(stateA?.revision ?? 0);
  });
});
