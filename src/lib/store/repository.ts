import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Hex32 } from "@/lib/crypto/vault";
import type {
  GlobalSandboxInvoiceState,
  RpcLogEntry,
  SandboxSessionState,
} from "@/lib/fiber/types";
import type { DeliveryRecord, DeliveryRepository, StorageBackend } from "./types";

const CUSTOM_DELIVERY_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const SANDBOX_SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours
const SAFE_KEY_REGEX = /^[a-zA-Z0-9_-]+$/;

function sanitizeFilename(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "_");
  if (!SAFE_KEY_REGEX.test(cleaned)) {
    throw new Error("Invalid storage identifier");
  }
  return cleaned;
}

export function resolveStorageBackend(
  env: Record<string, string | undefined> = process.env,
): StorageBackend {
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    return "upstash";
  }
  if (env.VERCEL === "1" || env.VERCEL === "true") {
    return "ephemeral-tmp";
  }
  return "filesystem";
}

class FileSystemDeliveryRepository implements DeliveryRepository {
  readonly backend: StorageBackend;
  private readonly rootDir: string;

  constructor(rootDir: string, backend: "filesystem" | "ephemeral-tmp") {
    this.rootDir = rootDir;
    this.backend = backend;
    this.ensureDirs();
  }

  private ensureDirs(): void {
    for (const sub of ["deliveries", "blobs", "previews", "sandbox", "sandbox-global"]) {
      mkdirSync(path.join(this.rootDir, sub), { recursive: true });
    }
  }

  private manifestPath(id: string): string {
    return path.join(this.rootDir, "deliveries", `${sanitizeFilename(id)}.json`);
  }

  private blobPath(id: string): string {
    return path.join(this.rootDir, "blobs", `${sanitizeFilename(id)}.enc`);
  }

  private previewPath(id: string): string {
    return path.join(this.rootDir, "previews", `${sanitizeFilename(id)}.bin`);
  }

  private sessionPath(sid: string): string {
    return path.join(this.rootDir, "sandbox", `${sanitizeFilename(sid)}.json`);
  }

  private globalInvPath(paymentHash: Hex32): string {
    return path.join(this.rootDir, "sandbox-global", `${sanitizeFilename(paymentHash)}.json`);
  }

  async saveDelivery(
    record: DeliveryRecord,
    ciphertext: Uint8Array,
    preview?: Uint8Array,
  ): Promise<void> {
    this.ensureDirs();
    writeFileSync(this.manifestPath(record.id), JSON.stringify(record, null, 2), "utf8");
    writeFileSync(this.blobPath(record.id), Buffer.from(ciphertext));
    if (preview) {
      writeFileSync(this.previewPath(record.id), Buffer.from(preview));
    }
  }

  async getDelivery(id: string): Promise<DeliveryRecord | null> {
    const file = this.manifestPath(id);
    if (!existsSync(file)) return null;
    try {
      return JSON.parse(readFileSync(file, "utf8")) as DeliveryRecord;
    } catch {
      return null;
    }
  }

  async getCiphertext(id: string): Promise<Uint8Array | null> {
    const file = this.blobPath(id);
    if (!existsSync(file)) return null;
    return new Uint8Array(readFileSync(file));
  }

  async getPreview(id: string): Promise<Uint8Array | null> {
    const file = this.previewPath(id);
    if (!existsSync(file)) return null;
    return new Uint8Array(readFileSync(file));
  }

  async appendRpcLog(id: string, entries: RpcLogEntry[]): Promise<void> {
    if (entries.length === 0) return;
    const existing = await this.getDelivery(id);
    if (!existing) return;
    existing.rpcLog = [...existing.rpcLog, ...entries].slice(-50);
    writeFileSync(this.manifestPath(id), JSON.stringify(existing, null, 2), "utf8");
  }

  async getSandboxSession(sessionId: string): Promise<SandboxSessionState | null> {
    const file = this.sessionPath(sessionId);
    if (!existsSync(file)) return null;
    try {
      return JSON.parse(readFileSync(file, "utf8")) as SandboxSessionState;
    } catch {
      return null;
    }
  }

  async saveSandboxSession(sessionId: string, state: SandboxSessionState): Promise<void> {
    this.ensureDirs();
    writeFileSync(this.sessionPath(sessionId), JSON.stringify(state, null, 2), "utf8");
  }

  async getGlobalSandboxInvoice(paymentHash: Hex32): Promise<GlobalSandboxInvoiceState | null> {
    const file = this.globalInvPath(paymentHash);
    if (!existsSync(file)) return null;
    try {
      return JSON.parse(readFileSync(file, "utf8")) as GlobalSandboxInvoiceState;
    } catch {
      return null;
    }
  }

  async saveGlobalSandboxInvoice(
    paymentHash: Hex32,
    state: GlobalSandboxInvoiceState,
  ): Promise<void> {
    this.ensureDirs();
    writeFileSync(this.globalInvPath(paymentHash), JSON.stringify(state, null, 2), "utf8");
  }
}

class UpstashRedisDeliveryRepository implements DeliveryRepository {
  readonly backend: StorageBackend = "upstash";
  private readonly baseUrl: string;
  private readonly token: string;

  constructor(baseUrl: string, token: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.token = token;
  }

  private async cmd<T>(command: Array<string | number>): Promise<T | null> {
    const res = await fetch(this.baseUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Upstash REST error (${res.status})`);
    }
    const json = (await res.json()) as { result?: T | null; error?: string };
    if (json.error) {
      throw new Error(`Upstash Redis error: ${json.error}`);
    }
    return json.result ?? null;
  }

  async saveDelivery(
    record: DeliveryRecord,
    ciphertext: Uint8Array,
    preview?: Uint8Array,
  ): Promise<void> {
    const jobs: Array<Promise<unknown>> = [
      this.cmd([
        "SET",
        `latch:del:${record.id}`,
        JSON.stringify(record),
        "EX",
        CUSTOM_DELIVERY_TTL_SECONDS,
      ]),
      this.cmd([
        "SET",
        `latch:blob:${record.id}`,
        Buffer.from(ciphertext).toString("base64"),
        "EX",
        CUSTOM_DELIVERY_TTL_SECONDS,
      ]),
    ];
    if (preview) {
      jobs.push(
        this.cmd([
          "SET",
          `latch:prev:${record.id}`,
          Buffer.from(preview).toString("base64"),
          "EX",
          CUSTOM_DELIVERY_TTL_SECONDS,
        ]),
      );
    }
    await Promise.all(jobs);
  }

  async getDelivery(id: string): Promise<DeliveryRecord | null> {
    const raw = await this.cmd<string>(["GET", `latch:del:${id}`]);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as DeliveryRecord;
    } catch {
      return null;
    }
  }

  async getCiphertext(id: string): Promise<Uint8Array | null> {
    const raw = await this.cmd<string>(["GET", `latch:blob:${id}`]);
    if (!raw) return null;
    return new Uint8Array(Buffer.from(raw, "base64"));
  }

  async getPreview(id: string): Promise<Uint8Array | null> {
    const raw = await this.cmd<string>(["GET", `latch:prev:${id}`]);
    if (!raw) return null;
    return new Uint8Array(Buffer.from(raw, "base64"));
  }

  async appendRpcLog(id: string, entries: RpcLogEntry[]): Promise<void> {
    if (entries.length === 0) return;
    const existing = await this.getDelivery(id);
    if (!existing) return;
    existing.rpcLog = [...existing.rpcLog, ...entries].slice(-50);
    await this.cmd([
      "SET",
      `latch:del:${id}`,
      JSON.stringify(existing),
      "EX",
      CUSTOM_DELIVERY_TTL_SECONDS,
    ]);
  }

  async getSandboxSession(sessionId: string): Promise<SandboxSessionState | null> {
    const raw = await this.cmd<string>(["GET", `latch:sbx:${sessionId}`]);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as SandboxSessionState;
    } catch {
      return null;
    }
  }

  async saveSandboxSession(sessionId: string, state: SandboxSessionState): Promise<void> {
    await this.cmd([
      "SET",
      `latch:sbx:${sessionId}`,
      JSON.stringify(state),
      "EX",
      SANDBOX_SESSION_TTL_SECONDS,
    ]);
  }

  async getGlobalSandboxInvoice(paymentHash: Hex32): Promise<GlobalSandboxInvoiceState | null> {
    const raw = await this.cmd<string>(["GET", `latch:sbx-inv:${paymentHash}`]);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as GlobalSandboxInvoiceState;
    } catch {
      return null;
    }
  }

  async saveGlobalSandboxInvoice(
    paymentHash: Hex32,
    state: GlobalSandboxInvoiceState,
  ): Promise<void> {
    await this.cmd([
      "SET",
      `latch:sbx-inv:${paymentHash}`,
      JSON.stringify(state),
      "EX",
      CUSTOM_DELIVERY_TTL_SECONDS,
    ]);
  }
}

export function createDeliveryRepository(options?: {
  rootDir?: string;
  backendOverride?: StorageBackend;
  env?: Record<string, string | undefined>;
}): DeliveryRepository {
  const env = options?.env ?? process.env;
  const backend = options?.backendOverride ?? resolveStorageBackend(env);

  if (backend === "upstash" && env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    return new UpstashRedisDeliveryRepository(
      env.UPSTASH_REDIS_REST_URL,
      env.UPSTASH_REDIS_REST_TOKEN,
    );
  }

  if (backend === "ephemeral-tmp") {
    return new FileSystemDeliveryRepository(
      options?.rootDir ?? "/tmp/latch-data",
      "ephemeral-tmp",
    );
  }

  const localDir =
    options?.rootDir ?? env.LATCH_DATA_DIR ?? path.resolve(process.cwd(), ".latch-data");
  return new FileSystemDeliveryRepository(localDir, "filesystem");
}
