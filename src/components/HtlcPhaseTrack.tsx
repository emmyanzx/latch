"use client";

import type { CkbInvoiceStatus } from "@/lib/fiber/types";

interface PhaseStep {
  key: string;
  label: string;
  detail: string;
}

const PHASES: PhaseStep[] = [
  { key: "sealed", label: "1. File Sealed", detail: "Private" },
  { key: "open", label: "2. Link Ready", detail: "Preview live" },
  { key: "held", label: "3. Payment Held", detail: "Held safely" },
  { key: "settled", label: "4. Paid & Unlocked", detail: "File clear" },
];

export function HtlcPhaseTrack({
  status,
  unsealed,
}: {
  status: CkbInvoiceStatus;
  unsealed: boolean;
}) {
  const isVoid = status === "Cancelled" || status === "Expired";
  const activeIndex = isVoid
    ? 2
    : status === "Paid"
      ? 3
      : status === "Received"
        ? 2
        : 1;

  const progressRatio = isVoid ? 1 : status === "Paid" ? 1 : status === "Received" ? 0.75 : 0.5;

  const barBgClass = isVoid
    ? "bg-[var(--danger)]"
    : status === "Paid"
      ? "bg-[var(--settled)]"
      : status === "Received"
        ? "bg-[var(--held)]"
        : "bg-[var(--accent)]";

  const statusTextClass = isVoid
    ? "text-[var(--danger)]"
    : status === "Paid"
      ? "text-[var(--settled)]"
      : status === "Received"
        ? "text-[var(--held)]"
        : "text-[var(--text)]";

  return (
    <section aria-label="Delivery payment progress" className="mx-auto max-w-[1220px] px-4 sm:px-8 pt-6">
      <div className="airy-card p-4 sm:p-5 space-y-4">
        {/* Smooth rounded progress track */}
        <div className="flex items-center gap-3">
          <div
            role="img"
            aria-label={`Delivery progress: ${Math.round(progressRatio * 100)}% (${status})`}
            className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-subtle)]"
          >
            <div
              className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${barBgClass}`}
              style={{ transform: `scaleX(${progressRatio})` }}
            />
          </div>
          <span className={`shrink-0 font-mono text-[12px] font-medium tabular-nums ${statusTextClass}`}>
            {isVoid
              ? status === "Cancelled"
                ? "Refunded"
                : "Expired"
              : status === "Paid"
                ? unsealed
                  ? "Complete"
                  : "Paid"
                : status === "Received"
                  ? "Payment Held"
                  : "Waiting for Buyer"}
          </span>
        </div>

        {/* 4 Clean Progress Pills */}
        <ol className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {PHASES.map((phase, idx) => {
            const done = !isVoid && idx < activeIndex;
            const current = !isVoid && idx === activeIndex;
            const voided = isVoid && idx >= 2;

            const dotClass = voided
              ? "bg-[var(--danger)]"
              : current
                ? barBgClass
                : done
                  ? "bg-[var(--settled)]"
                  : "bg-[var(--line-strong)]";

            return (
              <li
                key={phase.key}
                className={`flex items-center justify-between gap-2 rounded-[12px] border px-3.5 py-2.5 text-[13px] ${
                  current
                    ? "border-[var(--text)] bg-[var(--surface)] text-[var(--text)] font-medium shadow-xs"
                    : "border-[var(--line)] bg-[var(--bg)] text-[var(--text-muted)]"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`}
                  />
                  <span className="truncate">
                    {voided && idx === 3 ? "4. Refunded" : phase.label}
                  </span>
                </span>
                <span className="hidden sm:inline shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
                  {voided && idx === 3 ? "Closed" : phase.detail}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
