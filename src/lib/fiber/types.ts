import type { Hex32 } from "@/lib/crypto/vault";

export type FiberMode = "live" | "sandbox";
export type FiberCurrency = "Fibt" | "Fibb" | "Fibd";
export type CkbInvoiceStatus = "Open" | "Cancelled" | "Expired" | "Received" | "Paid";
export type PaymentStatus = "Created" | "Inflight" | "Success" | "Failed";
export type SandboxScope = "session" | "global";

export interface FiberCapabilities {
  mode: FiberMode;
  hasPayerNode: boolean;
  currency: FiberCurrency;
  allowRuntimeRpc: boolean;
}

export interface RpcLogEntry {
  timestamp: string;
  role: "creator" | "payer";
  method: string;
  mode: FiberMode;
  durationMs: number;
  requestPreview: string;
  responsePreview: string;
  error?: string;
}

export interface UdtConfigInfo {
  name: string;
  codeHash?: string;
  hashType?: string;
  args?: string;
  autoAcceptAmount?: string;
}

export interface NodeInfoSummary {
  role: "creator" | "payer";
  version: string;
  commitHash: string;
  nodeName: string;
  pubkey: string;
  chainHash: string;
  channelCount: number;
  pendingChannelCount: number;
  peersCount: number;
  features: string[];
  fundingLockArgs?: string;
  udtConfigs: UdtConfigInfo[];
  rpcUrlLabel: string;
  reachable: boolean;
  error?: string;
}

export interface ChannelSummary {
  channelId: string;
  peerPubkey: string;
  stateName: string;
  enabled: boolean;
  localBalanceShannons: string;
  remoteBalanceShannons: string;
  offeredTlcBalanceShannons: string;
  receivedTlcBalanceShannons: string;
  pendingTlcCount: number;
}

export interface CreateHoldInvoiceInput {
  amountShannons: bigint;
  description: string;
  paymentHash: Hex32;
  expirySeconds: number;
  finalExpiryDeltaMs?: number;
}

export interface HoldInvoiceResult {
  invoiceAddress: string;
  paymentHash: Hex32;
  currency: FiberCurrency;
  expirySeconds: number;
  finalExpiryDeltaMs: number;
  rpcLog: RpcLogEntry[];
}

export interface InvoiceStateResult {
  invoiceAddress: string;
  paymentHash: Hex32;
  status: CkbInvoiceStatus;
  rpcLog: RpcLogEntry[];
}

export interface PaymentStateResult {
  paymentHash: Hex32;
  status: PaymentStatus;
  paymentPreimage?: Hex32;
  failedError?: string;
  feeShannons: string;
  createdAtMs: number;
  lastUpdatedAtMs: number;
  rpcLog: RpcLogEntry[];
}

export interface SandboxInvoiceEntry {
  paymentHash: Hex32;
  invoiceAddress: string;
  amountShannons: string;
  description: string;
  status: CkbInvoiceStatus;
  paymentStatus: PaymentStatus | null;
  paymentPreimage?: Hex32;
  failedError?: string;
  createdAtMs: number;
  updatedAtMs: number;
  rpcLog?: RpcLogEntry[];
}

export interface SandboxSessionState {
  sessionId: string;
  revision?: number;
  clientLocalShannons: string;
  clientOfferedTlcShannons: string;
  creatorLocalShannons: string;
  creatorReceivedTlcShannons: string;
  invoices: Record<string, SandboxInvoiceEntry>;
}

export type GlobalSandboxInvoiceState = SandboxInvoiceEntry;

export interface SandboxStateStore {
  getSandboxSession(sessionId: string): Promise<SandboxSessionState | null>;
  saveSandboxSession(sessionId: string, state: SandboxSessionState): Promise<void>;
  getGlobalSandboxInvoice(paymentHash: Hex32): Promise<GlobalSandboxInvoiceState | null>;
  saveGlobalSandboxInvoice(paymentHash: Hex32, state: GlobalSandboxInvoiceState): Promise<void>;
}

export interface FiberAdapter {
  readonly capabilities: FiberCapabilities;
  getNodeInfo(role: "creator" | "payer", sessionId: string): Promise<NodeInfoSummary | null>;
  listChannels(role: "creator" | "payer", sessionId: string): Promise<ChannelSummary[]>;
  createHoldInvoice(
    input: CreateHoldInvoiceInput,
    sessionId: string,
    scopeKey?: SandboxScope,
  ): Promise<HoldInvoiceResult>;
  getInvoice(
    paymentHash: Hex32,
    sessionId: string,
    scopeKey?: SandboxScope,
  ): Promise<InvoiceStateResult>;
  sendPayment(
    invoiceAddress: string,
    paymentHash: Hex32,
    amountShannons: bigint,
    sessionId: string,
    scopeKey?: SandboxScope,
  ): Promise<PaymentStateResult>;
  getPayment(
    paymentHash: Hex32,
    sessionId: string,
    scopeKey?: SandboxScope,
  ): Promise<PaymentStateResult | null>;
  settleInvoice(
    paymentHash: Hex32,
    paymentPreimage: Hex32,
    sessionId: string,
    scopeKey?: SandboxScope,
  ): Promise<{ rpcLog: RpcLogEntry[] }>;
  cancelInvoice(
    paymentHash: Hex32,
    sessionId: string,
    scopeKey?: SandboxScope,
  ): Promise<InvoiceStateResult>;
}
