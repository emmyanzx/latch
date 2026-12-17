"use client";

import { shannonsToCkb } from "@/lib/fiber/hex";

export interface ChannelSnapshot {
  clientLocalShannons: string;
  heldTlcShannons: string;
  creatorLocalShannons: string;
  isEstimated?: boolean;
}

const TOTAL_CELLS = 36;

function allocateMatrixCells(
  client: bigint,
  held: bigint,
  creator: bigint,
): { clientCells: number; heldCells: number; creatorCells: number } {
  const total = client + held + creator;
  if (total <= 0n) {
    return { clientCells: 0, heldCells: 0, creatorCells: 0 };
  }

  let clientCells = Number((client * BigInt(TOTAL_CELLS)) / total);
  let heldCells = Number((held * BigInt(TOTAL_CELLS)) / total);
  let creatorCells = Number((creator * BigInt(TOTAL_CELLS)) / total);

  if (client > 0n && clientCells === 0) clientCells = 1;
  if (held > 0n && heldCells === 0) heldCells = 1;
  if (creator > 0n && creatorCells === 0) creatorCells = 1;

  let sum = clientCells + heldCells + creatorCells;
  while (sum > TOTAL_CELLS) {
    if (clientCells >= creatorCells && clientCells >= heldCells && clientCells > 1) {
      clientCells--;
    } else if (creatorCells >= heldCells && creatorCells > 1) {
      creatorCells--;
    } else if (heldCells > 1) {
      heldCells--;
    } else {
      break;
    }
    sum = clientCells + heldCells + creatorCells;
  }

  while (sum < TOTAL_CELLS) {
    if (client >= creator && client >= held) {
      clientCells++;
    } else if (creator >= held) {
      creatorCells++;
    } else {
      heldCells++;
    }
    sum = clientCells + heldCells + creatorCells;
  }

  return { clientCells, heldCells, creatorCells };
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

  const { clientCells, heldCells, creatorCells } = allocateMatrixCells(client, held, creator);

  const cells: Array<"client" | "held" | "creator" | "empty"> = [];
  if (total <= 0n) {
    for (let i = 0; i < TOTAL_CELLS; i++) cells.push("empty");
  } else {
    for (let i = 0; i < clientCells; i++) cells.push("client");
    for (let i = 0; i < heldCells; i++) cells.push("held");
    for (let i = 0; i < creatorCells; i++) cells.push("creator");
  }

  return (
    <section
      aria-label="Payment channel balances"
      className="airy-card h-full overflow-hidden p-5 sm:p-6 flex flex-col justify-between"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 rounded-full ${
                held > 0n
                  ? "bg-[var(--held)]"
                  : mode === "live"
                    ? "bg-[var(--settled)]"
                    : "bg-[var(--text-muted)]"
              }`}
            />
            <h2 className="font-sans text-[14px] font-semibold text-[var(--text)]">
              Payment Channel Balance
            </h2>
          </div>
          <span className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-0.5 font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
            {mode === "live" ? "Live Fiber" : "Demo Sandbox"} · {shannonsToCkb(total)} CKB
          </span>
        </div>

        {caption && (
          <p className="mt-3 text-[14px] text-[var(--text-muted)]">{caption}</p>
        )}

        {/* 36-cell discrete balance block matrix */}
        <div
          role="img"
          aria-label={`Buyer available ${shannonsToCkb(client)} CKB, safely held ${shannonsToCkb(held)} CKB, creator balance ${shannonsToCkb(creator)} CKB`}
          className={`${caption ? "mt-3.5" : "mt-4"} grid gap-[3px] rounded-[12px] border border-[var(--line)] bg-[var(--bg)] p-2`}
          style={{ gridTemplateColumns: `repeat(${TOTAL_CELLS}, minmax(0, 1fr))` }}
        >
          {cells.map((kind, idx) => (
            <span
              key={idx}
              aria-hidden="true"
              className={`h-5 rounded-[3px] ${
                kind === "client"
                  ? "bg-[var(--text)]"
                  : kind === "held"
                    ? "bg-[var(--held)]"
                    : kind === "creator"
                      ? "bg-[var(--settled)]"
                      : "bg-[var(--line)]"
              }`}
            />
          ))}
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)] border-t border-[var(--line)] pt-3.5">
        <div className="pb-2.5 sm:pb-0 sm:pr-3">
          <dt className="flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[var(--text)]" />
            <span>Buyer Available</span>
          </dt>
          <dd className="mt-0.5 font-mono text-[15px] font-medium tabular-nums text-[var(--text)]">
            {snapshot.isEstimated ? "External wallet" : `${shannonsToCkb(client)} CKB`}
          </dd>
        </div>
        <div className="py-2.5 sm:py-0 sm:px-3">
          <dt className="flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[var(--held)]" />
            <span>Safely Held</span>
          </dt>
          <dd className="mt-0.5 font-mono text-[15px] font-medium tabular-nums text-[var(--held)]">
            {shannonsToCkb(held)} CKB
          </dd>
        </div>
        <div className="pt-2.5 sm:pt-0 sm:pl-3">
          <dt className="flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[var(--settled)]" />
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
