import { type Hex32, verifyPreimageMatchesHash } from "@/lib/crypto/vault";
import { bigintToHex, defaultFinalExpiryDeltaMs } from "./hex";
import type {
  ChannelSummary,
  CreateHoldInvoiceInput,
  FiberAdapter,
  FiberCapabilities,
  FiberCurrency,
  GlobalSandboxInvoiceState,
  HoldInvoiceResult,
  InvoiceStateResult,
  NodeInfoSummary,
  PaymentStateResult,
  RpcLogEntry,
  SandboxInvoiceEntry,
  SandboxScope,
  SandboxSessionState,
  SandboxStateStore,
} from "./types";

export const SANDBOX_CLIENT_INITIAL_SHANNONS = 500_000_000_000n; // 5,000 CKB
export const SANDBOX_CREATOR_INITIAL_SHANNONS = 100_000_000_000n; // 1,000 CKB

const CREATOR_PUBKEY = "03c4e2b98a1f47c8e50a7c12d8f0915a3b4c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f";
const PAYER_PUBKEY = "02b7a1d5e89c04f12a3b4c5d6e7f8091a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8";
const DEMO_CHANNEL_ID = "0x8a4e91f20b3c7d6e5a1f2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8091a2b3c4d5";

function makeSandboxInvoiceAddress(
  currency: FiberCurrency,
  amountShannons: bigint,
  paymentHash: Hex32,
): string {
  const prefix = currency.toLowerCase();
  const body = `${paymentHash.slice(2)}${amountShannons.toString(16).padStart(16, "0")}`;
  return `${prefix}1${amountShannons.toString()}1p${body.slice(0, 72)}sandbox`;
}

function createInitialSession(sessionId: string): SandboxSessionState {
  return {
    sessionId,
    revision: 0,
    clientLocalShannons: SANDBOX_CLIENT_INITIAL_SHANNONS.toString(),
    clientOfferedTlcShannons: "0",
    creatorLocalShannons: SANDBOX_CREATOR_INITIAL_SHANNONS.toString(),
    creatorReceivedTlcShannons: "0",
    invoices: {},
  };
}

function makeLog(
  role: "creator" | "payer",
  method: string,
  req: unknown,
  res: unknown,
  durationMs = 2,
): RpcLogEntry {
  return {
    timestamp: new Date().toISOString(),
    role,
    method,
    mode: "sandbox",
    durationMs,
    requestPreview: JSON.stringify(req),
    responsePreview: JSON.stringify(res),
  };
}

export class SandboxFiberAdapter implements FiberAdapter {
  readonly capabilities: FiberCapabilities;
  private readonly store: SandboxStateStore;

  constructor(
    store: SandboxStateStore,
    options?: { currency?: FiberCurrency; allowRuntimeRpc?: boolean },
  ) {
    this.store = store;
    this.capabilities = {
      mode: "sandbox",
      hasPayerNode: true,
      currency: options?.currency ?? "Fibt",
      allowRuntimeRpc: options?.allowRuntimeRpc ?? false,
    };
  }

  private async loadOrInitSession(sessionId: string): Promise<SandboxSessionState> {
    const existing = await this.store.getSandboxSession(sessionId);
    if (existing) return existing;
    const fresh = createInitialSession(sessionId);
    await this.store.saveSandboxSession(sessionId, fresh);
    return fresh;
  }

  async resetSessionInvoice(
    sessionId: string,
    paymentHash: Hex32,
    amountShannons: bigint,
    description: string,
  ): Promise<void> {
    const session = await this.loadOrInitSession(sessionId);
    const prev = session.invoices[paymentHash];
    if (prev) {
      const amt = BigInt(prev.amountShannons);
      if (prev.status === "Received") {
        session.clientLocalShannons = (BigInt(session.clientLocalShannons) + amt).toString();
        session.clientOfferedTlcShannons = (
          BigInt(session.clientOfferedTlcShannons) - amt
        ).toString();
        session.creatorReceivedTlcShannons = (
          BigInt(session.creatorReceivedTlcShannons) - amt
        ).toString();
      } else if (prev.status === "Paid") {
        session.clientLocalShannons = (BigInt(session.clientLocalShannons) + amt).toString();
        session.creatorLocalShannons = (BigInt(session.creatorLocalShannons) - amt).toString();
      }
    }

    const now = Date.now();
    session.invoices[paymentHash] = {
      paymentHash,
      invoiceAddress: makeSandboxInvoiceAddress(this.capabilities.currency, amountShannons, paymentHash),
      amountShannons: amountShannons.toString(),
      description,
      status: "Open",
      paymentStatus: null,
      createdAtMs: now,
      updatedAtMs: now,
      rpcLog: [],
    };
    session.revision = (session.revision ?? 0) + 1;
    await this.store.saveSandboxSession(sessionId, session);
  }

  async getSessionInvoiceRpcLog(sessionId: string, paymentHash: Hex32): Promise<RpcLogEntry[]> {
    const session = await this.loadOrInitSession(sessionId);
    return session.invoices[paymentHash]?.rpcLog ?? [];
  }

  async ensureSessionSeedInvoice(
    sessionId: string,
    input: { paymentHash: Hex32; amountShannons: bigint; description: string },
  ): Promise<SandboxInvoiceEntry> {
    const session = await this.loadOrInitSession(sessionId);
    if (!session.invoices[input.paymentHash]) {
      const now = Date.now();
      session.invoices[input.paymentHash] = {
        paymentHash: input.paymentHash,
        invoiceAddress: makeSandboxInvoiceAddress(
          this.capabilities.currency,
          input.amountShannons,
          input.paymentHash,
        ),
        amountShannons: input.amountShannons.toString(),
        description: input.description,
        status: "Open",
        paymentStatus: null,
        createdAtMs: now,
        updatedAtMs: now,
      };
      await this.store.saveSandboxSession(sessionId, session);
    }
    return session.invoices[input.paymentHash];
  }

  async getNodeInfo(role: "creator" | "payer"): Promise<NodeInfoSummary> {
    return {
      role,
      version: "0.10.1-sandbox",
      commitHash: "simulated-v0.10.1-protocol",
      nodeName: role === "creator" ? "latch-sandbox-creator" : "latch-sandbox-client",
      pubkey: role === "creator" ? CREATOR_PUBKEY : PAYER_PUBKEY,
      chainHash: "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606",
      channelCount: 1,
      pendingChannelCount: 0,
      peersCount: 1,
      features: ["BASIC_MPP_REQUIRED", "TRAMPOLINE_ROUTING_REQUIRED", "CHANNEL_V2_OPTIONAL"],
      udtConfigs: [
        {
          name: "RUSD (Testnet v2 Roadmap)",
          codeHash: "0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a",
          hashType: "type",
        },
      ],
      rpcUrlLabel: "in-app Fiber Testnet Sandbox",
      reachable: true,
    };
  }

  async listChannels(role: "creator" | "payer", sessionId: string): Promise<ChannelSummary[]> {
    const session = await this.loadOrInitSession(sessionId);
    const pendingCount = Object.values(session.invoices).filter((i) => i.status === "Received").length;

    if (role === "payer") {
      return [
        {
          channelId: DEMO_CHANNEL_ID,
          peerPubkey: CREATOR_PUBKEY,
          stateName: "ChannelReady",
          enabled: true,
          localBalanceShannons: session.clientLocalShannons,
          remoteBalanceShannons: session.creatorLocalShannons,
          offeredTlcBalanceShannons: session.clientOfferedTlcShannons,
          receivedTlcBalanceShannons: "0",
          pendingTlcCount: pendingCount,
        },
      ];
    }

    return [
      {
        channelId: DEMO_CHANNEL_ID,
        peerPubkey: PAYER_PUBKEY,
        stateName: "ChannelReady",
        enabled: true,
        localBalanceShannons: session.creatorLocalShannons,
        remoteBalanceShannons: session.clientLocalShannons,
        offeredTlcBalanceShannons: "0",
        receivedTlcBalanceShannons: session.creatorReceivedTlcShannons,
        pendingTlcCount: pendingCount,
      },
    ];
  }

  async getGlobalDeliveryChannelSnapshot(paymentHash: Hex32): Promise<{
    clientLocalShannons: string;
    heldTlcShannons: string;
    creatorLocalShannons: string;
  }> {
    const inv = await this.store.getGlobalSandboxInvoice(paymentHash);
    if (!inv) {
      return {
        clientLocalShannons: SANDBOX_CLIENT_INITIAL_SHANNONS.toString(),
        heldTlcShannons: "0",
        creatorLocalShannons: SANDBOX_CREATOR_INITIAL_SHANNONS.toString(),
      };
    }
    const amt = BigInt(inv.amountShannons);
    if (inv.status === "Received") {
      return {
        clientLocalShannons: (SANDBOX_CLIENT_INITIAL_SHANNONS - amt).toString(),
        heldTlcShannons: amt.toString(),
        creatorLocalShannons: SANDBOX_CREATOR_INITIAL_SHANNONS.toString(),
      };
    }
    if (inv.status === "Paid") {
      return {
        clientLocalShannons: (SANDBOX_CLIENT_INITIAL_SHANNONS - amt).toString(),
        heldTlcShannons: "0",
        creatorLocalShannons: (SANDBOX_CREATOR_INITIAL_SHANNONS + amt).toString(),
      };
    }
    return {
      clientLocalShannons: SANDBOX_CLIENT_INITIAL_SHANNONS.toString(),
      heldTlcShannons: "0",
      creatorLocalShannons: SANDBOX_CREATOR_INITIAL_SHANNONS.toString(),
    };
  }

  async createHoldInvoice(
    input: CreateHoldInvoiceInput,
    sessionId: string,
    scopeKey: SandboxScope = "global",
  ): Promise<HoldInvoiceResult> {
    const finalExpiryDeltaMs =
      input.finalExpiryDeltaMs ?? defaultFinalExpiryDeltaMs(this.capabilities.currency);
    const invoiceAddress = makeSandboxInvoiceAddress(
      this.capabilities.currency,
      input.amountShannons,
      input.paymentHash,
    );
    const now = Date.now();
    const entry: SandboxInvoiceEntry = {
      paymentHash: input.paymentHash,
      invoiceAddress,
      amountShannons: input.amountShannons.toString(),
      description: input.description,
      status: "Open",
      paymentStatus: null,
      createdAtMs: now,
      updatedAtMs: now,
    };

    if (scopeKey === "session") {
      const session = await this.loadOrInitSession(sessionId);
      session.invoices[input.paymentHash] = entry;
      await this.store.saveSandboxSession(sessionId, session);
    } else {
      const existingGlobal = await this.store.getGlobalSandboxInvoice(input.paymentHash);
      if (existingGlobal) {
        throw new Error(`Hold invoice for payment_hash ${input.paymentHash} already exists`);
      }
      await this.store.saveGlobalSandboxInvoice(input.paymentHash, entry);
    }

    const log = makeLog(
      "creator",
      "new_invoice",
      [
        {
          amount: bigintToHex(input.amountShannons),
          currency: this.capabilities.currency,
          description: input.description,
          payment_hash: input.paymentHash,
          hash_algorithm: "sha256",
          expiry: bigintToHex(input.expirySeconds),
          final_expiry_delta: bigintToHex(finalExpiryDeltaMs),
        },
      ],
      { invoice_address: invoiceAddress, status: "Open" },
    );

    return {
      invoiceAddress,
      paymentHash: input.paymentHash,
      currency: this.capabilities.currency,
      expirySeconds: input.expirySeconds,
      finalExpiryDeltaMs,
      rpcLog: [log],
    };
  }

  private async readEntry(
    paymentHash: Hex32,
    sessionId: string,
    scopeKey: SandboxScope,
  ): Promise<{ entry: SandboxInvoiceEntry; session?: SandboxSessionState }> {
    if (scopeKey === "session") {
      const session = await this.loadOrInitSession(sessionId);
      const entry = session.invoices[paymentHash];
      if (!entry) throw new Error(`Sandbox invoice not found: ${paymentHash}`);
      return { entry, session };
    }
    const entry = await this.store.getGlobalSandboxInvoice(paymentHash);
    if (!entry) throw new Error(`Sandbox invoice not found: ${paymentHash}`);
    return { entry };
  }

  async getInvoice(
    paymentHash: Hex32,
    sessionId: string,
    scopeKey: SandboxScope = "global",
  ): Promise<InvoiceStateResult> {
    const { entry } = await this.readEntry(paymentHash, sessionId, scopeKey);
    const log = makeLog(
      "creator",
      "get_invoice",
      [{ payment_hash: paymentHash }],
      { status: entry.status },
      1,
    );
    return {
      invoiceAddress: entry.invoiceAddress,
      paymentHash,
      status: entry.status,
      rpcLog: [log],
    };
  }

  async sendPayment(
    invoiceAddress: string,
    paymentHash: Hex32,
    amountShannons: bigint,
    sessionId: string,
    scopeKey: SandboxScope = "global",
  ): Promise<PaymentStateResult> {
    const { entry, session } = await this.readEntry(paymentHash, sessionId, scopeKey);
    if (entry.status !== "Open") {
      throw new Error(`Hold invoice is ${entry.status} and cannot accept a new HTLC`);
    }

    const invoiceAmount = BigInt(entry.amountShannons);
    const payAmount = amountShannons > 0n ? amountShannons : invoiceAmount;

    if (scopeKey === "session" && session) {
      const avail = BigInt(session.clientLocalShannons);
      if (avail < payAmount) {
        throw new Error("Insufficient sandbox client channel balance — reset a demo delivery to restore capacity");
      }
      session.clientLocalShannons = (avail - payAmount).toString();
      session.clientOfferedTlcShannons = (
        BigInt(session.clientOfferedTlcShannons) + payAmount
      ).toString();
      session.creatorReceivedTlcShannons = (
        BigInt(session.creatorReceivedTlcShannons) + payAmount
      ).toString();
    } else if (payAmount > SANDBOX_CLIENT_INITIAL_SHANNONS) {
      throw new Error("Amount exceeds Sandbox demo channel capacity (5,000 CKB)");
    }

    const log = makeLog(
      "payer",
      "send_payment",
      [{ invoice: `${invoiceAddress.slice(0, 28)}...` }],
      { payment_hash: paymentHash, status: "Inflight", fee: "0x0" },
      4,
    );

    const now = Date.now();
    entry.status = "Received";
    entry.paymentStatus = "Inflight";
    entry.updatedAtMs = now;
    entry.rpcLog = [...(entry.rpcLog ?? []), log].slice(-30);

    if (scopeKey === "session" && session) {
      session.revision = (session.revision ?? 0) + 1;
      await this.store.saveSandboxSession(sessionId, session);
    } else {
      await this.store.saveGlobalSandboxInvoice(paymentHash, entry as GlobalSandboxInvoiceState);
    }

    return {
      paymentHash,
      status: "Inflight",
      feeShannons: "0",
      createdAtMs: entry.createdAtMs,
      lastUpdatedAtMs: now,
      rpcLog: [log],
    };
  }

  async getPayment(
    paymentHash: Hex32,
    sessionId: string,
    scopeKey: SandboxScope = "global",
  ): Promise<PaymentStateResult | null> {
    const { entry } = await this.readEntry(paymentHash, sessionId, scopeKey);
    if (!entry.paymentStatus) return null;

    const log = makeLog(
      "payer",
      "get_payment",
      [{ payment_hash: paymentHash }],
      {
        payment_hash: paymentHash,
        status: entry.paymentStatus,
        payment_preimage: entry.paymentPreimage
          ? `${entry.paymentPreimage.slice(0, 10)}...${entry.paymentPreimage.slice(-6)}`
          : null,
        failed_error: entry.failedError ?? null,
      },
      1,
    );

    return {
      paymentHash,
      status: entry.paymentStatus,
      paymentPreimage: entry.paymentStatus === "Success" ? entry.paymentPreimage : undefined,
      failedError: entry.failedError,
      feeShannons: "0",
      createdAtMs: entry.createdAtMs,
      lastUpdatedAtMs: entry.updatedAtMs,
      rpcLog: [log],
    };
  }

  async settleInvoice(
    paymentHash: Hex32,
    paymentPreimage: Hex32,
    sessionId: string,
    scopeKey: SandboxScope = "global",
  ): Promise<{ rpcLog: RpcLogEntry[] }> {
    const valid = await verifyPreimageMatchesHash(paymentPreimage, paymentHash);
    if (!valid) {
      throw new Error("Invalid payment_preimage: SHA-256(preimage) does not match payment_hash");
    }

    const { entry, session } = await this.readEntry(paymentHash, sessionId, scopeKey);
    if (entry.status !== "Received") {
      throw new Error(`Cannot settle invoice in status ${entry.status}; wait for client HTLC (Received)`);
    }

    const amt = BigInt(entry.amountShannons);
    if (scopeKey === "session" && session) {
      session.clientOfferedTlcShannons = (
        BigInt(session.clientOfferedTlcShannons) - amt
      ).toString();
      session.creatorReceivedTlcShannons = (
        BigInt(session.creatorReceivedTlcShannons) - amt
      ).toString();
      session.creatorLocalShannons = (BigInt(session.creatorLocalShannons) + amt).toString();
    }

    const log = makeLog(
      "creator",
      "settle_invoice",
      [
        {
          payment_hash: paymentHash,
          payment_preimage: `${paymentPreimage.slice(0, 10)}...${paymentPreimage.slice(-6)}`,
        },
      ],
      null,
      3,
    );

    const now = Date.now();
    entry.status = "Paid";
    entry.paymentStatus = "Success";
    entry.paymentPreimage = paymentPreimage;
    entry.updatedAtMs = now;
    entry.rpcLog = [...(entry.rpcLog ?? []), log].slice(-30);

    if (scopeKey === "session" && session) {
      session.revision = (session.revision ?? 0) + 1;
      await this.store.saveSandboxSession(sessionId, session);
    } else {
      await this.store.saveGlobalSandboxInvoice(paymentHash, entry as GlobalSandboxInvoiceState);
    }

    return { rpcLog: [log] };
  }

  async cancelInvoice(
    paymentHash: Hex32,
    sessionId: string,
    scopeKey: SandboxScope = "global",
  ): Promise<InvoiceStateResult> {
    const { entry, session } = await this.readEntry(paymentHash, sessionId, scopeKey);
    if (entry.status !== "Open" && entry.status !== "Received") {
      throw new Error(`Cannot cancel invoice in status ${entry.status}`);
    }

    const wasHeld = entry.status === "Received";
    const amt = BigInt(entry.amountShannons);
    if (wasHeld && scopeKey === "session" && session) {
      session.clientOfferedTlcShannons = (
        BigInt(session.clientOfferedTlcShannons) - amt
      ).toString();
      session.creatorReceivedTlcShannons = (
        BigInt(session.creatorReceivedTlcShannons) - amt
      ).toString();
      session.clientLocalShannons = (BigInt(session.clientLocalShannons) + amt).toString();
    }

    const log = makeLog(
      "creator",
      "cancel_invoice",
      [{ payment_hash: paymentHash }],
      { status: "Cancelled", failed_error: wasHeld ? "InvoiceCancelled" : null },
      2,
    );

    const now = Date.now();
    entry.status = "Cancelled";
    if (wasHeld) {
      entry.paymentStatus = "Failed";
      entry.failedError = "InvoiceCancelled: Creator declined held invoice and released HTLC";
    }
    entry.updatedAtMs = now;
    entry.rpcLog = [...(entry.rpcLog ?? []), log].slice(-30);

    if (scopeKey === "session" && session) {
      session.revision = (session.revision ?? 0) + 1;
      await this.store.saveSandboxSession(sessionId, session);
    } else {
      await this.store.saveGlobalSandboxInvoice(paymentHash, entry as GlobalSandboxInvoiceState);
    }

    return {
      invoiceAddress: entry.invoiceAddress,
      paymentHash,
      status: "Cancelled",
      rpcLog: [log],
    };
  }
}
