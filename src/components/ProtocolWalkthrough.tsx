"use client";

import { CheckCircle2, Coins, KeyRound, Laptop, Pause, Play, ShieldCheck, Unlock, UserCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ScrollReveal } from "./ScrollReveal";

interface ProtocolStep {
  step: number;
  shortTitle: string;
  headline: string;
  explanation: string;
  whatStaysSafe: string;
  ifSomeoneBacksOut: string;
  underTheHood: string;
  chipColor: string;
  chipBg: string;
  swapCaption: string;
}

const STEPS: ProtocolStep[] = [
  {
    step: 1,
    shortTitle: "Seal your file",
    headline: "Drop your finished file and seal it right in your browser",
    explanation:
      "Pick any file up to 2.5 MB—like a logo pack, game sprites, PDF, or ZIP folder. Your browser seals it privately on your device, creates a watermarked preview for images (or a file list for ZIPs), and gives you one private link to share.",
    whatStaysSafe:
      "Your original file and secret unlock key stay on your device. Even Latch’s own server cannot open your file.",
    ifSomeoneBacksOut:
      "If the client never pays, your file stays sealed forever and you can cancel the link anytime.",
    underTheHood:
      "Browser AES-256-GCM encryption + Nervos Fiber new_invoice (SHA-256 Hold Invoice)",
    chipColor: "var(--chip-warm)",
    chipBg: "var(--chip-warm-bg)",
    swapCaption: "File is sealed locally; the secret key stays safely on the creator’s device.",
  },
  {
    step: 2,
    shortTitle: "Client previews & pays",
    headline: "Your client checks the preview and pays into the hold",
    explanation:
      "Share the private link on WhatsApp, Telegram, or X. Your buyer inspects the watermarked work, can download the sealed file first so they know it can't be swapped later, and pays the agreed amount into the Fiber hold.",
    whatStaysSafe:
      "The buyer’s money is held safely by the network itself—not in a company bank account or in your wallet yet.",
    ifSomeoneBacksOut:
      "If you disappear or never release the file, the payment hold expires automatically and refunds the buyer 100%.",
    underTheHood: "Nervos Fiber send_payment holds CKB in an on-channel HTLC (status: Received)",
    chipColor: "var(--held)",
    chipBg: "var(--held-surface)",
    swapCaption: "120 CKB glides into the Fiber Hold — safely reserved until release or auto-refund.",
  },
  {
    step: 3,
    shortTitle: "Release & get paid",
    headline: "Click one button to release the file and collect your money",
    explanation:
      "Once Latch confirms the buyer's payment is held, click Release File & Get Paid. In one instant step, the money moves into your balance and the secret unlock key travels straight to your buyer.",
    whatStaysSafe:
      "You never hand over the key before payment is held—and you can't claim the money without revealing the real key.",
    ifSomeoneBacksOut:
      "Changed your mind while payment is held? Click Cancel & Refund Buyer to return their money immediately.",
    underTheHood:
      "Nervos Fiber settle_invoice(preimage) clears payment off-chain in under 1 second",
    chipColor: "var(--settled)",
    chipBg: "var(--settled-surface)",
    swapCaption: "Simultaneous swap: 120 CKB clears to creator at the exact millisecond the key reaches the buyer.",
  },
  {
    step: 4,
    shortTitle: "Auto-unlock original",
    headline: "The clean, unwatermarked file unlocks automatically for your buyer",
    explanation:
      "The second you release the file, your client's browser checks that the unlocked file matches what they inspected, removes the watermark automatically, and gives them a one-click download of the crisp original.",
    whatStaysSafe:
      "Unlocking happens completely inside the buyer’s own browser—no unencrypted file ever touches a server.",
    ifSomeoneBacksOut:
      "Done! The payout is final with zero chargebacks, and the buyer has their verified original file.",
    underTheHood:
      "Fiber get_payment delivers the preimage -> 5 automatic WebCrypto SHA-256 & AES-GCM checks pass",
    chipColor: "var(--settled)",
    chipBg: "var(--settled-surface)",
    swapCaption: "5/5 verification checks pass in the buyer’s browser and the crisp original unlocks.",
  },
];

export function ProtocolWalkthrough() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          setInView(e.isIntersecting);
        }
      },
      { threshold: 0.2 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!autoPlay || !inView) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % STEPS.length);
    }, 4200);
    return () => clearInterval(timer);
  }, [autoPlay, inView]);

  const active = STEPS[activeIdx] ?? STEPS[0];
  const progressScale = (activeIdx + 1) / STEPS.length;

  // Pure compositor percentage positions (0% = Creator, 100% = Fiber Lock, 200% = Buyer)
  const moneyPosPct = activeIdx === 0 ? 200 : activeIdx === 1 ? 100 : 0;
  const keyPosPct = activeIdx < 2 ? 0 : 200;

  return (
    <ScrollReveal>
      <section
        ref={sectionRef}
        aria-labelledby="how-it-works-heading"
        className="airy-card p-6 sm:p-10 lg:p-12 space-y-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <h2
              id="how-it-works-heading"
              className="font-serif text-[34px] sm:text-[42px] font-normal leading-[1.08] tracking-[-0.025em]"
            >
              How it works in <span className="italic">four calm steps.</span>
            </h2>
            <p className="text-[16px] text-[var(--text-muted)] max-w-[54ch]">
              No accounts to create and no middleman holding your money. Watch or tap through each
              step to see how both sides stay protected.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoPlay((prev) => !prev)}
              aria-pressed={autoPlay}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1 font-mono text-[12px] font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              {autoPlay ? (
                <>
                  <Pause className="h-3 w-3" aria-hidden="true" />
                  <span>Auto</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3" aria-hidden="true" />
                  <span>Play</span>
                </>
              )}
            </button>
            <span className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-3.5 py-1.5 font-mono text-[12px] font-medium tabular-nums text-[var(--text-muted)]">
              Step {active.step} of {STEPS.length}
            </span>
          </div>
        </div>

        {/* Soft Capsule Step Switcher + Smooth GPU scaleX Bar */}
        <div className="space-y-3">
          <div
            role="tablist"
            aria-label="How Latch works step by step"
            className="grid grid-cols-2 lg:grid-cols-4 gap-2 rounded-[16px] border border-[var(--line)] bg-[var(--surface-subtle)] p-1.5"
          >
            {STEPS.map((item, idx) => {
              const selected = idx === activeIdx;
              return (
                <button
                  key={item.step}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setAutoPlay(false);
                    setActiveIdx(idx);
                  }}
                  className={`flex min-h-[54px] flex-col items-start justify-center rounded-[12px] px-4 py-2 text-left ${
                    selected
                      ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  <span className="font-mono text-[11px] uppercase tracking-[0.04em] opacity-75">
                    Step {item.step}
                  </span>
                  <span className="text-[14px] font-semibold">{item.shortTitle}</span>
                </button>
              );
            })}
          </div>

          <div
            aria-hidden="true"
            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]"
          >
            <div
              className="h-full w-full origin-left rounded-full"
              style={{
                backgroundColor: active.chipColor,
                transform: `scaleX(${progressScale})`,
                transition: "transform 340ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            />
          </div>
        </div>

        {/* Live Animated Atomic Swap Visual Track (100% GPU translate3d) */}
        <div
          aria-label="Interactive atomic swap diagram"
          className="rounded-[18px] border border-[var(--line)] bg-[var(--bg)] p-4 sm:p-6 space-y-5 overflow-hidden"
        >
          {/* 3 Nodes Row */}
          <div className="grid grid-cols-3 gap-2 sm:gap-4 text-center">
            {/* Creator Node */}
            <div
              className={`rounded-[14px] border bg-[var(--surface)] p-3 sm:p-4 transition-all duration-300 ${
                activeIdx === 0
                  ? "border-[#EA580C]/50 shadow-sm"
                  : activeIdx >= 2
                    ? "border-[#059669]/50 shadow-sm"
                    : "border-[var(--line)]"
              }`}
            >
              <span
                aria-hidden="true"
                className="mx-auto inline-flex h-9 w-9 items-center justify-center rounded-full"
                style={{
                  backgroundColor: activeIdx >= 2 ? "var(--settled-surface)" : "var(--chip-warm-bg)",
                  color: activeIdx >= 2 ? "var(--settled)" : "var(--chip-warm)",
                }}
              >
                <Laptop className="h-4 w-4" />
              </span>
              <p className="mt-2 text-[12px] sm:text-[13px] font-semibold text-[var(--text)]">
                Creator Device
              </p>
              <p className="mt-0.5 font-mono text-[10px] sm:text-[11px] text-[var(--text-muted)]">
                {activeIdx === 0
                  ? "File sealed locally"
                  : activeIdx === 1
                    ? "Holds secret key"
                    : "Paid 120 CKB ✓"}
              </p>
            </div>

            {/* Center Nervos Fiber Lock Node */}
            <div
              className={`rounded-[14px] border bg-[var(--surface)] p-3 sm:p-4 transition-all duration-300 ${
                activeIdx === 1
                  ? "border-[#2563EB]/60 shadow-sm"
                  : activeIdx >= 2
                    ? "border-[#059669]/40"
                    : "border-[var(--line)]"
              }`}
            >
              <span
                aria-hidden="true"
                className="mx-auto inline-flex h-9 w-9 items-center justify-center rounded-full transition-transform duration-300"
                style={{
                  backgroundColor:
                    activeIdx === 1
                      ? "var(--held-surface)"
                      : activeIdx >= 2
                        ? "var(--settled-surface)"
                        : "var(--surface-subtle)",
                  color:
                    activeIdx === 1
                      ? "var(--held)"
                      : activeIdx >= 2
                        ? "var(--settled)"
                        : "var(--text-muted)",
                  transform: activeIdx === 1 || activeIdx === 2 ? "scale(1.08)" : "scale(1)",
                }}
              >
                {activeIdx >= 2 ? (
                  <Unlock className="h-4 w-4" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
              </span>
              <p className="mt-2 text-[12px] sm:text-[13px] font-semibold text-[var(--text)]">
                Fiber Hold
              </p>
              <p className="mt-0.5 font-mono text-[10px] sm:text-[11px] text-[var(--text-muted)]">
                {activeIdx === 0
                  ? "Waiting for payment"
                  : activeIdx === 1
                    ? "120 CKB held safely"
                    : "Swapped in 161 ms"}
              </p>
            </div>

            {/* Buyer Node */}
            <div
              className={`rounded-[14px] border bg-[var(--surface)] p-3 sm:p-4 transition-all duration-300 ${
                activeIdx === 3
                  ? "border-[#059669]/60 shadow-sm"
                  : activeIdx === 1
                    ? "border-[#2563EB]/40"
                    : "border-[var(--line)]"
              }`}
            >
              <span
                aria-hidden="true"
                className="mx-auto inline-flex h-9 w-9 items-center justify-center rounded-full"
                style={{
                  backgroundColor:
                    activeIdx === 3
                      ? "var(--settled-surface)"
                      : activeIdx === 1
                        ? "var(--held-surface)"
                        : "var(--surface-subtle)",
                  color:
                    activeIdx === 3
                      ? "var(--settled)"
                      : activeIdx === 1
                        ? "var(--held)"
                        : "var(--text-muted)",
                }}
              >
                {activeIdx === 3 ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <UserCheck className="h-4 w-4" />
                )}
              </span>
              <p className="mt-2 text-[12px] sm:text-[13px] font-semibold text-[var(--text)]">
                Buyer Browser
              </p>
              <p className="mt-0.5 font-mono text-[10px] sm:text-[11px] text-[var(--text-muted)]">
                {activeIdx === 0
                  ? "Gets private link"
                  : activeIdx === 1
                    ? "Inspects preview"
                    : activeIdx === 2
                      ? "Receives key"
                      : "Clean file ready ✓"}
              </p>
            </div>
          </div>

          {/* Dual Compositor Motion Rails: Money moves Left while Unlock Key moves Right */}
          <div className="space-y-2.5 pt-1">
            {/* Rail 1: 120 CKB Payment Token */}
            <div className="relative h-9 flex items-center">
              <div
                aria-hidden="true"
                className="absolute left-[16.66%] right-[16.66%] h-px border-t border-dashed border-[var(--line-strong)]"
              />
              <div
                className="relative z-10 w-1/3 flex justify-center"
                style={{
                  transform: `translate3d(${moneyPosPct}%, 0, 0)`,
                  transition: "transform 580ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              >
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 sm:px-3 py-1 font-mono text-[11px] font-semibold shadow-xs whitespace-nowrap"
                  style={{
                    backgroundColor:
                      activeIdx >= 2
                        ? "var(--settled-surface)"
                        : activeIdx === 1
                          ? "var(--held-surface)"
                          : "var(--surface)",
                    borderColor:
                      activeIdx >= 2
                        ? "var(--settled)"
                        : activeIdx === 1
                          ? "var(--held)"
                          : "var(--line-strong)",
                    color:
                      activeIdx >= 2
                        ? "var(--settled)"
                        : activeIdx === 1
                          ? "var(--held)"
                          : "var(--text)",
                  }}
                >
                  <Coins className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{activeIdx >= 2 ? "120 CKB Paid" : "120 CKB"}</span>
                </span>
              </div>
            </div>

            {/* Rail 2: Secret Unlock Key Token */}
            <div className="relative h-9 flex items-center">
              <div
                aria-hidden="true"
                className="absolute left-[16.66%] right-[16.66%] h-px border-t border-dashed border-[var(--line-strong)]"
              />
              <div
                className="relative z-10 w-1/3 flex justify-center"
                style={{
                  transform: `translate3d(${keyPosPct}%, 0, 0)`,
                  transition: "transform 580ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              >
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 sm:px-3 py-1 font-mono text-[11px] font-semibold shadow-xs whitespace-nowrap"
                  style={{
                    backgroundColor: activeIdx >= 2 ? "var(--settled-surface)" : "var(--chip-warm-bg)",
                    borderColor: activeIdx >= 2 ? "var(--settled)" : "var(--chip-warm)",
                    color: activeIdx >= 2 ? "var(--settled)" : "var(--chip-warm)",
                  }}
                >
                  <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{activeIdx >= 3 ? "File Unlocked" : "Unlock Key"}</span>
                </span>
              </div>
            </div>
          </div>

          <p
            key={`caption-${active.step}`}
            className="latch-fade-swap text-center text-[13px] font-medium text-[var(--text-muted)]"
          >
            {active.swapCaption}
          </p>
        </div>

        {/* Active Step Content */}
        <div
          key={active.step}
          role="tabpanel"
          className="latch-fade-swap grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
        >
          <div className="lg:col-span-6 rounded-[16px] border border-[var(--line)] bg-[var(--bg)] p-6 sm:p-8 space-y-4">
            <span
              className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[12px] font-semibold"
              style={{ backgroundColor: active.chipBg, color: active.chipColor }}
            >
              <span>
                Step {active.step} — {active.shortTitle}
              </span>
            </span>
            <h3 className="font-serif text-[26px] sm:text-[30px] font-normal leading-[1.15]">
              {active.headline}
            </h3>
            <p className="text-[16px] leading-[1.65] text-[var(--text-muted)]">
              {active.explanation}
            </p>
          </div>

          <dl className="lg:col-span-6 flex flex-col justify-between divide-y divide-[var(--line)] rounded-[16px] border border-[var(--line)] bg-[var(--surface)]">
            <div className="p-5 sm:px-6">
              <dt className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                What stays safe
              </dt>
              <dd className="mt-1.5 text-[14px] leading-relaxed text-[var(--text)]">
                {active.whatStaysSafe}
              </dd>
            </div>
            <div className="p-5 sm:px-6">
              <dt className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                If someone backs out
              </dt>
              <dd className="mt-1.5 text-[14px] leading-relaxed text-[var(--text)]">
                {active.ifSomeoneBacksOut}
              </dd>
            </div>
            <div className="p-5 sm:px-6 bg-[var(--bg)]/60 rounded-b-[16px]">
              <dt className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                Under the hood (Nervos Fiber v0.10.1)
              </dt>
              <dd className="mt-1.5 font-mono text-[12px] text-[var(--text)] break-words">
                {active.underTheHood}
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </ScrollReveal>
  );
}
