import { Check } from "lucide-react";
import { ScrollReveal } from "./ScrollReveal";

interface ComparisonRow {
  metric: string;
  marketplaces: string;
  custodial: string;
  latch: string;
}

const ROWS: ComparisonRow[] = [
  {
    metric: "Fees per job",
    marketplaces: "Upwork 0%–15%, Fiverr 20%",
    custodial: "3%–10% + high minimums",
    latch: "Near-zero network fee",
  },
  {
    metric: "Payout speed",
    marketplaces: "Wait 5–14 days",
    custodial: "Wait 1–5 business days",
    latch: "Instant (under 1 second)",
  },
  {
    metric: "Who holds the money",
    marketplaces: "Platform holds your cash",
    custodial: "Bank or escrow middleman",
    latch: "Nobody — held safely until release",
  },
  {
    metric: "Who can see your file",
    marketplaces: "Stored on their servers",
    custodial: "Uploaded to third-party cloud",
    latch: "Only you and your buyer",
  },
];

export function LandingComparisonLedger() {
  return (
    <section
      aria-labelledby="standoff-heading"
      className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center"
    >
      <ScrollReveal className="lg:col-span-5 space-y-4">
        <h2
          id="standoff-heading"
          className="font-serif text-[34px] sm:text-[42px] font-normal leading-[1.08] tracking-[-0.025em]"
        >
          No more chasing payments,{" "}
          <span className="italic">or losing 20% to platforms.</span>
        </h2>
        <p className="text-[16px] leading-[1.65] text-[var(--text-muted)] max-w-[44ch]">
          Working directly with clients over WhatsApp, Telegram, or X always leads to the same
          awkward standoff: send the final file first and risk getting ghosted, or ask for 100%
          upfront and stall the deal.
        </p>
        <p className="text-[16px] leading-[1.65] text-[var(--text)] max-w-[44ch]">
          Latch solves it in one calm link. Your client previews the work, pays into a safe hold,
          and gets an automatic refund if you never release the file.
        </p>
      </ScrollReveal>

      <ScrollReveal delayMs={90} className="lg:col-span-7">
        <div className="airy-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--surface-subtle)] text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                  <th className="px-5 py-3.5">What matters</th>
                  <th className="px-4 py-3.5">Freelance sites</th>
                  <th className="px-4 py-3.5 hidden sm:table-cell">Escrow &amp; cards</th>
                  <th className="px-5 py-3.5 bg-[var(--accent)] text-[var(--accent-ink)]">Latch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)] text-[14px]">
                {ROWS.map((row) => (
                  <tr
                    key={row.metric}
                    className="group transition-colors duration-200 hover:bg-[var(--bg)]/80"
                  >
                    <th scope="row" className="px-5 py-4 font-semibold text-[var(--text)]">
                      {row.metric}
                    </th>
                    <td className="px-4 py-4 text-[var(--text-muted)]">{row.marketplaces}</td>
                    <td className="px-4 py-4 text-[var(--text-muted)] hidden sm:table-cell">
                      {row.custodial}
                    </td>
                    <td className="px-5 py-4 bg-[var(--settled-surface)]/70 font-medium text-[var(--text)] transition-colors duration-200 group-hover:bg-[var(--settled-surface)]">
                      <span className="inline-flex items-start gap-2">
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--settled)] transition-transform duration-200 group-hover:scale-110"
                          aria-hidden="true"
                        />
                        <span>{row.latch}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </ScrollReveal>
    </section>
  );
}
