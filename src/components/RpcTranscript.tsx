"use client";

import { ChevronDown, ChevronRight, Terminal } from "lucide-react";
import { useState } from "react";
import type { RpcLogEntry } from "@/lib/fiber/types";

export function RpcTranscript({ entries }: { entries: RpcLogEntry[] }) {
  const [open, setOpen] = useState(false);

  return (
    <section className="airy-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex min-h-[54px] w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-[var(--bg)]/60"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Terminal className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <span className="truncate font-mono text-[13px] font-medium text-[var(--text)]">
            Fiber v0.10.1 JSON-RPC Transcript
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2 font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
          <span className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[var(--text)]">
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
        <div className="border-t border-[var(--line)] bg-[var(--obsidian)] p-4 space-y-3 text-[var(--obsidian-text)]">
          {entries.length === 0 ? (
            <p className="font-mono text-xs text-[var(--obsidian-muted)]">
              No RPC calls logged yet.
            </p>
          ) : (
            entries.map((entry, idx) => (
              <div
                key={`${entry.timestamp}-${entry.method}-${idx}`}
                className="rounded-[12px] border border-[var(--obsidian-line)] bg-[var(--obsidian-surface)] p-3.5 font-mono text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--obsidian-line)] pb-1.5">
                  <span className="font-medium text-[var(--obsidian-text)]">
                    {entry.role} → {entry.method}
                  </span>
                  <span className="tabular-nums text-[var(--obsidian-muted)]">
                    <span className={entry.mode === "live" ? "text-[#34D399]" : "text-[#60A5FA]"}>
                      {entry.mode}
                    </span>
                    , {entry.durationMs}ms
                  </span>
                </div>
                <div className="text-[var(--obsidian-muted)] break-all">
                  <span className="text-[var(--obsidian-text)]">params:</span>{" "}
                  {entry.requestPreview}
                </div>
                <div className="text-[var(--obsidian-muted)] break-all">
                  <span className="text-[var(--obsidian-text)]">result:</span>{" "}
                  {entry.responsePreview}
                </div>
                {entry.error && (
                  <div className="text-[#FCA5A5] break-all">error: {entry.error}</div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
