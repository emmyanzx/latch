import type { ReactNode } from "react";

type StampTone = "neutral" | "accent" | "settled" | "held" | "danger";

const TONE_CLASSES: Record<StampTone, string> = {
  neutral: "border-[var(--line)] text-[var(--text-muted)] bg-[var(--surface-subtle)]",
  accent: "border-[var(--accent)] text-[var(--accent)] bg-[var(--surface)]",
  settled: "border-[var(--settled)] text-[var(--settled)] bg-[var(--surface)]",
  held: "border-[var(--held)] text-[var(--held)] bg-[var(--surface)]",
  danger: "border-[var(--danger)] text-[var(--danger)] bg-[var(--surface)]",
};

export function ProofStamp({
  label,
  tone = "neutral",
  icon,
}: {
  label: string;
  tone?: StampTone;
  icon?: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-2 py-0.5 font-mono text-[12px] font-medium tracking-[0.01em] ${TONE_CLASSES[tone]}`}
    >
      {icon}
      <span>[ {label} ]</span>
    </span>
  );
}
