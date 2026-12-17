"use client";

/**
 * Custom 2px-stroke geometric handling pictograms modeled after
 * Swiss/Japanese courier shipping labels.
 */
export function IsoHandlingMarks({ compact = false }: { compact?: boolean }) {
  const iconSize = compact ? 18 : 22;

  return (
    <div
      aria-label="Built-in file and payment protections: sealed on device, direct payment, verified proof, instant swap"
      className="inline-grid grid-cols-4 border border-[var(--line-strong)] divide-x divide-[var(--line-strong)] bg-[var(--surface)]"
    >
      {/* 1. Sealed on device */}
      <div className="flex flex-col items-center justify-center px-2 py-1.5 text-[var(--text)]" title="Sealed privately on your device">
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <rect x="4" y="10" width="16" height="10" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3" />
          <line x1="12" y1="13.5" x2="12" y2="16.5" />
        </svg>
        {!compact && <span className="mt-1 font-mono text-[12px] leading-none">SEAL</span>}
      </div>

      {/* 2. No middleman */}
      <div className="flex flex-col items-center justify-center px-2 py-1.5 text-[var(--text)]" title="No middleman holds your money">
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="12" cy="12" r="8" />
          <line x1="6.5" y1="17.5" x2="17.5" y2="6.5" />
          <rect x="9.5" y="9.5" width="5" height="5" />
        </svg>
        {!compact && <span className="mt-1 font-mono text-[12px] leading-none">DIRECT</span>}
      </div>

      {/* 3. Verified fingerprint */}
      <div className="flex flex-col items-center justify-center px-2 py-1.5 text-[var(--text)]" title="Verified file fingerprint (cannot be swapped)">
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <line x1="4" y1="9" x2="20" y2="9" />
          <line x1="4" y1="15" x2="20" y2="15" />
          <line x1="9" y1="4" x2="9" y2="20" />
          <line x1="15" y1="4" x2="15" y2="20" />
        </svg>
        {!compact && <span className="mt-1 font-mono text-[12px] leading-none">PROOF</span>}
      </div>

      {/* 4. Instant swap */}
      <div className="flex flex-col items-center justify-center px-2 py-1.5 text-[var(--text)]" title="Instant payment-for-file swap">
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M4 9h14l-3.5-3.5" />
          <path d="M20 15H6l3.5 3.5" />
        </svg>
        {!compact && <span className="mt-1 font-mono text-[12px] leading-none">SWAP</span>}
      </div>
    </div>
  );
}
