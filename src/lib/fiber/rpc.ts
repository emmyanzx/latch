import type { Hex32 } from "@/lib/crypto/vault";
import { bigintToHex, defaultFinalExpiryDeltaMs, hexToBigint } from "./hex";
import type {
  ChannelSummary,
  CkbInvoiceStatus,
  CreateHoldInvoiceInput,
  FiberCurrency,
  NodeInfoSummary,
  PaymentStatus,
  RpcLogEntry,
  UdtConfigInfo,
} from "./types";

interface JsonRpcResponse<T> {
  jsonrpc: "2.0";
  id: string;
  result?: T;
  error?: { code: number; message: string; data?: unknown };
}

export class FiberRpcError extends Error {
  readonly code: number;
  readonly method: string;

  constructor(method: string, code: number, message: string) {
    super(`Fiber RPC ${method} failed (${code}): ${message}`);
    this.name = "FiberRpcError";
    this.code = code;
    this.method = method;
  }
}

function summarizePayload(payload: unknown): string {
  try {
    const raw = JSON.stringify(payload);
    return raw.length > 420 ? `${raw.slice(0, 417)}...` : raw;
  } catch {
    return "{}";
  }
}

export const DEFAULT_FIBER_RPC_TIMEOUT_MS = 10_000;

export function sanitizeRpcUrlForDisplay(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.username = "";
    parsed.password = "";
    parsed.search = "";
    parsed.hash = "";
    const normalizedPath = parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/+$/, "");
    return `${parsed.protocol}//${parsed.host}${normalizedPath}`;
  } catch {
    return "configured Fiber RPC";
  }
}

export class FiberRpcClient {
  readonly rpcUrl: string;
  readonly rpcUrlLabel: string;
  readonly role: "creator" | "payer";
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private reqCounter = 1;

  constructor(
    rpcUrl: string,
    role: "creator" | "payer",
    fetchImpl: typeof fetch = fetch,
    timeoutMs: number = DEFAULT_FIBER_RPC_TIMEOUT_MS,
  ) {
    this.rpcUrl = rpcUrl;
    this.rpcUrlLabel = sanitizeRpcUrlForDisplay(rpcUrl);
    this.role = role;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  private async call<T>(
    method: string,
    params: unknown[],
    redactedParams?: unknown[],
  ): Promise<{ result: T; log: RpcLogEntry }> {
    const id = `latch-${Date.now()}-${this.reqCounter++}`;
    const started = Date.now();
    const requestBody = {
      id,
      jsonrpc: "2.0" as const,
      method,
      params,
    };

    try {
      const response = await this.fetchImpl(this.rpcUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(requestBody),
        cache: "no-store",
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      const durationMs = Date.now() - started;
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new FiberRpcError(method, response.status, text || response.statusText);
      }

      const json = (await response.json()) as JsonRpcResponse<T>;
      if (json.error) {
        throw new FiberRpcError(method, json.error.code, json.error.message);
      }

      const log: RpcLogEntry = {
        timestamp: new Date().toISOString(),
        role: this.role,
        method,
        mode: "live",
        durationMs,
        requestPreview: summarizePayload(redactedParams ?? params),
        responsePreview: summarizePayload(json.result ?? null),
      };

      return { result: json.result as T, log };
    } catch (error) {
      if (error instanceof FiberRpcError) throw error;
      const msg = error instanceof Error ? error.message : String(error);
      throw new FiberRpcError(method, -32000, msg);
    }
  }

  async nodeInfo(): Promise<{ summary: NodeInfoSummary; log: RpcLogEntry }> {
    interface RawNodeInfo {
      version?: string;
      commit_hash?: string;
      node_name?: string | null;
      pubkey?: string;
      chain_hash?: string;
      channel_count?: string;
      pending_channel_count?: string;
      peers_count?: string;
      features?: string[];
      default_funding_lock_script?: { args?: string };
      udt_cfg_infos?: Array<{
        name?: string;
        script?: { code_hash?: string; hash_type?: string; args?: string };
        auto_accept_amount?: string;
      }>;
    }

    const { result, log } = await this.call<RawNodeInfo>("node_info", []);
    const udtConfigs: UdtConfigInfo[] = (result.udt_cfg_infos ?? []).map((u) => ({
      name: u.name ?? "UDT",
      codeHash: u.script?.code_hash,
      hashType: u.script?.hash_type,
      args: u.script?.args,
      autoAcceptAmount: u.auto_accept_amount,
    }));

    return {
      summary: {
        role: this.role,
        version: result.version ?? "0.10.1",
        commitHash: result.commit_hash ?? "",
        nodeName: result.node_name || `fiber-${this.role}`,
        pubkey: result.pubkey ?? "",
        chainHash: result.chain_hash ?? "",
        channelCount: Number(hexToBigint(result.channel_count)),
        pendingChannelCount: Number(hexToBigint(result.pending_channel_count)),
        peersCount: Number(hexToBigint(result.peers_count)),
        features: result.features ?? [],
        fundingLockArgs: result.default_funding_lock_script?.args,
        udtConfigs,
        rpcUrlLabel: this.rpcUrlLabel,
        reachable: true,
      },
      log,
    };
  }

  async listChannels(): Promise<{ channels: ChannelSummary[]; log: RpcLogEntry }> {
    interface RawChannel {
      channel_id?: string;
      pubkey?: string;
      state?: { state_name?: string };
      enabled?: boolean;
      local_balance?: string;
      remote_balance?: string;
      offered_tlc_balance?: string;
      received_tlc_balance?: string;
      pending_tlcs?: unknown[];
    }

    const { result, log } = await this.call<{ channels?: RawChannel[] }>("list_channels", [{}]);
    const channels: ChannelSummary[] = (result.channels ?? []).map((ch) => ({
      channelId: ch.channel_id ?? "",
      peerPubkey: ch.pubkey ?? "",
      stateName: ch.state?.state_name ?? "Unknown",
      enabled: ch.enabled ?? true,
      localBalanceShannons: hexToBigint(ch.local_balance).toString(),
      remoteBalanceShannons: hexToBigint(ch.remote_balance).toString(),
      offeredTlcBalanceShannons: hexToBigint(ch.offered_tlc_balance).toString(),
      receivedTlcBalanceShannons: hexToBigint(ch.received_tlc_balance).toString(),
      pendingTlcCount: Array.isArray(ch.pending_tlcs) ? ch.pending_tlcs.length : 0,
    }));

    return { channels, log };
  }

  async newHoldInvoice(
    input: CreateHoldInvoiceInput,
    currency: FiberCurrency,
  ): Promise<{ invoiceAddress: string; finalExpiryDeltaMs: number; log: RpcLogEntry }> {
    const finalExpiryDeltaMs = input.finalExpiryDeltaMs ?? defaultFinalExpiryDeltaMs(currency);
    const paramObj = {
      amount: bigintToHex(input.amountShannons),
      currency,
      description: input.description,
      payment_hash: input.paymentHash,
      hash_algorithm: "sha256",
      expiry: bigintToHex(input.expirySeconds),
      final_expiry_delta: bigintToHex(finalExpiryDeltaMs),
    };

    const { result, log } = await this.call<{ invoice_address: string }>("new_invoice", [paramObj]);
    return {
      invoiceAddress: result.invoice_address,
      finalExpiryDeltaMs,
      log,
    };
  }

  async getInvoice(paymentHash: Hex32): Promise<{
    invoiceAddress: string;
    status: CkbInvoiceStatus;
    log: RpcLogEntry;
  }> {
    const { result, log } = await this.call<{
      invoice_address: string;
      status: CkbInvoiceStatus;
    }>("get_invoice", [{ payment_hash: paymentHash }]);

    return {
      invoiceAddress: result.invoice_address,
      status: result.status,
      log,
    };
  }

  async settleInvoice(paymentHash: Hex32, paymentPreimage: Hex32): Promise<{ log: RpcLogEntry }> {
    const { log } = await this.call<null>(
      "settle_invoice",
      [{ payment_hash: paymentHash, payment_preimage: paymentPreimage }],
      [
        {
          payment_hash: paymentHash,
          payment_preimage: `${paymentPreimage.slice(0, 10)}...${paymentPreimage.slice(-6)}`,
        },
      ],
    );
    return { log };
  }

  async cancelInvoice(paymentHash: Hex32): Promise<{
    invoiceAddress: string;
    status: CkbInvoiceStatus;
    log: RpcLogEntry;
  }> {
    const { result, log } = await this.call<{
      invoice_address: string;
      status: CkbInvoiceStatus;
    }>("cancel_invoice", [{ payment_hash: paymentHash }]);

    return {
      invoiceAddress: result.invoice_address,
      status: result.status,
      log,
    };
  }

  async sendPayment(invoiceAddress: string): Promise<{
    paymentHash: Hex32;
    status: PaymentStatus;
    paymentPreimage?: Hex32;
    failedError?: string;
    feeShannons: string;
    createdAtMs: number;
    lastUpdatedAtMs: number;
    log: RpcLogEntry;
  }> {
    interface RawPayment {
      payment_hash: Hex32;
      status: PaymentStatus;
      payment_preimage?: Hex32 | null;
      failed_error?: string | null;
      fee?: string;
      created_at?: string;
      last_updated_at?: string;
    }

    const { result, log } = await this.call<RawPayment>("send_payment", [
      { invoice: invoiceAddress },
    ]);

    return {
      paymentHash: result.payment_hash,
      status: result.status,
      paymentPreimage: result.payment_preimage ?? undefined,
      failedError: result.failed_error ?? undefined,
      feeShannons: hexToBigint(result.fee).toString(),
      createdAtMs: Number(hexToBigint(result.created_at)) || Date.now(),
      lastUpdatedAtMs: Number(hexToBigint(result.last_updated_at)) || Date.now(),
      log,
    };
  }

  async getPayment(paymentHash: Hex32): Promise<{
    paymentHash: Hex32;
    status: PaymentStatus;
    paymentPreimage?: Hex32;
    failedError?: string;
    feeShannons: string;
    createdAtMs: number;
    lastUpdatedAtMs: number;
    log: RpcLogEntry;
  } | null> {
    interface RawPayment {
      payment_hash: Hex32;
      status: PaymentStatus;
      payment_preimage?: Hex32 | null;
      failed_error?: string | null;
      fee?: string;
      created_at?: string;
      last_updated_at?: string;
    }

    try {
      const { result, log } = await this.call<RawPayment>("get_payment", [
        { payment_hash: paymentHash },
      ]);
      return {
        paymentHash: result.payment_hash,
        status: result.status,
        paymentPreimage: result.payment_preimage ?? undefined,
        failedError: result.failed_error ?? undefined,
        feeShannons: hexToBigint(result.fee).toString(),
        createdAtMs: Number(hexToBigint(result.created_at)) || Date.now(),
        lastUpdatedAtMs: Number(hexToBigint(result.last_updated_at)) || Date.now(),
        log,
      };
    } catch (error) {
      if (error instanceof FiberRpcError && /not found|Payment session not found/i.test(error.message)) {
        return null;
      }
      throw error;
    }
  }
}
