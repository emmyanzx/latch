import { ArrowRight, Play } from "lucide-react";
import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { LandingComparisonLedger } from "@/components/LandingComparisonLedger";
import { LandingFaq } from "@/components/LandingFaq";
import { LandingSmoothScroll } from "@/components/LandingSmoothScroll";
import { LandingUseCases } from "@/components/LandingUseCases";
import { ProtocolWalkthrough } from "@/components/ProtocolWalkthrough";
import { ScrollReveal } from "@/components/ScrollReveal";
import { SpatialHeroStage } from "@/components/SpatialHeroStage";
import { getRuntime } from "@/lib/runtime";

export const dynamic = "force-dynamic";

function CircularEditorialStamp() {
  return (
    <div
      aria-hidden="true"
      className="hidden lg:flex h-24 w-24 items-center justify-center text-[var(--text)] opacity-85"
    >
      <svg viewBox="0 0 120 120" className="h-24 w-24 overflow-visible">
        <defs>
          <path
            id="latch-stamp-circle"
            d="M 60, 60 m -42, 0 a 42,42 0 1,1 84,0 a 42,42 0 1,1 -84,0"
          />
        </defs>
        <g className="latch-orbit-spin">
          <text
            fill="currentColor"
            fontSize="8.8"
            fontFamily="var(--font-mono), monospace"
            letterSpacing="2.4"
          >
            <textPath href="#latch-stamp-circle">
              ZERO MIDDLEMEN  •  INSTANT PAYOUT  •  PRIVATE SEAL  •
            </textPath>
          </text>
        </g>
        {/* Fixed center 4-point editorial star in Latch Cobalt */}
        <path
          d="M60 46 L63.5 56.5 L74 60 L63.5 63.5 L60 74 L56.5 63.5 L46 60 L56.5 56.5 Z"
          fill="var(--held)"
        />
      </svg>
    </div>
  );
}

export default async function LandingPage() {
  const { fiber } = getRuntime();

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <LandingSmoothScroll />
      <AppHeader initialMode={fiber.capabilities.mode} />

      {/* BAND 1: SERENE CENTERED EDITORIAL HERO + 3D SPATIAL STAGE */}
      <section className="relative overflow-x-clip px-4 sm:px-8 pt-8 sm:pt-11 pb-10">
        <div className="relative mx-auto max-w-[1220px] text-center">
          {/* Upper-right rotating circular editorial stamp tucked near headline */}
          <div
            className="pointer-events-none absolute right-20 xl:right-40 top-2 latch-hero-rise"
            style={{ animationDelay: "280ms" }}
          >
            <CircularEditorialStamp />
          </div>

          <h1 className="mx-auto max-w-[14ch] font-serif text-[46px] sm:text-[62px] lg:text-[74px] font-normal leading-[1.02] tracking-[-0.03em] text-[var(--text)]">
            <span className="block latch-hero-rise" style={{ animationDelay: "20ms" }}>
              Send finished files,
            </span>
            <span
              className="block italic font-normal latch-hero-rise"
              style={{ animationDelay: "110ms" }}
            >
              get paid when they unlock.
            </span>
          </h1>

          <p
            className="mx-auto mt-5 max-w-[48ch] text-[16px] sm:text-[18px] leading-[1.6] text-[var(--text-muted)] latch-hero-rise"
            style={{ animationDelay: "190ms" }}
          >
            Seal finished client work right in your browser, share one private link, and collect
            instant payment—with zero middlemen holding your money or seeing your file.
          </p>

          <div
            className="mt-7 flex flex-wrap items-center justify-center gap-3 latch-hero-rise"
            style={{ animationDelay: "260ms" }}
          >
            <Link
              href="/dispatch"
              className="group airy-pill-primary inline-flex min-h-[48px] items-center gap-2 px-6 py-2.5 text-[15px] font-medium no-underline"
            >
              <span>Create a Delivery</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>

            <Link
              href="/dispatch#sample-bench"
              className="group airy-pill-secondary inline-flex min-h-[48px] items-center gap-2.5 px-5 py-2.5 text-[15px] font-medium no-underline"
            >
              <span
                aria-hidden="true"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] transition-transform duration-200 group-hover:scale-110"
              >
                <Play className="h-3 w-3 fill-current ml-0.5" />
              </span>
              <span>Try a live sample</span>
            </Link>
          </div>

          {/* Spatial 3D Deliverable Fan + Live Tether Signal Pulses + Curtain Unlock */}
          <SpatialHeroStage />
        </div>
      </section>

      <main className="flex-1">
        {/* BAND 2: WHY LATCH EXISTS & CALM COMPARISON */}
        <div className="mx-auto w-full max-w-[1220px] px-4 sm:px-8 py-14 lg:py-20">
          <LandingComparisonLedger />
        </div>

        {/* BAND 3: HOW IT WORKS IN 4 SIMPLE STEPS + ATOMIC SWAP ANIMATION */}
        <div className="mx-auto w-full max-w-[1220px] px-4 sm:px-8 py-4 lg:py-8">
          <ProtocolWalkthrough />
        </div>

        {/* BAND 4: WHO IT IS FOR & VERIFIED RESULTS */}
        <div className="mx-auto w-full max-w-[1220px] px-4 sm:px-8 py-14 lg:py-20">
          <LandingUseCases />
        </div>

        {/* BAND 5: COMMON QUESTIONS + CALM FINAL CTA */}
        <div className="mx-auto w-full max-w-[1220px] px-4 sm:px-8 pt-6 pb-20 space-y-16">
          <LandingFaq />

          <ScrollReveal>
            <section
              aria-labelledby="launch-cta-heading"
              className="relative overflow-hidden rounded-[24px] border border-[var(--obsidian-line)] bg-[#111317] px-7 py-12 sm:px-14 sm:py-16 text-center text-[#F8F9FB] shadow-[var(--shadow-float)]"
              style={{ backgroundColor: "#111317", color: "#F8F9FB" }}
            >
              {/* Pure geometric slowly-orbiting editorial rings (zero gradients) */}
              <svg
                aria-hidden="true"
                viewBox="0 0 260 260"
                fill="none"
                className="pointer-events-none hidden sm:block absolute -left-24 -top-24 h-64 w-64 text-white/10"
              >
                <g className="latch-orbit-spin-slow">
                  <circle
                    cx="130"
                    cy="130"
                    r="110"
                    stroke="currentColor"
                    strokeWidth="1"
                    strokeDasharray="6 10"
                  />
                  <circle cx="130" cy="20" r="3" fill="#34D399" />
                </g>
                <circle cx="130" cy="130" r="74" stroke="currentColor" strokeWidth="1" />
              </svg>

              <svg
                aria-hidden="true"
                viewBox="0 0 260 260"
                fill="none"
                className="pointer-events-none hidden sm:block absolute -right-24 -bottom-24 h-64 w-64 text-white/10"
              >
                <g className="latch-orbit-spin-reverse">
                  <circle
                    cx="130"
                    cy="130"
                    r="110"
                    stroke="currentColor"
                    strokeWidth="1"
                    strokeDasharray="4 12"
                  />
                  <circle cx="130" cy="20" r="3" fill="#60A5FA" />
                </g>
                <circle cx="130" cy="130" r="74" stroke="currentColor" strokeWidth="1" />
              </svg>

              <div className="relative z-10">
                <h2
                  id="launch-cta-heading"
                  className="mx-auto max-w-[18ch] font-serif text-[36px] sm:text-[48px] font-normal leading-[1.06] tracking-[-0.025em] text-[#F8F9FB]"
                >
                  Send your next client file,
                  <span className="block italic">without chasing payment.</span>
                </h2>
                <p className="mx-auto mt-4 max-w-[48ch] text-[16px] text-[var(--obsidian-muted)]">
                  Try a 60-second sample delivery right away, or seal and share your own finished
                  file in seconds.
                </p>
                <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                  <Link
                    href="/dispatch"
                    className="group inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#F8F9FB] px-7 py-3 text-[15px] font-medium text-[#111317] no-underline hover:bg-[#E3E7EE]"
                  >
                    <span>Create a Delivery</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </Link>
                  <Link
                    href="/nodes"
                    className="inline-flex min-h-[48px] items-center rounded-full border border-[var(--obsidian-line)] bg-[var(--obsidian-surface)] px-5 py-3 text-[14px] font-medium text-[var(--obsidian-text)] no-underline hover:border-[var(--obsidian-muted)]"
                  >
                    Inspect Fiber Nodes
                  </Link>
                </div>
              </div>
            </section>
          </ScrollReveal>
        </div>
      </main>

      <footer className="border-t border-[var(--line)] bg-[var(--surface)]">
        <div className="mx-auto flex w-full max-w-[1220px] flex-wrap items-center justify-between gap-4 px-4 sm:px-8 py-8 text-[14px] text-[var(--text-muted)]">
          <p>
            Latch — Private file handoff with instant payment, powered by Nervos Fiber{" "}
            <code className="font-mono text-xs text-[var(--text)]">v0.10.1</code>.
          </p>
          <div className="flex flex-wrap items-center gap-6 font-medium">
            <Link href="/dispatch" className="text-[var(--text)] no-underline hover:underline">
              New Delivery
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
