import { ArrowDownRight } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { ChannelMeter } from "@/components/ChannelMeter";
import { IsoHandlingMarks } from "@/components/IsoHandlingMarks";
import { SampleDeliveriesBench } from "@/components/SampleDeliveriesBench";
import { SealDeliveryForm } from "@/components/SealDeliveryForm";
import {
  SANDBOX_CLIENT_INITIAL_SHANNONS,
  SANDBOX_CREATOR_INITIAL_SHANNONS,
} from "@/lib/fiber/sandbox-adapter";
import { getAllSeedDeliveries, getRuntime } from "@/lib/runtime";
import {
  decodeSandboxStateCookie,
  SANDBOX_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function DispatchWorkspacePage() {
  const { fiber, sandbox } = getRuntime();
  const seeds = await getAllSeedDeliveries();

  const initialChannelSnapshot = sandbox
    ? await (async () => {
        const cookieStore = await cookies();
        const sid = cookieStore.get(SESSION_COOKIE_NAME)?.value;
        const fromCookie = sid
          ? decodeSandboxStateCookie(cookieStore.get(SANDBOX_STATE_COOKIE_NAME)?.value, sid)
          : null;
        if (fromCookie) {
          return {
            clientLocalShannons: fromCookie.clientLocalShannons,
            heldTlcShannons: fromCookie.clientOfferedTlcShannons,
            creatorLocalShannons: fromCookie.creatorLocalShannons,
            isEstimated: false,
          };
        }
        return {
          clientLocalShannons: SANDBOX_CLIENT_INITIAL_SHANNONS.toString(),
          heldTlcShannons: "0",
          creatorLocalShannons: SANDBOX_CREATOR_INITIAL_SHANNONS.toString(),
          isEstimated: false,
        };
      })()
    : await (async () => {
        const [payerChannels, creatorChannels] = await Promise.all([
          fiber.capabilities.hasPayerNode
            ? fiber.listChannels("payer", "dispatch")
            : Promise.resolve([]),
          fiber.listChannels("creator", "dispatch"),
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
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <AppHeader initialMode={fiber.capabilities.mode} />

      {/* Airy Gallery Header */}
      <section className="border-b border-[var(--line)] bg-[var(--surface)]/70">
        <div className="mx-auto max-w-[1220px] px-4 sm:px-8 py-5 sm:py-6 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-serif text-[32px] sm:text-[40px] font-normal leading-[1.06] tracking-[-0.025em] text-[var(--text)]">
              Seal a file, <span className="italic">get paid.</span>
            </h1>
            <p className="text-[15px] text-[var(--text-muted)] max-w-[58ch]">
              Try a ready-made sample below to see sealing and unlocking live, or upload your own
              file to create a private paid delivery link.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="#seal-desk"
              className="airy-pill-primary inline-flex min-h-[42px] items-center gap-2 px-5 py-2 text-[14px] font-medium no-underline"
            >
              <span>Seal Your File</span>
              <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <Link
              href="/deliveries"
              className="airy-pill-secondary inline-flex min-h-[42px] items-center px-4 py-2 text-[14px] font-medium no-underline"
            >
              View History
            </Link>
          </div>
        </div>
      </section>

      <main className="mx-auto w-full max-w-[1220px] flex-1 px-4 sm:px-8 py-6 sm:py-7 space-y-8">
        {/* Live Payment Balance + Safety Summary */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7">
            <ChannelMeter
              snapshot={initialChannelSnapshot}
              mode={fiber.capabilities.mode}
              caption={
                fiber.capabilities.mode === "live"
                  ? "Live payment channel balance from your connected Nervos Fiber nodes."
                  : "Demo wallet balance for your browser session. All file sealing and unlocking runs live."
              }
            />
          </div>

          <div className="lg:col-span-5 airy-card flex flex-col justify-between p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="font-serif text-[21px] font-normal leading-[1.15]">
                  How your file <span className="italic">stays safe</span>
                </h2>
                <p className="text-[13px] leading-[1.55] text-[var(--text-muted)] max-w-[38ch]">
                  Your original file is sealed on your own device. Buyers preview a watermarked
                  copy, can save the sealed file first, and unlock the clean original the instant
                  payment clears.
                </p>
              </div>
              <IsoHandlingMarks compact />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3 text-[13px] text-[var(--text-muted)]">
              <span className="font-mono text-[12px]">Nervos Fiber v0.10.1</span>
              <Link
                href="/nodes"
                className="font-medium text-[var(--text)] underline underline-offset-4 hover:text-[var(--held)]"
              >
                Inspect Fiber Nodes
              </Link>
            </div>
          </div>
        </section>

        {/* Ready-to-Test Sample Deliveries */}
        <div id="sample-bench" className="scroll-mt-24">
          <SampleDeliveriesBench items={sampleItems} mode={fiber.capabilities.mode} />
        </div>

        {/* Lock & Send Custom File Form */}
        <div id="seal-desk" className="scroll-mt-24">
          <SealDeliveryForm />
        </div>
      </main>

      <footer className="mt-14 border-t border-[var(--line)] bg-[var(--surface)]">
        <div className="mx-auto flex w-full max-w-[1220px] flex-wrap items-center justify-between gap-4 px-4 sm:px-8 py-8 text-[14px] text-[var(--text-muted)]">
          <p>
            Latch — Private file handoff with instant payment, powered by Nervos Fiber{" "}
            <code className="font-mono text-xs text-[var(--text)]">v0.10.1</code>.
          </p>
          <div className="flex flex-wrap items-center gap-6 font-medium">
            <Link href="/" className="text-[var(--text)] no-underline hover:underline">
              Home
            </Link>
            <Link href="/deliveries" className="text-[var(--text)] no-underline hover:underline">
              History
            </Link>
            <Link href="/nodes" className="text-[var(--text)] no-underline hover:underline">
              Fiber Nodes
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
