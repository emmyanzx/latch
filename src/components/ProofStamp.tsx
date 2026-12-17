import type { ReactNode } from "react";

type StampTone = "neutral" | "accent" | "settled" | "held" | "danger" | "obsidian";

const TONE_CLASSES: Record<StampTone, string> = {
  neutral: "border-[var(--line-strong)] text-[var(--text-muted)] bg-[var(--surface-subtle)]",
  accent: "border-[var(--text)] text-[var(--text)] bg-[var(--surface)]",
  settled: "border-[var(--settled)]/30 text-[var(--settled)] bg-[var(--settled-surface)]",
  held: "border-[var(--held)]/30 text-[var(--held)] bg-[var(--held-surface)]",
  danger: "border-[var(--danger)]/30 text-[var(--danger)] bg-[var(--danger-surface)]",
  obsidian: "border-[var(--obsidian-line)] text-[var(--obsidian-text)] bg-[var(--obsidian-surface)]",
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
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[12px] font-medium ${TONE_CLASSES[tone]}`}
    >
      {icon}
      <span>{label}</span>
    </span>
  );
}
