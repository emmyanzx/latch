"use client";

import { ArrowRight, KeyRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getKnownDeliveryIds, loadCreatorKey } from "@/lib/crypto/browser-keys";
import type { CkbInvoiceStatus } from "@/lib/fiber/types";
import type { DeliveryRecord } from "@/lib/store/types";
import { ProofStamp } from "./ProofStamp";

interface LedgerRow extends DeliveryRecord {
  status: CkbInvoiceStatus;
}

const FILTERS: Array<"All" | CkbInvoiceStatus> = ["All", "Open", "Received", "Paid", "Cancelled"];

function statusTone(status: CkbInvoiceStatus): "neutral" | "held" | "settled" | "danger" {
  if (status === "Received") return "held";
  if (status === "Paid") return "settled";
  if (status === "Cancelled" || status === "Expired") return "danger";
  return "neutral";
}

function statusLabel(status: CkbInvoiceStatus): string {
  if (status === "Open") return "Waiting";
  if (status === "Received") return "Payment Held";
  if (status === "Paid") return "Paid & Unlocked";
  if (status === "Cancelled") return "Refunded";
  return status;
}

function filterLabel(filter: "All" | CkbInvoiceStatus): string {
  if (filter === "Open") return "Waiting";
  if (filter === "Received") return "Payment Held";
  if (filter === "Paid") return "Paid";
  if (filter === "Cancelled") return "Refunded";
  return "All";
}

export function DeliveriesLedgerClient() {
  const [rows, setRows] = useState<LedgerRow[]>([]);
  const [filter, setFilter] = useState<"All" | CkbInvoiceStatus>("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [localKeys, setLocalKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const ids = getKnownDeliveryIds();
    const keyMap: Record<string, boolean> = {};
    for (const id of ids) {
      keyMap[id] = Boolean(loadCreatorKey(id));
    }
    setLocalKeys(keyMap);

    const query = ids.length > 0 ? `?ids=${encodeURIComponent(ids.join(","))}` : "";
    fetch(`/api/deliveries${query}`, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as { deliveries?: LedgerRow[]; error?: string };
        if (!res.ok) throw new Error(data.error || "Could not load your delivery history");
        setRows(data.deliveries ?? []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load history"))
      .finally(() => setLoading(false));
  }, []);

  const visible = filter === "All" ? rows : rows.filter((r) => r.status === filter);
  const countFor = (f: "All" | CkbInvoiceStatus) =>
    f === "All" ? rows.length : rows.filter((r) => r.status === f).length;

  return (
    <div className="bg-[var(--bg)] text-[var(--text)] pb-14">
      {/* BAND 1: AIRY GALLERY HEADER */}
      <section className="border-b border-[var(--line)] bg-[var(--surface)]/75">
        <div className="mx-auto max-w-[1220px] px-4 sm:px-8 py-9 sm:py-11 flex flex-wrap items-end justify-between gap-5">
          <div className="space-y-1.5">
            <h1 className="font-serif text-[36px] sm:text-[46px] font-normal leading-[1.06] tracking-[-0.025em] text-[var(--text)]">
              Your delivery <span className="italic">history.</span>
            </h1>
            <p className="text-[16px] text-[var(--text-muted)] max-w-[58ch]">
              Only deliveries you created or opened in this browser appear here. Private links are
              never listed publicly.
            </p>
          </div>

          <Link
            href="/dispatch#seal-desk"
            className="airy-pill-primary inline-flex min-h-[44px] items-center justify-center px-5 py-2 text-[14px] font-medium no-underline"
          >
            Create a Delivery
          </Link>
        </div>
      </section>

      {/* BAND 2: HISTORY TABLE */}
      <div className="mx-auto max-w-[1220px] px-4 sm:px-8 pt-8 space-y-6">
        <div
          role="group"
          aria-label="Filter deliveries by status"
          className="flex flex-wrap gap-2"
        >
          {FILTERS.map((f) => {
            const active = filter === f;
            return (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                aria-pressed={active}
                className={`min-h-[40px] rounded-full border px-4 py-1.5 text-[13px] font-medium tabular-nums ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                    : "border-[var(--line-strong)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                }`}
              >
                {filterLabel(f)} ({countFor(f)})
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[14px] border border-[var(--danger)]/40 bg-[var(--danger-surface)] p-4 text-[var(--danger)]"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="airy-card p-8 font-mono text-sm text-[var(--text-muted)]">
            Checking delivery statuses…
          </div>
        ) : visible.length === 0 ? (
          <div className="airy-card p-8">
            <p className="text-[16px] font-medium text-[var(--text)]">
              No deliveries in this category yet.
            </p>
            <p className="mt-1 text-[14px] text-[var(--text-muted)]">
              Head to New Delivery to try a sample delivery or seal your own file.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Delivery Cards (zero horizontal swiping needed on phones) */}
            <div className="sm:hidden space-y-3">
              {visible.map((row) => (
                <article key={row.id} className="airy-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h2 className="font-sans text-[15px] font-semibold text-[var(--text)] leading-snug">
                        {row.title}
                      </h2>
                      <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)] truncate">
                        {row.filename}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[14px] font-semibold tabular-nums text-[var(--text)]">
                      {row.amountCkb} CKB
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <ProofStamp label={statusLabel(row.status)} tone={statusTone(row.status)} />
                      {!row.isDemoSeed && localKeys[row.id] && (
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--settled)]">
                          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Key saved</span>
                        </span>
                      )}
                    </div>
                    <Link
                      href={`/d/${row.id}`}
                      className="airy-pill-primary inline-flex min-h-[38px] items-center gap-1 px-4 py-1.5 text-[13px] font-medium no-underline"
                    >
                      <span>Open</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop / Tablet History Table */}
            <div className="hidden sm:block airy-card overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[var(--line)] bg-[var(--bg)]/70 font-mono text-[12px] font-medium text-[var(--text-muted)]">
                    <th className="px-5 py-3.5">File</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Price</th>
                    <th className="px-5 py-3.5 hidden md:table-cell">Payment ID</th>
                    <th className="px-5 py-3.5 hidden lg:table-cell">Unlock Key</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)] text-[15px]">
                  {visible.map((row) => (
                    <tr key={row.id} className="hover:bg-[var(--bg)]/50">
                      <td className="px-5 py-4">
                        <div className="font-medium text-[var(--text)]">{row.title}</div>
                        <div className="font-mono text-xs text-[var(--text-muted)]">
                          {row.filename}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <ProofStamp label={statusLabel(row.status)} tone={statusTone(row.status)} />
                      </td>
                      <td className="px-5 py-4 text-right font-mono font-medium tabular-nums text-[var(--text)]">
                        {row.amountCkb} CKB
                      </td>
                      <td className="px-5 py-4 hidden md:table-cell font-mono text-xs text-[var(--text-muted)]">
                        {row.paymentHash.slice(0, 12)}…{row.paymentHash.slice(-8)}
                      </td>
                      <td className="px-5 py-4 hidden lg:table-cell text-[13px] text-[var(--text-muted)]">
                        {row.isDemoSeed ? (
                          <span>Demo sample key</span>
                        ) : localKeys[row.id] ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[var(--settled)]">
                            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Saved in browser</span>
                          </span>
                        ) : (
                          <span>Buyer link</span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Link
                          href={`/d/${row.id}`}
                          className="airy-pill-secondary inline-flex min-h-[38px] items-center gap-1 px-3.5 py-1.5 text-[13px] font-medium no-underline"
                        >
                          <span>Open</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
