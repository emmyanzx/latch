"use client";

/**
 * Deterministic Code-128-inspired archival bearer barcode derived from a manifest seed.
 * Pure SVG with identical SSR/CSR output and zero randomness.
 */
export function VoucherBarcode({
  seed,
  label,
  compact = false,
}: {
  seed: string;
  label?: string;
  compact?: boolean;
}) {
  const normalized = (seed || "latch-voucher").toLowerCase();
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 0;

  // Deterministic quiet guard + data bars
  const widths = [2, 1, 2, 1];
  for (let i = 0; i < 44; i++) {
    const ch = normalized.charCodeAt(i % normalized.length);
    const mix = (ch * 31 + i * 17) & 255;
    const barW = (mix % 3 === 0 ? 3 : mix % 2 === 0 ? 2 : 1);
    const gapW = ((mix >> 2) % 3 === 0 ? 2 : 1);
    widths.push(barW, gapW);
  }
  widths.push(2, 1, 2);

  for (let i = 0; i < widths.length; i += 2) {
    const w = widths[i] ?? 1;
    const g = widths[i + 1] ?? 1;
    bars.push({ x: cursor, w });
    cursor += w + g;
  }

  const height = compact ? 22 : 30;

  return (
    <div className="flex flex-col items-start gap-1">
      <svg
        role="img"
        aria-label={label ? `Manifest barcode ${label}` : "Manifest bearer barcode"}
        viewBox={`0 0 ${cursor} ${height}`}
        className={compact ? "h-[22px] w-full max-w-[180px]" : "h-[30px] w-full max-w-[240px]"}
        preserveAspectRatio="none"
      >
        {bars.map((bar, idx) => (
          <rect
            key={`${bar.x}-${idx}`}
            x={bar.x}
            y={0}
            width={bar.w}
            height={height}
            fill="currentColor"
          />
        ))}
      </svg>
      {label && (
        <span className="font-mono text-[12px] tracking-[0.06em] text-[var(--text-muted)] tabular-nums">
          {label}
        </span>
      )}
    </div>
  );
}
