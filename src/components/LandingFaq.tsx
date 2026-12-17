"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { ScrollReveal } from "./ScrollReveal";

interface FaqItem {
  q: string;
  a: string;
}

const FAQS: FaqItem[] = [
  {
    q: "What if I pay and the creator disappears?",
    a: "Your money never goes to Latch or the creator while it is held. If the creator never releases the file before the timer runs out, the network automatically sends 100% of your money back to you. The creator can also click Cancel & Refund anytime to return it immediately.",
  },
  {
    q: "Can a creator swap the file after I pay?",
    a: "No. Before paying anything, you can save the sealed file (.latch.enc) straight to your computer. When the creator releases the unlock key, your browser automatically verifies that the unlocked file matches the exact file you agreed to buy.",
  },
  {
    q: "Can Latch see my file or hold my money?",
    a: "Never. Your file is sealed right inside your own browser, and your secret unlock key stays on your device (you can save a backup .latchkey file too). Payments move directly between buyer and creator over Nervos Fiber payment channels.",
  },
  {
    q: "Do I need special software to try the demo right now?",
    a: "Not at all. Open New Delivery to try our built-in sample deliveries in seconds using our clearly labeled Demo Sandbox—all file sealing and unlocking still runs live in your browser. Developers can also connect two real Nervos Fiber v0.10.1 Testnet nodes locally in two commands.",
  },
];

export function LandingFaq() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <ScrollReveal>
      <section
        aria-labelledby="faq-heading"
        className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start"
      >
        <div className="lg:col-span-4 space-y-2.5">
          <h2
            id="faq-heading"
            className="font-serif text-[34px] sm:text-[40px] font-normal leading-[1.08] tracking-[-0.025em]"
          >
            Common <span className="italic">questions.</span>
          </h2>
          <p className="text-[15px] leading-relaxed text-[var(--text-muted)]">
            Simple answers on how your money, files, and refunds stay protected.
          </p>
        </div>

        <div className="lg:col-span-8 airy-card overflow-hidden divide-y divide-[var(--line)]">
          {FAQS.map((item, idx) => {
            const expanded = openIdx === idx;
            return (
              <div
                key={item.q}
                className={`transition-colors duration-200 ${expanded ? "bg-[var(--bg)]/45" : ""}`}
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenIdx(expanded ? null : idx)}
                  className="flex min-h-[60px] w-full items-center justify-between gap-4 px-6 py-4 text-left hover:bg-[var(--bg)]/60"
                >
                  <span className="font-serif text-[20px] font-normal leading-[1.25] text-[var(--text)]">
                    {item.q}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-5 w-5 shrink-0 text-[var(--text-muted)] transition-transform duration-250 ${
                      expanded ? "rotate-180 text-[var(--text)]" : "rotate-0"
                    }`}
                  />
                </button>
                <div className="latch-accordion-grid" data-open={expanded ? "true" : "false"}>
                  <div className="latch-accordion-inner">
                    <div className="px-6 pb-5 pt-1">
                      <p className="text-[15px] leading-[1.65] text-[var(--text-muted)] max-w-[66ch]">
                        {item.a}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </ScrollReveal>
  );
}
