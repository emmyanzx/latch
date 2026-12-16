import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { ChannelMeter } from "@/components/ChannelMeter";
import { ProofStamp } from "@/components/ProofStamp";
import { SampleDeliveriesBench } from "@/components/SampleDeliveriesBench";
import { SealDeliveryForm } from "@/components/SealDeliveryForm";
import {
  SANDBOX_CLIENT_INITIAL_SHANNONS,
  SANDBOX_CREATOR_INITIAL_SHANNONS,
} from "@/lib/fiber/sandbox-adapter";
import { getAllSeedDeliveries, getRuntime } from "@/lib/runtime";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { fiber, sandbox } = getRuntime();
  const seeds = await getAllSeedDeliveries();

  const initialChannelSnapshot = sandbox
    ? {
        clientLocalShannons: SANDBOX_CLIENT_INITIAL_SHANNONS.toString(),
        heldTlcShannons: "0",
        creatorLocalShannons: SANDBOX_CREATOR_INITIAL_SHANNONS.toString(),
        isEstimated: false,
      }
    : await (async () => {
        const [payerChannels, creatorChannels] = await Promise.all([
          fiber.capabilities.hasPayerNode
            ? fiber.listChannels("payer", "home")
            : Promise.resolve([]),
          fiber.listChannels("creator", "home"),
        ]);
        const sum = (list: typeof creatorChannels, key: keyof (typeof creatorChannels)[number]) =>
          list.reduce((acc, ch) => acc + BigInt(String(ch[key] || "0")), 0n);
        const clientLocalRaw = sum(payerChannels, "localBalanceShannons");
        const received = sum(creatorChannels, "receivedTlcBalanceShannons");
        const offered = sum(payerChannels, "offeredTlcBalanceShannons");
        const clientSpendable = clientLocalRaw > offered ? clientLocalRaw - offered : 0n;
        return {
          clientLocalShannons: clientSpendable.toString(),
          heldTlcShannons: (received > 0n ? received : offered).toString(),
          creatorLocalShannons: sum(creatorChannels, "localBalanceShannons").toString(),
          isEstimated: !fiber.capabilities.hasPayerNode,
        };
      })();

  const sampleItems = seeds.map((s) => ({
    id: s.id,
    slug: s.id.replace(/^demo-/, ""),
    title: s.title,
    description: s.description,
    creatorName: s.creatorName,
    filename: s.filename,
    mimeType: s.mimeType,
    fileSizeBytes: s.fileSizeBytes,
    amountCkb: s.amountCkb,
    hasPreviewImage: s.hasPreviewImage,
  }));

  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader initialMode={fiber.capabilities.mode} />

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 sm:px-8 py-10 space-y-12">
        {/* Asymmetric Editorial Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-4">
            <h1 className="font-serif text-[38px] sm:text-[46px] font-medium leading-[1.06] tracking-[-0.025em]">
              Deliver encrypted work and settle CKB in one atomic Fiber step.
            </h1>
            <p className="text-[17px] text-[var(--text-muted)] max-w-[60ch]">
              Encrypt your deliverable locally with <code className="font-mono text-[15px] text-[var(--text)]">AES-256-GCM</code>, lock payment inside a Nervos Fiber Hold Invoice, and release the file decryption key at the exact millisecond your channel claims funds.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <ProofStamp label="SHA-256 HASH LOCK" tone="accent" />
              <ProofStamp label="ZERO FUND CUSTODY" tone="neutral" />
              <Link
                href="/nodes"
                className="inline-flex min-h-[44px] items-center px-2 text-[15px] font-medium text-[var(--accent)] underline underline-offset-4 hover:text-[var(--accent-hover)]"
              >
                Inspect Fiber v0.10.1 nodes
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <ChannelMeter
              snapshot={initialChannelSnapshot}
              mode={fiber.capabilities.mode}
              caption={
                fiber.capabilities.mode === "live"
                  ? "Live channel liquidity queried from your connected fnn v0.10.1 nodes."
                  : "Per-session Fiber Testnet Sandbox balance. All encryption and SHA-256 proofs run live in your browser."
              }
            />
          </div>
        </section>

        {/* Ready-to-Test Sample Bench first for instant evaluation, paired with Custom Seal Form */}
        <SampleDeliveriesBench items={sampleItems} mode={fiber.capabilities.mode} />

        <SealDeliveryForm />
      </main>

      <footer className="border-t border-[var(--line)] bg-[var(--surface)] mt-12">
        <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 sm:px-8 py-6 text-[14px] text-[var(--text-muted)]">
          <p>
            Latch — Zero-custody atomic file delivery built on Nervos CKB Fiber Network{" "}
            <code className="font-mono text-xs text-[var(--text)]">v0.10.1</code> Hold Invoices.
          </p>
          <div className="flex items-center gap-5">
            <Link href="/deliveries" className="text-[var(--text)] hover:underline">
              Local Ledger
            </Link>
            <Link href="/nodes" className="text-[var(--text)] hover:underline">
              Node & Channel Console
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
