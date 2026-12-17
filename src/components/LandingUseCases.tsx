import { Code2, Gamepad2, Palette, Send } from "lucide-react";
import { ScrollReveal } from "./ScrollReveal";

interface UseCaseSpec {
  audience: string;
  deliverables: string;
  proofMode: string;
  typicalTicket: string;
  chipBg: string;
  chipColor: string;
  icon: "design" | "game" | "code" | "chat";
}

const USE_CASES: UseCaseSpec[] = [
  {
    audience: "Designers & Brand Studios",
    deliverables:
      "Send logos, brand guides, social kits, and UI screens with a clean watermarked preview. As soon as your client pays, the crisp original unlocks right on the same page.",
    proofMode: "Watermarked preview",
    typicalTicket: "Logos, UI kits, brand sheets",
    chipBg: "var(--chip-warm-bg)",
    chipColor: "var(--chip-warm)",
    icon: "design",
  },
  {
    audience: "Game Artists & Asset Makers",
    deliverables:
      "Deliver pixel tilesets, sprites, sound packs, or ZIP folders. Buyers see the artwork preview or the full list of files inside a ZIP before paying.",
    proofMode: "Preview or ZIP file list",
    typicalTicket: "Sprites, audio, asset packs",
    chipBg: "var(--held-surface)",
    chipColor: "var(--held)",
    icon: "game",
  },
  {
    audience: "Developers & Code Auditors",
    deliverables:
      "Share security reviews, bug-fix patches, or technical reports with built-in file verification so your client knows the file was never altered.",
    proofMode: "Verified file proof",
    typicalTicket: "Audits, scripts, code packs",
    chipBg: "var(--settled-surface)",
    chipColor: "var(--settled)",
    icon: "code",
  },
  {
    audience: "Remote Contractors & Agencies",
    deliverables:
      "Drop one private link right inside WhatsApp, Telegram, or Discord. No client sign-ups, no 20% marketplace fees, and buyers can also pay from any Fiber wallet.",
    proofMode: "One private link",
    typicalTicket: "Direct chat handoffs",
    chipBg: "var(--surface-subtle)",
    chipColor: "var(--text)",
    icon: "chat",
  },
];

const VERIFIED_METRICS = [
  {
    value: "Under 1s",
    label: "Instant payout & unlock",
    detail:
      "Measured 161 ms on live Nervos Fiber Testnet from clicking Release to unlocking the file.",
  },
  {
    value: "Zero",
    label: "Middleman access",
    detail:
      "Your file is sealed on your own device. Nobody on our server can open it or hold your money.",
  },
  {
    value: "5 checks",
    label: "Automatic verification",
    detail:
      "The buyer’s browser automatically checks the file matches before unlocking the original.",
  },
  {
    value: "Auto-refund",
    label: "Built-in buyer protection",
    detail:
      "If a creator never releases the file, the payment hold expires and returns the buyer’s money.",
  },
];

function UseCaseIcon({ icon }: { icon: UseCaseSpec["icon"] }) {
  if (icon === "design") return <Palette className="h-4 w-4" aria-hidden="true" />;
  if (icon === "game") return <Gamepad2 className="h-4 w-4" aria-hidden="true" />;
  if (icon === "code") return <Code2 className="h-4 w-4" aria-hidden="true" />;
  return <Send className="h-4 w-4" aria-hidden="true" />;
}

export function LandingUseCases() {
  return (
    <div className="space-y-12">
      {/* Airy Asymmetric 2x2 Creator Cards with Staggered Reveal & Tactile Hover */}
      <section aria-labelledby="use-cases-heading" className="space-y-6">
        <ScrollReveal>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="use-cases-heading"
                className="font-serif text-[34px] sm:text-[42px] font-normal leading-[1.08] tracking-[-0.025em]"
              >
                Made for freelancers <span className="italic">sending real files.</span>
              </h2>
              <p className="mt-2 text-[16px] text-[var(--text-muted)] max-w-[56ch]">
                Built for direct client jobs sent over chat—where freelance platforms take too big
                a cut and traditional escrow costs too much.
              </p>
            </div>
            <span className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--text-muted)]">
              Up to 2.5 MB — Images, PDFs, ZIPs &amp; more
            </span>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {USE_CASES.map((item, idx) => {
            const colClass = idx === 0 || idx === 3 ? "lg:col-span-7" : "lg:col-span-5";
            return (
              <ScrollReveal key={item.audience} delayMs={idx * 65} className={colClass}>
                <article className="group airy-card-interactive h-full p-6 sm:p-7 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[12px] font-semibold transition-transform duration-200 group-hover:scale-[1.03]"
                        style={{ backgroundColor: item.chipBg, color: item.chipColor }}
                      >
                        <span className="inline-flex transition-transform duration-200 group-hover:-rotate-6">
                          <UseCaseIcon icon={item.icon} />
                        </span>
                        <span>{item.proofMode}</span>
                      </span>
                      <span className="text-[13px] text-[var(--text-muted)]">
                        {item.typicalTicket}
                      </span>
                    </div>
                    <h3 className="font-serif text-[25px] font-normal leading-[1.2]">
                      {item.audience}
                    </h3>
                    <p className="text-[15px] leading-[1.6] text-[var(--text-muted)]">
                      {item.deliverables}
                    </p>
                  </div>
                </article>
              </ScrollReveal>
            );
          })}
        </div>
      </section>

      {/* Refined Verified Results Strip with Live Heartbeat Pulse */}
      <ScrollReveal delayMs={60}>
        <section
          aria-label="Verified speed and safety highlights"
          className="overflow-hidden rounded-[22px] border border-[var(--obsidian-line)] bg-[#111317] text-[#F8F9FB] shadow-[var(--shadow-float)]"
          style={{ backgroundColor: "#111317", color: "#F8F9FB" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--obsidian-line)] px-6 py-3.5 font-mono text-[12px]">
            <span className="font-medium text-[var(--obsidian-text)]">
              Tested live on Nervos Fiber Testnet
            </span>
            <span className="inline-flex items-center gap-2 text-[var(--settled-bright)]">
              <span className="relative inline-flex h-2.5 w-2.5 items-center justify-center">
                <span
                  aria-hidden="true"
                  className="latch-pulse-ring absolute inset-0 rounded-full bg-[#34D399]"
                />
                <span aria-hidden="true" className="relative h-2 w-2 rounded-full bg-[#34D399]" />
              </span>
              <span>fnn v0.10.1 — real payment channel verified</span>
            </span>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--obsidian-line)]">
            {VERIFIED_METRICS.map((item) => (
              <div
                key={item.label}
                className="p-6 space-y-1.5 transition-colors duration-200 hover:bg-[#1B1E24]"
              >
                <dd className="font-serif text-[34px] font-normal leading-none text-white tabular-nums">
                  {item.value}
                </dd>
                <dt className="pt-1 text-[13px] font-semibold text-[var(--obsidian-text)]">
                  {item.label}
                </dt>
                <p className="text-[13px] text-[var(--obsidian-muted)] leading-relaxed">
                  {item.detail}
                </p>
              </div>
            ))}
          </dl>
        </section>
      </ScrollReveal>
    </div>
  );
}
