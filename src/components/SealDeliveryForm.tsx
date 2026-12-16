"use client";

import { FileUp, Lock, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useRef, useState } from "react";
import { saveCreatorKey } from "@/lib/crypto/browser-keys";
import { bytesToBase64, generateDeliveryCredentials, sealFile } from "@/lib/crypto/vault";
import { createWatermarkedPreview } from "@/lib/crypto/watermark";
import { inspectZipEntries } from "@/lib/crypto/zip-inspect";
import { ckbToShannons, formatCkbApproxUsd } from "@/lib/fiber/hex";

const MAX_BYTES = 2_621_440; // 2.5 MiB

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SealDeliveryForm() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [creatorName, setCreatorName] = useState("");
  const [description, setDescription] = useState("");
  const [amountCkb, setAmountCkb] = useState("120");
  const [expirySeconds, setExpirySeconds] = useState("3600");
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const selected = event.target.files?.[0] ?? null;
    if (!selected) {
      setFile(null);
      return;
    }
    if (selected.size === 0) {
      setError("Selected file is empty. Choose a non-empty deliverable.");
      setFile(null);
      return;
    }
    if (selected.size > MAX_BYTES) {
      setError(
        `File is ${formatFileSize(selected.size)}. MVP uploads are capped at 2.5 MB for fast client-side WebCrypto sealing.`,
      );
      setFile(null);
      return;
    }
    setFile(selected);
    if (!title.trim()) {
      const base = selected.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
      setTitle(base.slice(0, 120));
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!file) {
      setError("Attach a deliverable file before sealing.");
      return;
    }
    if (!title.trim()) {
      setError("Enter a clear deliverable title for the client manifest.");
      return;
    }
    try {
      ckbToShannons(amountCkb);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enter a valid positive CKB amount.");
      return;
    }

    setSubmitting(true);
    try {
      setStage("Generating 32-byte preimage and SHA-256 payment hash locally…");
      const creds = await generateDeliveryCredentials();

      setStage("Reading deliverable bytes and inspecting archive manifest…");
      const plaintext = new Uint8Array(await file.arrayBuffer());
      const zipEntries =
        file.name.toLowerCase().endsWith(".zip") || file.type === "application/zip"
          ? inspectZipEntries(plaintext)
          : undefined;

      setStage("Encrypting file locally with AES-256-GCM (HKDF-SHA256)…");
      const sealed = await sealFile({
        deliveryId: creds.deliveryId,
        preimage: creds.preimage,
        paymentHash: creds.paymentHash,
        plaintext,
      });

      setStage("Rendering diagonal watermarked preview locally…");
      const preview = await createWatermarkedPreview(file, creds.paymentHash);

      setStage("Issuing Fiber Hold Invoice (payment_hash only — preimage stays local)…");
      const response = await fetch("/api/deliveries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliveryId: creds.deliveryId,
          title: title.trim(),
          description: description.trim(),
          creatorName: creatorName.trim() || "Independent Creator",
          filename: file.name,
          mimeType: file.type || "application/octet-stream",
          fileSizeBytes: plaintext.byteLength,
          zipEntries,
          amountCkb: amountCkb.trim(),
          expirySeconds: Number(expirySeconds),
          paymentHash: creds.paymentHash,
          cancelTokenHash: creds.cancelTokenHash,
          plaintextSha256: sealed.plaintextSha256,
          ivBase64: sealed.ivBase64,
          ciphertextBase64: bytesToBase64(sealed.ciphertext),
          previewBase64: preview?.previewBase64,
          previewMimeType: preview?.mimeType,
        }),
      });

      const json = (await response.json()) as { delivery?: { id: string }; error?: string };
      if (!response.ok || !json.delivery) {
        throw new Error(json.error || "Could not create Fiber Hold Invoice");
      }

      saveCreatorKey({
        version: 1,
        deliveryId: creds.deliveryId,
        paymentHash: creds.paymentHash,
        preimage: creds.preimage,
        creatorCancelToken: creds.creatorCancelToken,
      });

      router.push(`/d/${json.delivery.id}?created=1`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to seal deliverable");
      setStage(null);
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="seal-heading"
      className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="seal-heading" className="font-serif text-[28px] font-medium leading-[1.15]">
            Seal a deliverable
          </h2>
          <p className="mt-1.5 text-[16px] text-[var(--text-muted)] max-w-[56ch]">
            Encryption runs inside your browser. Only the opaque AES-256-GCM ciphertext, watermarked preview, and SHA-256 payment hash leave this device.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--settled)]">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>Zero-custody WebCrypto</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
        <div>
          <label
            htmlFor="deliverable-file"
            className="block text-[14px] font-medium text-[var(--text)]"
          >
            Deliverable file (max 2.5 MB — PNG, WebP, SVG, PDF, ZIP, Markdown, or binary)
          </label>
          <div className="mt-1.5 flex flex-col sm:flex-row sm:items-center gap-3 rounded-[var(--radius-control)] border border-dashed border-[var(--line)] bg-[var(--bg)] p-4">
            <input
              ref={fileInputRef}
              id="deliverable-file"
              type="file"
              onChange={handleFileChange}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-[15px] font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <FileUp className="h-4 w-4" aria-hidden="true" />
              <span>{file ? "Replace file" : "Choose deliverable"}</span>
            </button>
            <div className="text-[14px] text-[var(--text-muted)] break-all">
              {file ? (
                <span>
                  <strong className="font-medium text-[var(--text)]">{file.name}</strong>{" "}
                  <span className="font-mono text-xs">
                    ({formatFileSize(file.size)}, {file.type || "binary"})
                  </span>
                </span>
              ) : (
                <span>Images get an automatic diagonal watermark preview; ZIP files display a client-parsed file tree.</span>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="deliverable-title" className="block text-[14px] font-medium text-[var(--text)]">
              Deliverable title
            </label>
            <input
              id="deliverable-title"
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Kora Treasury Logo Pack v2"
              className="mt-1.5 block min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[16px] text-[var(--text)] placeholder:text-[var(--text-muted)]/60"
            />
          </div>

          <div>
            <label htmlFor="creator-name" className="block text-[14px] font-medium text-[var(--text)]">
              Creator or studio name
            </label>
            <input
              id="creator-name"
              type="text"
              maxLength={80}
              value={creatorName}
              onChange={(e) => setCreatorName(e.target.value)}
              placeholder="e.g. Ada Okafor Studio"
              className="mt-1.5 block min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[16px] text-[var(--text)] placeholder:text-[var(--text-muted)]/60"
            />
          </div>
        </div>

        <div>
          <label htmlFor="deliverable-desc" className="block text-[14px] font-medium text-[var(--text)]">
            Client manifest note (visible before payment)
          </label>
          <textarea
            id="deliverable-desc"
            rows={2}
            maxLength={600}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe included files, license scope, or revision reference."
            className="mt-1.5 block w-full rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-[16px] text-[var(--text)] placeholder:text-[var(--text-muted)]/60"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="amount-ckb" className="block text-[14px] font-medium text-[var(--text)]">
              Escrow price in CKB
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                id="amount-ckb"
                type="text"
                inputMode="decimal"
                required
                value={amountCkb}
                onChange={(e) => setAmountCkb(e.target.value)}
                placeholder="120"
                className="block min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 font-mono text-[16px] tabular-nums text-[var(--text)]"
              />
              <span className="shrink-0 font-mono text-xs text-[var(--text-muted)]">
                ≈ {formatCkbApproxUsd(amountCkb)}
              </span>
            </div>
          </div>

          <div>
            <label htmlFor="expiry-select" className="block text-[14px] font-medium text-[var(--text)]">
              Invoice acceptance window
            </label>
            <select
              id="expiry-select"
              value={expirySeconds}
              onChange={(e) => setExpirySeconds(e.target.value)}
              className="mt-1.5 block min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[16px] text-[var(--text)]"
            >
              <option value="3600">1 hour (3,600s)</option>
              <option value="21600">6 hours (21,600s)</option>
              <option value="86400">24 hours (86,400s)</option>
            </select>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[var(--radius-control)] border border-[var(--danger)] bg-[var(--surface)] px-4 py-3 text-[15px] text-[var(--danger)]"
          >
            {error}
          </div>
        )}

        {stage && (
          <div
            aria-live="polite"
            className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface-subtle)] px-4 py-3 font-mono text-xs text-[var(--text)]"
          >
            {stage}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] min-w-[230px] items-center justify-center gap-2 rounded-[var(--radius-control)] bg-[var(--accent)] px-6 py-2.5 text-[16px] font-medium text-[var(--surface)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? "Sealing & issuing…" : "Encrypt & Issue Hold Invoice"}</span>
          </button>
          <p className="text-[13px] text-[var(--text-muted)]">
            Recovery key stays in this browser; download <code className="font-mono">.latchkey</code> on the next screen.
          </p>
        </div>
      </form>
    </section>
  );
}
