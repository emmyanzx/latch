import {
  getAllSeedDeliveries,
  getSeedCiphertext,
  getSeedDelivery,
  getSeedDemoCredentials,
  getSeedPreview,
  isDemoSeedId,
} from "@/lib/demo/seeds";
import { LiveFnnAdapter } from "@/lib/fiber/live-adapter";
import {
  SANDBOX_CLIENT_INITIAL_SHANNONS,
  SANDBOX_CREATOR_INITIAL_SHANNONS,
  SandboxFiberAdapter,
} from "@/lib/fiber/sandbox-adapter";
import type {
  ChannelSummary,
  FiberAdapter,
  FiberCurrency,
  SandboxScope,
} from "@/lib/fiber/types";
import { createDeliveryRepository } from "@/lib/store/repository";
import type { DeliveryRecord, DeliveryRepository } from "@/lib/store/types";

interface RuntimeRpcOverride {
  creatorRpcUrl: string | null;
  payerRpcUrl: string | null;
}

interface LatchRuntime {
  repo: DeliveryRepository;
  fiber: FiberAdapter;
  sandbox: SandboxFiberAdapter | null;
}

let cachedRuntime: LatchRuntime | null = null;
let runtimeOverride: RuntimeRpcOverride | null = null;

function parseCurrency(raw: string | undefined): FiberCurrency {
  if (raw === "Fibb" || raw === "Fibd" || raw === "Fibt") return raw;
  return "Fibt";
}

export function isRuntimeRpcOverrideAllowed(): boolean {
  return process.env.LATCH_ALLOW_RUNTIME_RPC === "true";
}

export function getRuntime(): LatchRuntime {
  if (cachedRuntime) return cachedRuntime;

  const repo = createDeliveryRepository();
  const currency = parseCurrency(process.env.FIBER_CURRENCY);
  const allowRuntimeRpc = isRuntimeRpcOverrideAllowed();

  const creatorRpcUrl =
    (allowRuntimeRpc && runtimeOverride !== null
      ? runtimeOverride.creatorRpcUrl
      : process.env.FIBER_CREATOR_RPC_URL?.trim()) || null;
  const payerRpcUrl =
    (allowRuntimeRpc && runtimeOverride !== null
      ? runtimeOverride.payerRpcUrl
      : process.env.FIBER_PAYER_RPC_URL?.trim()) || null;

  if (creatorRpcUrl) {
    const live = new LiveFnnAdapter({
      creatorRpcUrl,
      payerRpcUrl,
      currency,
      allowRuntimeRpc,
    });
    cachedRuntime = { repo, fiber: live, sandbox: null };
    return cachedRuntime;
  }

  const sandbox = new SandboxFiberAdapter(repo, { currency, allowRuntimeRpc });
  cachedRuntime = { repo, fiber: sandbox, sandbox };
  return cachedRuntime;
}

export function setRuntimeRpcOverride(override: RuntimeRpcOverride | null): LatchRuntime {
  if (!isRuntimeRpcOverrideAllowed()) {
    throw new Error("Runtime RPC overrides are disabled in this environment");
  }
  runtimeOverride = override;
  cachedRuntime = null;
  return getRuntime();
}

export function resetRuntimeForTests(): void {
  cachedRuntime = null;
  runtimeOverride = null;
}

export async function resolveDeliveryRecord(
  id: string,
  sessionId: string,
): Promise<{
  record: DeliveryRecord;
  isSeed: boolean;
  scope: SandboxScope;
} | null> {
  const { repo, sandbox } = getRuntime();
  if (isDemoSeedId(id)) {
    const seed = await getSeedDelivery(id);
    if (!seed) return null;
    if (sandbox) {
      const inv = await sandbox.ensureSessionSeedInvoice(sessionId, {
        paymentHash: seed.paymentHash,
        amountShannons: BigInt(seed.amountShannons),
        description: seed.title,
      });
      seed.invoiceAddress = inv.invoiceAddress;
    }
    return { record: seed, isSeed: true, scope: "session" };
  }

  const record = await repo.getDelivery(id);
  if (!record) return null;
  return { record, isSeed: false, scope: "global" };
}

export async function resolveCiphertextBytes(id: string): Promise<Uint8Array | null> {
  if (isDemoSeedId(id)) return getSeedCiphertext(id);
  return getRuntime().repo.getCiphertext(id);
}

export async function resolvePreviewBytes(id: string): Promise<Uint8Array | null> {
  if (isDemoSeedId(id)) return getSeedPreview(id);
  return getRuntime().repo.getPreview(id);
}

export async function getDeliveryChannelSnapshot(
  record: DeliveryRecord,
  sessionId: string,
  scope: SandboxScope,
): Promise<{
  clientLocalShannons: string;
  heldTlcShannons: string;
  creatorLocalShannons: string;
  isEstimated: boolean;
}> {
  const { fiber, sandbox } = getRuntime();

  if (sandbox) {
    if (scope === "global") {
      const snap = await sandbox.getGlobalDeliveryChannelSnapshot(record.paymentHash);
      return { ...snap, isEstimated: false };
    }
    const [payerChannels, creatorChannels] = await Promise.all([
      sandbox.listChannels("payer", sessionId),
      sandbox.listChannels("creator", sessionId),
    ]);
    return {
      clientLocalShannons:
        payerChannels[0]?.localBalanceShannons ?? SANDBOX_CLIENT_INITIAL_SHANNONS.toString(),
      heldTlcShannons: payerChannels[0]?.offeredTlcBalanceShannons ?? "0",
      creatorLocalShannons:
        creatorChannels[0]?.localBalanceShannons ?? SANDBOX_CREATOR_INITIAL_SHANNONS.toString(),
      isEstimated: false,
    };
  }

  // Live Fiber node balances
  const [payerChannels, creatorChannels] = await Promise.all([
    fiber.capabilities.hasPayerNode ? fiber.listChannels("payer", sessionId) : Promise.resolve<ChannelSummary[]>([]),
    fiber.listChannels("creator", sessionId),
  ]);

  const sumField = (list: ChannelSummary[], key: keyof ChannelSummary) =>
    list.reduce((acc, ch) => acc + BigInt(String(ch[key] || "0")), 0n);

  const clientLocalRaw = sumField(payerChannels, "localBalanceShannons");
  const offeredTlc = sumField(payerChannels, "offeredTlcBalanceShannons");
  const receivedTlc = sumField(creatorChannels, "receivedTlcBalanceShannons");
  const creatorLocal = sumField(creatorChannels, "localBalanceShannons");
  // In fnn v0.10.1, local_balance includes offered_tlc_balance while HTLC is committed/in-flight
  const clientSpendable = clientLocalRaw > offeredTlc ? clientLocalRaw - offeredTlc : 0n;

  return {
    clientLocalShannons: clientSpendable.toString(),
    heldTlcShannons: (receivedTlc > 0n ? receivedTlc : offeredTlc).toString(),
    creatorLocalShannons: creatorLocal.toString(),
    isEstimated: !fiber.capabilities.hasPayerNode,
  };
}

export { getAllSeedDeliveries, getSeedDemoCredentials, isDemoSeedId };
