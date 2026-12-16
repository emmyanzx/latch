import type { Hex32 } from "@/lib/crypto/vault";
import { FiberRpcClient } from "./rpc";
import type {
  ChannelSummary,
  CreateHoldInvoiceInput,
  FiberAdapter,
  FiberCapabilities,
  FiberCurrency,
  HoldInvoiceResult,
  InvoiceStateResult,
  NodeInfoSummary,
  PaymentStateResult,
  RpcLogEntry,
} from "./types";

export class PayerNodeUnavailableError extends Error {
  constructor() {
    super(
      "No local payer node is configured (Creator-Only Live mode). Pay this Hold Invoice using your external Fiber wallet and paste the revealed preimage below.",
    );
    this.name = "PayerNodeUnavailableError";
  }
}

export class LiveFnnAdapter implements FiberAdapter {
  readonly capabilities: FiberCapabilities;
  private readonly creatorRpc: FiberRpcClient;
  private readonly payerRpc: FiberRpcClient | null;

  constructor(options: {
    creatorRpcUrl: string;
    payerRpcUrl: string | null;
    currency: FiberCurrency;
    allowRuntimeRpc: boolean;
    fetchImpl?: typeof fetch;
  }) {
    const fetchImpl = options.fetchImpl ?? fetch;
    this.creatorRpc = new FiberRpcClient(options.creatorRpcUrl, "creator", fetchImpl);
    this.payerRpc = options.payerRpcUrl
      ? new FiberRpcClient(options.payerRpcUrl, "payer", fetchImpl)
      : null;

    this.capabilities = {
      mode: "live",
      hasPayerNode: this.payerRpc !== null,
      currency: options.currency,
      allowRuntimeRpc: options.allowRuntimeRpc,
    };
  }

  async getNodeInfo(role: "creator" | "payer", _sessionId?: string): Promise<NodeInfoSummary | null> {
    void _sessionId;
    const client = role === "creator" ? this.creatorRpc : this.payerRpc;
    if (!client) return null;
    try {
      const { summary } = await client.nodeInfo();
      return summary;
    } catch (error) {
      return {
        role,
        version: "unreachable",
        commitHash: "",
        nodeName: `fiber-${role}`,
        pubkey: "",
        chainHash: "",
        channelCount: 0,
        pendingChannelCount: 0,
        peersCount: 0,
        features: [],
        udtConfigs: [],
        rpcUrlLabel: client.rpcUrlLabel,
        reachable: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  async listChannels(role: "creator" | "payer", _sessionId?: string): Promise<ChannelSummary[]> {
    void _sessionId;
    const client = role === "creator" ? this.creatorRpc : this.payerRpc;
    if (!client) return [];
    try {
      const { channels } = await client.listChannels();
      return channels;
    } catch {
      return [];
    }
  }

  async createHoldInvoice(
    input: CreateHoldInvoiceInput,
    _sessionId?: string,
    _scopeKey?: "session" | "global",
  ): Promise<HoldInvoiceResult> {
    void _sessionId;
    void _scopeKey;
    const { invoiceAddress, finalExpiryDeltaMs, log } = await this.creatorRpc.newHoldInvoice(
      input,
      this.capabilities.currency,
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

  async getInvoice(
    paymentHash: Hex32,
    _sessionId?: string,
    _scopeKey?: "session" | "global",
  ): Promise<InvoiceStateResult> {
    void _sessionId;
    void _scopeKey;
    const { invoiceAddress, status, log } = await this.creatorRpc.getInvoice(paymentHash);
    return {
      invoiceAddress,
      paymentHash,
      status,
      rpcLog: [log],
    };
  }

  async sendPayment(
    invoiceAddress: string,
    _paymentHash?: Hex32,
    _amountShannons?: bigint,
    _sessionId?: string,
    _scopeKey?: "session" | "global",
  ): Promise<PaymentStateResult> {
    void _paymentHash;
    void _amountShannons;
    void _sessionId;
    void _scopeKey;
    if (!this.payerRpc) {
      throw new PayerNodeUnavailableError();
    }
    const res = await this.payerRpc.sendPayment(invoiceAddress);
    return {
      paymentHash: res.paymentHash,
      status: res.status,
      paymentPreimage: res.paymentPreimage,
      failedError: res.failedError,
      feeShannons: res.feeShannons,
      createdAtMs: res.createdAtMs,
      lastUpdatedAtMs: res.lastUpdatedAtMs,
      rpcLog: [res.log],
    };
  }

  async getPayment(
    paymentHash: Hex32,
    _sessionId?: string,
    _scopeKey?: "session" | "global",
  ): Promise<PaymentStateResult | null> {
    void _sessionId;
    void _scopeKey;
    if (!this.payerRpc) return null;
    const res = await this.payerRpc.getPayment(paymentHash);
    if (!res) return null;
    return {
      paymentHash: res.paymentHash,
      status: res.status,
      paymentPreimage: res.paymentPreimage,
      failedError: res.failedError,
      feeShannons: res.feeShannons,
      createdAtMs: res.createdAtMs,
      lastUpdatedAtMs: res.lastUpdatedAtMs,
      rpcLog: [res.log],
    };
  }

  async settleInvoice(
    paymentHash: Hex32,
    paymentPreimage: Hex32,
    _sessionId?: string,
    _scopeKey?: "session" | "global",
  ): Promise<{ rpcLog: RpcLogEntry[] }> {
    void _sessionId;
    void _scopeKey;
    const { log } = await this.creatorRpc.settleInvoice(paymentHash, paymentPreimage);
    return { rpcLog: [log] };
  }

  async cancelInvoice(
    paymentHash: Hex32,
    _sessionId?: string,
    _scopeKey?: "session" | "global",
  ): Promise<InvoiceStateResult> {
    void _sessionId;
    void _scopeKey;
    const { invoiceAddress, status, log } = await this.creatorRpc.cancelInvoice(paymentHash);
    return {
      invoiceAddress,
      paymentHash,
      status,
      rpcLog: [log],
    };
  }
}
