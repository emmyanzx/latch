"use client";

import { shannonsToCkb } from "@/lib/fiber/hex";

export interface ChannelSnapshot {
  clientLocalShannons: string;
  heldTlcShannons: string;
  creatorLocalShannons: string;
  isEstimated?: boolean;
}

export function ChannelMeter({
  snapshot,
  mode,
  caption,
}: {
  snapshot: ChannelSnapshot;
  mode: "live" | "sandbox";
  caption?: string;
}) {
  const client = BigInt(snapshot.clientLocalShannons || "0");
  const held = BigInt(snapshot.heldTlcShannons || "0");
  const creator = BigInt(snapshot.creatorLocalShannons || "0");
  const total = client + held + creator;

  const pct = (val: bigint) => {
    if (total <= 0n) return 0;
    return Number((val * 1000n) / total) / 10;
  };

  const clientPct = pct(client);
  const heldPct = pct(held);
  const creatorPct = Math.max(0, 100 - clientPct - heldPct);

  return (
    <section
      aria-label="Fiber payment channel balances"
      className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-serif text-[20px] font-medium leading-[1.2]">
          Fiber Channel Liquidity
        </h2>
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {mode === "live" ? "fnn v0.10.1 live channels" : "Sandbox channel state"}
        </span>
      </div>

      {caption && (
        <p className="mt-1.5 text-[14px] text-[var(--text-muted)]">{caption}</p>
      )}

      <div
        role="img"
        aria-label={`Client available ${shannonsToCkb(client)} CKB, held in HTLC ${shannonsToCkb(held)} CKB, creator available ${shannonsToCkb(creator)} CKB`}
        className="mt-4 flex h-3 w-full overflow-hidden rounded-[2px] border border-[var(--line)] bg-[var(--surface-subtle)]"
      >
        {clientPct > 0 && (
          <div
            style={{ width: `${clientPct}%` }}
            className="h-full bg-[var(--text)]"
          />
        )}
        {heldPct > 0 && (
          <div
            style={{ width: `${heldPct}%` }}
            className="h-full bg-[var(--held)]"
          />
        )}
        {creatorPct > 0 && (
          <div
            style={{ width: `${creatorPct}%` }}
            className="h-full bg-[var(--settled)]"
          />
        )}
      </div>

      <dl className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-[var(--line)] pt-3">
        <div>
          <dt className="flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[2px] bg-[var(--text)]" />
            <span>Client Available</span>
          </dt>
          <dd className="mt-0.5 font-mono text-[15px] font-medium tabular-nums text-[var(--text)]">
            {snapshot.isEstimated ? "External wallet" : `${shannonsToCkb(client)} CKB`}
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[2px] bg-[var(--held)]" />
            <span>HTLC Locked</span>
          </dt>
          <dd className="mt-0.5 font-mono text-[15px] font-medium tabular-nums text-[var(--held)]">
            {shannonsToCkb(held)} CKB
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[2px] bg-[var(--settled)]" />
            <span>Creator Balance</span>
          </dt>
          <dd className="mt-0.5 font-mono text-[15px] font-medium tabular-nums text-[var(--settled)]">
            {shannonsToCkb(creator)} CKB
          </dd>
        </div>
      </dl>
    </section>
  );
}
