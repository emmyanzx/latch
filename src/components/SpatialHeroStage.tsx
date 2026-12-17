"use client";

import { CheckCircle2, FileCode2, Lock, ShieldCheck, Unlock, Zap } from "lucide-react";
import { type PointerEvent, useEffect, useRef, useState } from "react";

type StageId = "lock" | "hold" | "unlock";

interface StageInfo {
  id: StageId;
  label: string;
  chipText: string;
  chipBg: string;
  chipColor: string;
  centerCaption: string;
}

const STAGES: StageInfo[] = [
  {
    id: "lock",
    label: "1. File Sealed",
    chipText: "Watermarked Preview",
    chipBg: "var(--chip-warm-bg)",
    chipColor: "var(--chip-warm)",
    centerCaption: "Sealed on your device — key never uploaded",
  },
  {
    id: "hold",
    label: "2. 120 CKB Held",
    chipText: "Payment Safely Held",
    chipBg: "var(--held-surface)",
    chipColor: "var(--held)",
    centerCaption: "Buyer's payment held safely on Nervos Fiber",
  },
  {
    id: "unlock",
    label: "3. Paid & Unlocked",
    chipText: "Clean Original Ready",
    chipBg: "var(--settled-surface)",
    chipColor: "var(--settled)",
    centerCaption: "Instant payout + clean file unlocked in 161 ms",
  },
];

export function SpatialHeroStage() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fanRef = useRef<HTMLDivElement | null>(null);
  const fanRectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef<number | null>(null);

  const [stageIdx, setStageIdx] = useState<number>(1);
  const [manual, setManual] = useState(false);
  const [inView, setInView] = useState(true);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; hovering: boolean }>({
    rx: 0,
    ry: 0,
    hovering: false,
  });

  useEffect(() => {
    const el = stageRef.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          setInView(e.isIntersecting);
        }
      },
      { threshold: 0.12 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (manual || !inView) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = setInterval(() => {
      setStageIdx((prev) => (prev + 1) % STAGES.length);
    }, 3400);
    return () => clearInterval(timer);
  }, [manual, inView]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  function handlePointerEnter(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    fanRectRef.current = fanRef.current?.getBoundingClientRect() ?? null;
    setTilt((prev) => ({ ...prev, hovering: true }));
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || !fanRectRef.current) return;
    const rect = fanRectRef.current;
    const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;
    const targetRx = Math.max(-4, Math.min(4, -ny * 3.5));
    const targetRy = Math.max(-5, Math.min(5, nx * 4.5));

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      setTilt({ rx: targetRx, ry: targetRy, hovering: true });
    });
  }

  function handlePointerLeave() {
    fanRectRef.current = null;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    setTilt({ rx: 0, ry: 0, hovering: false });
  }

  const active = STAGES[stageIdx] ?? STAGES[1];
  const isUnlocked = active.id === "unlock";
  const isLockedStage = active.id === "lock";
  const isHeldStage = active.id === "hold";

  const leftPulseColor = isLockedStage
    ? "var(--chip-warm)"
    : isHeldStage
      ? "var(--held)"
      : "var(--settled)";
  const rightPulseColor = isUnlocked
    ? "var(--settled)"
    : isHeldStage
      ? "var(--held)"
      : "var(--line-strong)";

  return (
    <div
      ref={stageRef}
      className={`relative mx-auto mt-7 sm:mt-8 max-w-[1140px] latch-hero-rise ${
        inView ? "" : "motion-paused"
      }`}
      style={{ animationDelay: "320ms" }}
    >
      {/* Delicate SVG Curved Tether Lines + Live Directional Signal Pulses (desktop only) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1140 360"
        fill="none"
        className="pointer-events-none absolute inset-0 hidden lg:block h-full w-full"
      >
        {/* Base hairlines */}
        <path
          d="M 145 148 Q 165 250 325 245"
          stroke="var(--line-strong)"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M 995 148 Q 975 250 815 245"
          stroke="var(--line-strong)"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Animated signal pulse on left tether (Creator Device -> Vault) */}
        <path
          d="M 145 148 Q 165 250 325 245"
          stroke={leftPulseColor}
          strokeWidth="2.4"
          strokeLinecap="round"
          className="latch-tether-in"
          style={{ opacity: isLockedStage || isHeldStage ? 0.95 : 0.35 }}
        />

        {/* Animated signal pulse on right tether (Vault -> Instant Payout) */}
        <path
          d="M 815 245 Q 975 250 995 148"
          stroke={rightPulseColor}
          strokeWidth="2.4"
          strokeLinecap="round"
          className={isUnlocked ? "latch-tether-in" : "latch-tether-out"}
          style={{ opacity: isUnlocked || isHeldStage ? 0.95 : 0.3 }}
        />
      </svg>

      {/* Left Gently Floating Callout Card (highlights during Stage 1: Lock) */}
      <div
        className={`airy-float latch-float-left hidden lg:block absolute left-2 top-6 z-20 w-[230px] p-5 text-left transition-shadow duration-300 ${
          isLockedStage ? "ring-2 ring-[#EA580C]/25" : ""
        }`}
      >
        <div className="flex items-center justify-between">
          <span
            aria-hidden="true"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] transition-transform duration-300"
            style={{
              backgroundColor: "var(--chip-warm-bg)",
              color: "var(--chip-warm)",
              transform: isLockedStage ? "scale(1.08)" : "scale(1)",
            }}
          >
            <Lock className="h-4 w-4" />
          </span>
          {isLockedStage && (
            <span
              className="latch-swap-pop rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold"
              style={{ backgroundColor: "var(--chip-warm-bg)", color: "var(--chip-warm)" }}
            >
              AES-256
            </span>
          )}
        </div>
        <p className="mt-3 text-[15px] font-semibold leading-snug text-[var(--text)]">
          Sealed on your device.
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-muted)]">
          Your original file and unlock key never touch a server.
        </p>
      </div>

      {/* Right Gently Floating Callout Card (highlights during Stage 3: Paid & Unlocked) */}
      <div
        className={`airy-float latch-float-right hidden lg:block absolute right-2 top-6 z-20 w-[230px] p-5 text-left transition-shadow duration-300 ${
          isUnlocked ? "ring-2 ring-[#059669]/30" : ""
        }`}
      >
        <div className="flex items-center justify-between">
          <span
            aria-hidden="true"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] transition-transform duration-300"
            style={{
              backgroundColor: "var(--settled-surface)",
              color: "var(--settled)",
              transform: isUnlocked ? "scale(1.1)" : "scale(1)",
            }}
          >
            <Zap className="h-4 w-4" />
          </span>
          {isUnlocked && (
            <span
              className="latch-swap-pop rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold"
              style={{ backgroundColor: "var(--settled-surface)", color: "var(--settled)" }}
            >
              161 ms
            </span>
          )}
        </div>
        <p className="mt-3 text-[15px] font-semibold leading-snug text-[var(--text)]">
          Paid in under a second.
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-muted)]">
          Auto-refund if a creator never releases the file.
        </p>
      </div>

      {/* Center 3D Spatial Perspective Fan with Subtle Pointer Tilt */}
      <div
        ref={fanRef}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="relative mx-auto max-w-[680px] pt-2 pb-4"
      >
        <div
          className="relative flex items-center justify-center gap-3 sm:gap-5 px-2"
          style={{
            perspective: "1100px",
          }}
        >
          {/* Left Angled Orbit Card: Pixel Tileset Preview */}
          <div
            className="hidden sm:block w-[170px] shrink-0 overflow-hidden rounded-[16px] border border-[var(--line)] bg-[var(--surface)] shadow-md opacity-95 transition-transform duration-300 ease-out"
            style={{
              transform: `rotateY(${18 + tilt.ry * 0.6}deg) translate3d(${
                tilt.hovering ? "-5px" : "0px"
              }, ${tilt.hovering ? "10px" : "14px"}, 0) scale(0.92)`,
            }}
          >
            <div className="aspect-[4/3] overflow-hidden bg-[var(--obsidian)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/api/deliveries/demo-pixel-tileset/preview"
                alt="Watermarked RPG tileset sample"
                width={240}
                height={180}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="p-3 text-left">
              <div className="flex items-center justify-between text-[11px] font-medium">
                <span className="rounded-md bg-[var(--held-surface)] px-1.5 py-0.5 text-[var(--held)]">
                  65 CKB
                </span>
                <span className="text-[var(--text-muted)]">PNG</span>
              </div>
              <p className="mt-1.5 truncate text-[12px] font-semibold text-[var(--text)]">
                Moss Hollow Tileset
              </p>
            </div>
          </div>

          {/* Center Focal Hero Deliverable Card: Kora Brand Sheet + Live Curtain Unlock Sweep */}
          <div
            className="relative z-10 w-full max-w-[350px] overflow-hidden rounded-[20px] border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-float)] transition-transform duration-300 ease-out"
            style={{
              transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translate3d(0, ${
                tilt.hovering ? "-3px" : "0px"
              }, 0)`,
            }}
          >
            <div className="relative aspect-[16/10] overflow-hidden bg-[var(--obsidian)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/api/deliveries/demo-brand-kit/preview"
                alt="Watermarked Kora Brand Identity Sheet preview"
                width={640}
                height={400}
                className="h-full w-full object-cover object-top"
              />

              {/* Compositor-only Lock Curtain Overlay that sweeps smoothly away on Stage 3 (Paid & Unlocked) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 origin-right bg-[#111317]/42 transition-transform duration-500 ease-out"
                style={{
                  transform: isUnlocked ? "scaleX(0)" : "scaleX(1)",
                }}
              >
                {/* Thin razor edge along the curtain sweep line */}
                <span
                  className="absolute inset-y-0 left-0 w-[2px]"
                  style={{
                    backgroundColor: isLockedStage ? "#EA580C" : "#60A5FA",
                  }}
                />
              </div>

              {/* Top-right live state corner badge inside the preview viewport */}
              <div
                key={`badge-${active.id}`}
                className="latch-swap-pop pointer-events-none absolute top-2.5 right-2.5 flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold shadow-sm"
                style={{
                  backgroundColor: isUnlocked ? "#059669" : "#111317",
                  color: "#FFFFFF",
                }}
              >
                {isUnlocked ? (
                  <>
                    <Unlock className="h-3 w-3" aria-hidden="true" />
                    <span>UNLOCKED · 161ms</span>
                  </>
                ) : isHeldStage ? (
                  <>
                    <ShieldCheck className="h-3 w-3 text-[#60A5FA]" aria-hidden="true" />
                    <span>PAYMENT HELD</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-3 w-3 text-[#FB923C]" aria-hidden="true" />
                    <span>SEALED</span>
                  </>
                )}
              </div>

              {/* Floating Frosted Status Pill */}
              <div
                key={active.id}
                className="latch-fade-swap absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 rounded-full border border-[var(--line-strong)] bg-[var(--surface)]/92 px-3.5 py-2 shadow-lg backdrop-blur-md"
              >
                <span className="flex items-center gap-2 text-[12px] font-semibold text-[var(--text)]">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full"
                    style={{ backgroundColor: active.chipBg, color: active.chipColor }}
                  >
                    {active.id === "lock" ? (
                      <Lock className="h-3.5 w-3.5" />
                    ) : active.id === "hold" ? (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    ) : (
                      <Unlock className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <span>{active.chipText}</span>
                </span>
                <span className="font-mono text-[12px] font-medium tabular-nums text-[var(--text)]">
                  120 CKB
                </span>
              </div>
            </div>

            <div className="p-4 text-left">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate font-serif text-[19px] font-medium leading-tight text-[var(--text)]">
                  Kora Brand Sheet
                </p>
                {isUnlocked ? (
                  <span
                    key="hash-verified"
                    className="latch-swap-pop shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-full bg-[var(--settled-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--settled)]"
                  >
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    <span>Hash Verified</span>
                  </span>
                ) : (
                  <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--text-muted)]">
                    PNG · 128 KB
                  </span>
                )}
              </div>
              <p className="mt-1 text-[13px] text-[var(--text-muted)]">{active.centerCaption}</p>
            </div>
          </div>

          {/* Right Angled Orbit Card: Security Audit Doc */}
          <div
            className="hidden sm:block w-[170px] shrink-0 overflow-hidden rounded-[16px] border border-[var(--line)] bg-[var(--surface)] shadow-md opacity-95 transition-transform duration-300 ease-out"
            style={{
              transform: `rotateY(${-18 + tilt.ry * 0.6}deg) translate3d(${
                tilt.hovering ? "5px" : "0px"
              }, ${tilt.hovering ? "10px" : "14px"}, 0) scale(0.92)`,
            }}
          >
            <div className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 bg-[var(--surface-subtle)] text-[var(--text)]">
              <FileCode2 className="h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
              <span className="font-mono text-[11px] text-[var(--text-muted)]">audit.md</span>
            </div>
            <div className="p-3 text-left">
              <div className="flex items-center justify-between text-[11px] font-medium">
                <span className="rounded-md bg-[var(--settled-surface)] px-1.5 py-0.5 text-[var(--settled)]">
                  250 CKB
                </span>
                <span className="text-[var(--text-muted)]">DOC</span>
              </div>
              <p className="mt-1.5 truncate text-[12px] font-semibold text-[var(--text)]">
                CKB Lock Audit
              </p>
            </div>
          </div>
        </div>

        {/* Calm 3-Step Interactive Pill Switcher with Live Auto-Advance Hairline */}
        <div
          role="group"
          aria-label="Preview the 3 stages of a Latch handoff"
          className="mt-5 grid grid-cols-3 sm:inline-flex items-center justify-center gap-1 rounded-[16px] sm:rounded-full border border-[var(--line)] bg-[var(--surface)] p-1.5 shadow-xs max-w-full"
        >
          {STAGES.map((item, idx) => {
            const selected = idx === stageIdx;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setManual(true);
                  setStageIdx(idx);
                }}
                className={`relative overflow-hidden min-h-[38px] rounded-[12px] sm:rounded-full px-2 sm:px-3.5 py-1.5 text-[11px] sm:text-[13px] font-medium whitespace-nowrap transition-none ${
                  selected
                    ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                }`}
              >
                <span className="relative z-10">{item.label}</span>
                {selected && !manual && (
                  <span
                    key={`progress-${stageIdx}`}
                    aria-hidden="true"
                    className="latch-stage-countdown pointer-events-none absolute bottom-0 left-0 right-0 h-[2px]"
                    style={{ backgroundColor: item.chipColor }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Corner Quiet Editorial Anchors */}
      <div className="mt-8 flex flex-wrap items-end justify-between gap-6 border-t border-[var(--line)] pt-6 text-left">
        <div className="space-y-2">
          <div className="h-px w-6 bg-[var(--line-strong)]" aria-hidden="true" />
          <p className="text-[13px] leading-snug text-[var(--text-muted)]">
            Tested live on Nervos Fiber{" "}
            <span className="font-mono text-[12px] text-[var(--text)]">v0.10.1</span>
          </p>
          <div className="flex items-center -space-x-1.5">
            {["UI", "2D", "DEV"].map((tag) => (
              <span
                key={tag}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--bg)] bg-[var(--accent)] font-mono text-[10px] font-medium text-[var(--accent-ink)]"
              >
                {tag}
              </span>
            ))}
            <span className="inline-flex h-7 items-center rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 text-[11px] font-medium text-[var(--text-muted)] ml-3">
              Designers, game artists &amp; devs
            </span>
          </div>
        </div>

        <div className="space-y-1.5 text-left sm:text-right">
          <div className="h-px w-6 bg-[var(--line-strong)] sm:ml-auto" aria-hidden="true" />
          <p className="font-serif italic text-[18px] leading-tight text-[var(--text)]">
            No chasing. No 20% fees.
          </p>
          <p className="text-[13px] text-[var(--text-muted)]">
            Just calm, instant file handoffs.
          </p>
        </div>
      </div>
    </div>
  );
}
