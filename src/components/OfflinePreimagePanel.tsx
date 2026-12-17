"use client";

import { KeyRound, Unlock } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { type UnsealResult, unsealFile } from "@/lib/crypto/vault";
import type { DeliveryRecord } from "@/lib/store/types";

export function OfflinePreimagePanel({
  delivery,
  defaultExpanded = false,
  onUnlocked,
}: {
  delivery: DeliveryRecord;
  defaultExpanded?: boolean;
  onUnlocked: (result: UnsealResult, preimage: string) => void;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  useEffect(() => {
    setExpanded(defaultExpanded);
  }, [defaultExpanded]);
  const [preimageInput, setPreimageInput] = useState("");
  const [localCipherFile, setLocalCipherFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  async function handleUnlock(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const trimmed = preimageInput.trim();
    if (!trimmed) {
      setError("Paste the unlock key (0x… payment_preimage) shown by your Fiber wallet.");
      return;
    }

    setRunning(true);
    try {
      let ciphertextBytes: Uint8Array;
      if (localCipherFile) {
        ciphertextBytes = new Uint8Array(await localCipherFile.arrayBuffer());
      } else {
        const res = await fetch(`/api/deliveries/${delivery.id}/ciphertext`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Could not load the sealed file");
        ciphertextBytes = new Uint8Array(await res.arrayBuffer());
      }

      const result = await unsealFile({
        deliveryId: delivery.id,
        preimage: trimmed,
        paymentHash: delivery.paymentHash,
        ivBase64: delivery.ivBase64,
        ciphertext: ciphertextBytes,
        expectedPlaintextSha256: delivery.plaintextSha256,
      });

      onUnlocked(result, trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify key or unlock file");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="airy-card overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex min-h-[54px] w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-[var(--bg)]/60"
      >
        <span className="flex items-center gap-2.5 text-[15px] font-medium text-[var(--text)]">
          <KeyRound className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          <span>Paid from another wallet? Unlock manually here</span>
        </span>
        <span className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-0.5 font-mono text-xs text-[var(--text)]">
          {expanded ? "Hide" : "Open"}
        </span>
      </button>

      {expanded && (
        <form onSubmit={handleUnlock} className="border-t border-[var(--line)] bg-[var(--bg)]/60 p-5 space-y-4">
          <p className="text-[14px] text-[var(--text-muted)]">
            If you paid using an external Fiber wallet or{" "}
            <code className="font-mono text-xs text-[var(--text)]">fnn-cli</code>, paste the
            unlock key (<code className="font-mono text-xs text-[var(--text)]">payment_preimage</code>
            ) from your payment receipt to unlock the original file right inside your browser.
          </p>

          <div>
            <label
              htmlFor="offline-preimage"
              className="block text-[14px] font-medium text-[var(--text)]"
            >
              Unlock key (0x… payment_preimage)
            </label>
            <input
              id="offline-preimage"
              type="text"
              value={preimageInput}
              onChange={(e) => setPreimageInput(e.target.value)}
              placeholder="0x4a7f..."
              className="mt-1.5 block h-[44px] w-full rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 font-mono text-xs text-[var(--text)]"
            />
          </div>

          <div>
            <label
              htmlFor="offline-cipher-file"
              className="block text-[14px] font-medium text-[var(--text)]"
            >
              Optional: choose your saved .latch.enc file (leave empty to use the link’s file)
            </label>
            <input
              id="offline-cipher-file"
              type="file"
              accept=".enc,.latch.enc,application/octet-stream"
              onChange={(e) => setLocalCipherFile(e.target.files?.[0] ?? null)}
              className="mt-1.5 block w-full text-sm text-[var(--text-muted)]"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[12px] border border-[var(--danger)]/40 bg-[var(--danger-surface)] px-3.5 py-2.5 text-[14px] text-[var(--danger)]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={running}
            className="airy-pill-primary inline-flex min-h-[44px] items-center gap-2 px-5 py-2 text-[14px] font-medium disabled:opacity-60"
          >
            <Unlock className="h-4 w-4" aria-hidden="true" />
            <span>{running ? "Checking & unlocking…" : "Verify Key & Unlock File"}</span>
          </button>
        </form>
      )}
    </section>
  );
}
