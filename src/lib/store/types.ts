import type { Hex32 } from "@/lib/crypto/vault";
import type { ZipManifestEntry } from "@/lib/crypto/zip-inspect";
import type {
  FiberCurrency,
  FiberMode,
  GlobalSandboxInvoiceState,
  RpcLogEntry,
  SandboxSessionState,
  SandboxStateStore,
} from "@/lib/fiber/types";

export type StorageBackend = "upstash" | "filesystem" | "ephemeral-tmp";

export interface DeliveryRecord {
  id: string;
  isDemoSeed: boolean;
  title: string;
  description: string;
  creatorName: string;
  filename: string;
  mimeType: string;
  fileSizeBytes: number;
  zipEntries?: ZipManifestEntry[];
  amountCkb: string;
  amountShannons: string;
  currency: FiberCurrency;
  assetSymbol: "CKB";
  paymentHash: Hex32;
  cancelTokenHash: Hex32;
  plaintextSha256: Hex32;
  ivBase64: string;
  invoiceAddress: string;
  expirySeconds: number;
  finalExpiryDeltaMs: number;
  createdAtIso: string;
  fiberMode: FiberMode;
  hasPreviewImage: boolean;
  previewMimeType?: string;
  rpcLog: RpcLogEntry[];
}

export interface DeliveryRepository extends SandboxStateStore {
  readonly backend: StorageBackend;
  saveDelivery(record: DeliveryRecord, ciphertext: Uint8Array, preview?: Uint8Array): Promise<void>;
  getDelivery(id: string): Promise<DeliveryRecord | null>;
  getCiphertext(id: string): Promise<Uint8Array | null>;
  getPreview(id: string): Promise<Uint8Array | null>;
  appendRpcLog(id: string, entries: RpcLogEntry[]): Promise<void>;
  getSandboxSession(sessionId: string): Promise<SandboxSessionState | null>;
  saveSandboxSession(sessionId: string, state: SandboxSessionState): Promise<void>;
  getGlobalSandboxInvoice(paymentHash: Hex32): Promise<GlobalSandboxInvoiceState | null>;
  saveGlobalSandboxInvoice(paymentHash: Hex32, state: GlobalSandboxInvoiceState): Promise<void>;
}
