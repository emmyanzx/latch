"use client";

import { Columns2, Download, FileArchive, FileCode2 } from "lucide-react";
import { useState } from "react";
import type { DeliveryRecord } from "@/lib/store/types";
import { ProofStamp } from "./ProofStamp";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DarkroomProofStage({
  delivery,
  unsealed,
  unlocking = false,
  decryptedImageUrl,
  decryptedText,
  onSaveOriginal,
}: {
  delivery: DeliveryRecord;
  unsealed: boolean;
  unlocking?: boolean;
  decryptedImageUrl: string | null;
  decryptedText: string | null;
  onSaveOriginal: () => void;
}) {
  const [compareMode, setCompareMode] = useState(false);
  const [splitPct, setSplitPct] = useState(46);

  const canCompare = Boolean(unsealed && decryptedImageUrl && delivery.hasPreviewImage);

  return (
    <section className="airy-card overflow-hidden">
      {/* Clean Gallery Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-5 py-3.5">
        <span className="font-mono text-[12px] font-medium text-[var(--text-muted)]">
          {unsealed
            ? "Unlocked Original File"
            : unlocking
              ? "Unlocking Original File…"
              : delivery.hasPreviewImage
                ? "Watermarked Preview (Unpaid)"
                : "Sealed File Summary"}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          {canCompare && (
            <button
              type="button"
              onClick={() => setCompareMode((prev) => !prev)}
              aria-pressed={compareMode}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium ${
                compareMode
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "border-[var(--line-strong)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-subtle)]"
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{compareMode ? "Show Full Original" : "Compare Sealed vs. Unlocked"}</span>
            </button>
          )}
          {unsealed ? (
            <ProofStamp label="Verified & Unlocked" tone="settled" />
          ) : (
            <ProofStamp label="File Sealed" tone="neutral" />
          )}
        </div>
      </div>

      {/* Main Viewport */}
      {unsealed && decryptedImageUrl ? (
        <div className="p-4 sm:p-6">
          <div className="relative overflow-hidden rounded-[14px] bg-[var(--obsidian)] p-4 sm:p-6">
            {!compareMode ? (
              <div className="relative mx-auto w-fit max-w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={decryptedImageUrl}
                  alt={`Unlocked original file: ${delivery.title}`}
                  className="latch-unseal-reveal mx-auto max-h-[520px] w-auto rounded-[10px]"
                />
              </div>
            ) : (
              /* Interactive Before/After Wipe Slider */
              <div className="space-y-4 select-none">
                <div className="relative mx-auto w-fit max-w-full select-none overflow-hidden rounded-[10px] border border-[var(--obsidian-line)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={decryptedImageUrl}
                    alt={`Unlocked original file: ${delivery.title}`}
                    className="block max-h-[500px] w-auto"
                  />

                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/deliveries/${delivery.id}/preview`}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-[2px] bg-white"
                    style={{ left: `${splitPct}%` }}
                  >
                    <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border border-white/25 bg-[var(--obsidian)]/95 px-2.5 py-1 font-mono text-[11px] font-medium text-white">
                      ◄ Preview | Clean ►
                    </span>
                  </div>

                  <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-[var(--obsidian)]/90 px-2.5 py-0.5 font-mono text-[11px] text-[var(--obsidian-text)]">
                    Watermarked
                  </span>
                  <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-[var(--obsidian)]/90 px-2.5 py-0.5 font-mono text-[11px] text-[var(--settled-bright)]">
                    Clean Original
                  </span>
                </div>

                <div className="mx-auto flex max-w-md items-center gap-3 font-mono text-[12px] text-[var(--obsidian-muted)]">
                  <span>Preview</span>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={splitPct}
                    aria-label="Slide to compare watermarked preview with unlocked original"
                    onChange={(e) => setSplitPct(Number(e.target.value))}
                    className="h-2 flex-1 cursor-ew-resize accent-[#60A5FA]"
                  />
                  <span>Clean</span>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : unsealed && decryptedText ? (
        <div className="relative max-h-[460px] overflow-y-auto bg-[var(--surface)] p-6">
          <div className="mb-3 flex justify-end">
            <ProofStamp label="Paid · Verified" tone="settled" />
          </div>
          <pre className="latch-unseal-reveal whitespace-pre-wrap font-mono text-[13px] leading-relaxed text-[var(--text)]">
            {decryptedText}
          </pre>
        </div>
      ) : delivery.hasPreviewImage ? (
        <div className="p-4 sm:p-6">
          <div className="relative overflow-hidden rounded-[14px] bg-[var(--obsidian)] p-4 sm:p-6">
            <div className="relative mx-auto w-fit max-w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/deliveries/${delivery.id}/preview`}
                alt={`Watermarked preview of ${delivery.title}`}
                className="mx-auto max-h-[500px] w-auto rounded-[10px]"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="p-6 space-y-4">
          <div className="flex items-start gap-3">
            {delivery.zipEntries ? (
              <FileArchive className="h-6 w-6 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            ) : (
              <FileCode2 className="h-6 w-6 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            )}
            <div>
              <p className="font-medium text-[16px] text-[var(--text)]">{delivery.filename}</p>
              <p className="text-[14px] text-[var(--text-muted)]">
                {delivery.mimeType} ({formatBytes(delivery.fileSizeBytes)}) — sealed safely on the
                creator’s device. The full file unlocks right here as soon as payment completes.
              </p>
            </div>
          </div>

          {delivery.zipEntries && delivery.zipEntries.length > 0 && (
            <div className="rounded-[14px] border border-[var(--line)] bg-[var(--bg)] p-4">
              <p className="font-mono text-xs font-medium text-[var(--text)]">
                Files inside this ZIP ({delivery.zipEntries.length} items)
              </p>
              <ul className="mt-2 max-h-44 overflow-y-auto space-y-1 font-mono text-xs text-[var(--text-muted)]">
                {delivery.zipEntries.map((entry) => (
                  <li key={entry.path} className="flex justify-between gap-4">
                    <span className="truncate text-[var(--text)]">{entry.path}</span>
                    <span className="shrink-0 tabular-nums">{formatBytes(entry.sizeBytes)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Download Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] bg-[var(--bg)]/60 px-5 py-4">
        <span className="text-[13px] text-[var(--text-muted)]">
          {unsealed
            ? "Unlocked right in your browser — ready to save."
            : "Optional: save the sealed file before paying so you know it can never be swapped."}
        </span>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/deliveries/${delivery.id}/ciphertext`}
            download={`${delivery.id}.latch.enc`}
            className="airy-pill-secondary inline-flex min-h-[42px] items-center gap-1.5 px-4 py-2 text-[13px] font-medium no-underline"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Save Sealed File (.latch.enc)</span>
          </a>
          {unsealed && (
            <button
              type="button"
              onClick={onSaveOriginal}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[var(--settled-solid)] px-4 py-2 text-[13px] font-medium text-white hover:opacity-95"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Save Clean Original</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
