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
    if (defaultExpanded) {
      setExpanded(true);
    }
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
      setError("Paste the 32-byte 0x-prefixed payment_preimage returned by your Fiber wallet.");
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
        if (!res.ok) throw new Error("Could not fetch encrypted .latch.enc file");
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
      setError(err instanceof Error ? err.message : "Preimage verification or decryption failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-[var(--bg)]"
      >
        <span className="flex items-center gap-2 text-[15px] font-medium text-[var(--text)]">
          <KeyRound className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          <span>Unlock offline with an external Fiber wallet preimage</span>
        </span>
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {expanded ? "Hide" : "Open"}
        </span>
      </button>

      {expanded && (
        <form onSubmit={handleUnlock} className="border-t border-[var(--line)] p-5 space-y-4">
          <p className="text-[14px] text-[var(--text-muted)]">
            Paid from <code className="font-mono text-xs text-[var(--text)]">fnn-cli</code> or another Fiber wallet? Paste the <code className="font-mono text-xs text-[var(--text)]">payment_preimage</code> returned by <code className="font-mono text-xs text-[var(--text)]">get_payment</code> to verify and decrypt purely inside your browser.
          </p>

          <div>
            <label htmlFor="offline-preimage" className="block text-[14px] font-medium">
              32-byte payment_preimage (0x…)
            </label>
            <input
              id="offline-preimage"
              type="text"
              value={preimageInput}
              onChange={(e) => setPreimageInput(e.target.value)}
              placeholder="0x4a7f..."
              className="mt-1.5 block min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 font-mono text-xs text-[var(--text)]"
            />
          </div>

          <div>
            <label htmlFor="offline-cipher-file" className="block text-[14px] font-medium">
              Optional local .latch.enc file (uses hosted ciphertext if omitted)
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
            <div role="alert" className="rounded-[var(--radius-control)] border border-[var(--danger)] px-3.5 py-2.5 text-[14px] text-[var(--danger)]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={running}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border border-[var(--text)] bg-[var(--text)] px-4 py-2 text-[14px] font-medium text-[var(--surface)] hover:opacity-90 disabled:opacity-60"
          >
            <Unlock className="h-4 w-4" aria-hidden="true" />
            <span>{running ? "Verifying & decrypting…" : "Verify SHA-256 & Decrypt Locally"}</span>
          </button>
        </form>
      )}
    </section>
  );
}
