"use client";

import { ChevronDown, ChevronRight, Terminal } from "lucide-react";
import { useState } from "react";
import type { RpcLogEntry } from "@/lib/fiber/types";

export function RpcTranscript({ entries }: { entries: RpcLogEntry[] }) {
  const [open, setOpen] = useState(false);

  return (
    <section className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-[var(--bg)]"
      >
        <span className="flex items-center gap-2 font-medium text-[15px] text-[var(--text)]">
          <Terminal className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          <span>Fiber v0.10.1 JSON-RPC Transcript</span>
        </span>
        <span className="flex items-center gap-2 font-mono text-xs text-[var(--text-muted)] tabular-nums">
          <span>
            {entries.length} {entries.length === 1 ? "call" : "calls"}
          </span>
          {open ? (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          )}
        </span>
      </button>

      {open && (
        <div className="border-t border-[var(--line)] bg-[var(--surface-subtle)] p-4 space-y-3">
          {entries.length === 0 ? (
            <p className="font-mono text-xs text-[var(--text-muted)]">
              No RPC calls logged yet.
            </p>
          ) : (
            entries.map((entry, idx) => (
              <div
                key={`${entry.timestamp}-${entry.method}-${idx}`}
                className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] p-3 font-mono text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-[var(--text)]">
                    {entry.role} → {entry.method}
                  </span>
                  <span className="text-[var(--text-muted)] tabular-nums">
                    {entry.mode}, {entry.durationMs}ms
                  </span>
                </div>
                <div className="text-[var(--text-muted)] break-all">
                  <span className="text-[var(--text)]">params:</span> {entry.requestPreview}
                </div>
                <div className="text-[var(--text-muted)] break-all">
                  <span className="text-[var(--text)]">result:</span> {entry.responsePreview}
                </div>
                {entry.error && (
                  <div className="text-[var(--danger)] break-all">error: {entry.error}</div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
