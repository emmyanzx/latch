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
  if (status === "Received") return "HTLC HELD";
  if (status === "Paid") return "SETTLED";
  return status.toUpperCase();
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
        if (!res.ok) throw new Error(data.error || "Could not load ledger");
        setRows(data.deliveries ?? []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to fetch ledger"))
      .finally(() => setLoading(false));
  }, []);

  const visible = filter === "All" ? rows : rows.filter((r) => r.status === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-[34px] font-medium leading-[1.1] tracking-[-0.02em]">
            Dispatch Ledger
          </h1>
          <p className="mt-1.5 text-[16px] text-[var(--text-muted)] max-w-[60ch]">
            Custom deliveries are unlisted 128-bit capability links tracked strictly in this browser. Third-party deliveries are never publicly enumerated.
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent)] px-5 py-2 text-[15px] font-medium text-[var(--surface)] no-underline hover:bg-[var(--accent-hover)]"
        >
          Seal New Deliverable
        </Link>
      </div>

      <div role="group" aria-label="Filter deliveries by Hold Invoice status" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const active = filter === f;
          return (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              aria-pressed={active}
              className={`min-h-[44px] rounded-[var(--radius-control)] border px-4 py-2 text-[14px] font-medium ${
                active
                  ? "border-[var(--text)] bg-[var(--text)] text-[var(--surface)]"
                  : "border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-subtle)]"
              }`}
            >
              {f === "Received" ? "HTLC Held" : f}
            </button>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="rounded-[var(--radius-control)] border border-[var(--danger)] bg-[var(--surface)] p-4 text-[var(--danger)]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-8 text-[var(--text-muted)]">
          Syncing Hold Invoice states…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-8">
          <p className="text-[16px] text-[var(--text)]">No deliveries match this filter.</p>
          <p className="mt-1 text-[14px] text-[var(--text-muted)]">
            Seal a deliverable on the Dispatch Desk or switch filters to view active vaults.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)]">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--surface-subtle)] text-[13px] font-medium text-[var(--text-muted)]">
                <th className="px-4 py-3">Deliverable</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Escrow</th>
                <th className="px-4 py-3 hidden md:table-cell">Payment Hash</th>
                <th className="px-4 py-3 hidden sm:table-cell">Creator Key</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)] text-[15px]">
              {visible.map((row) => (
                <tr key={row.id} className="hover:bg-[var(--bg)]">
                  <td className="px-4 py-3.5">
                    <div className="font-medium text-[var(--text)]">{row.title}</div>
                    <div className="font-mono text-xs text-[var(--text-muted)]">{row.filename}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    <ProofStamp label={statusLabel(row.status)} tone={statusTone(row.status)} />
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--text)]">
                    {row.amountCkb} CKB
                  </td>
                  <td className="px-4 py-3.5 hidden md:table-cell font-mono text-xs text-[var(--text-muted)]">
                    {row.paymentHash.slice(0, 12)}…{row.paymentHash.slice(-8)}
                  </td>
                  <td className="px-4 py-3.5 hidden sm:table-cell text-[13px] text-[var(--text-muted)]">
                    {row.isDemoSeed ? (
                      <span>Sandbox demo key</span>
                    ) : localKeys[row.id] ? (
                      <span className="inline-flex items-center gap-1 text-[var(--settled)]">
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Stored locally</span>
                      </span>
                    ) : (
                      <span>Client link only</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <Link
                      href={`/d/${row.id}`}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-[14px] font-medium text-[var(--text)] no-underline hover:bg-[var(--surface-subtle)]"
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
      )}
    </div>
  );
}
