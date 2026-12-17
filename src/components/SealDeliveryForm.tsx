"use client";

import { Eye, FileUp, Lock, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type DragEvent, type FormEvent, useEffect, useRef, useState } from "react";
import { saveCreatorKey } from "@/lib/crypto/browser-keys";
import { bytesToBase64, generateDeliveryCredentials, sealFile } from "@/lib/crypto/vault";
import { createWatermarkedPreview } from "@/lib/crypto/watermark";
import { inspectZipEntries } from "@/lib/crypto/zip-inspect";
import { ckbToShannons, formatCkbApproxUsd } from "@/lib/fiber/hex";
import { IsoHandlingMarks } from "./IsoHandlingMarks";
import { VoucherBarcode } from "./VoucherBarcode";

const MAX_BYTES = 2_621_440; // 2.5 MiB

const EXPIRY_OPTIONS = [
  { value: "3600", short: "1h", full: "1 hour" },
  { value: "21600", short: "6h", full: "6 hours" },
  { value: "86400", short: "24h", full: "24 hours" },
] as const;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SealDeliveryForm() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [creatorName, setCreatorName] = useState("");
  const [description, setDescription] = useState("");
  const [amountCkb, setAmountCkb] = useState("120");
  const [expirySeconds, setExpirySeconds] = useState<string>("3600");
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) {
      setLocalPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setLocalPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function applySelectedFile(selected: File | null) {
    setError(null);
    if (!selected) {
      setFile(null);
      return;
    }
    if (selected.size === 0) {
      setError("This file is empty. Please choose a file with content.");
      setFile(null);
      return;
    }
    if (selected.size > MAX_BYTES) {
      setError(
        `This file is ${formatFileSize(selected.size)}. Uploads are currently capped at 2.5 MB for fast browser sealing.`,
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

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    applySelectedFile(event.target.files?.[0] ?? null);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
    applySelectedFile(event.dataTransfer.files?.[0] ?? null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!file) {
      setError("Please attach a file first.");
      return;
    }
    if (!title.trim()) {
      setError("Give this delivery a clear title so your client knows what they are paying for.");
      return;
    }
    try {
      ckbToShannons(amountCkb);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enter a valid CKB price.");
      return;
    }

    setSubmitting(true);
    try {
      setStage("Creating your private unlock key in this browser…");
      const creds = await generateDeliveryCredentials();

      setStage("Reading file and checking archive contents…");
      const plaintext = new Uint8Array(await file.arrayBuffer());
      const zipEntries =
        file.name.toLowerCase().endsWith(".zip") || file.type === "application/zip"
          ? inspectZipEntries(plaintext)
          : undefined;

      setStage("Sealing your file privately in your browser (AES-256-GCM)…");
      const sealed = await sealFile({
        deliveryId: creds.deliveryId,
        preimage: creds.preimage,
        paymentHash: creds.paymentHash,
        plaintext,
      });

      setStage("Creating a safe watermarked preview…");
      const preview = await createWatermarkedPreview(file, creds.paymentHash);

      setStage("Creating your private link and Fiber hold invoice…");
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
        throw new Error(json.error || "Could not create your payment link");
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
      setError(err instanceof Error ? err.message : "Could not seal file");
      setStage(null);
      setSubmitting(false);
    }
  }

  const displayTitle = title.trim() || "Untitled Client File";
  const displayCreator = creatorName.trim() || "Your Name or Studio";
  const parsedPreviewAmount = Number.parseFloat(amountCkb.trim());
  const displayAmount =
    Number.isFinite(parsedPreviewAmount) && parsedPreviewAmount > 0 ? amountCkb.trim() : "0";
  const activeExpiry =
    EXPIRY_OPTIONS.find((opt) => opt.value === expirySeconds) ?? EXPIRY_OPTIONS[0];

  return (
    <section aria-labelledby="seal-heading" className="airy-card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--line)] px-6 sm:px-8 py-6">
        <div>
          <h2
            id="seal-heading"
            className="font-serif text-[30px] sm:text-[34px] font-normal leading-[1.1] tracking-[-0.025em]"
          >
            Seal <span className="italic">your file.</span>
          </h2>
          <p className="mt-1.5 text-[15px] text-[var(--text-muted)] max-w-[58ch]">
            Your file is sealed right inside your browser before uploading. Only the sealed version
            and watermarked preview ever leave your device.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--settled)]/30 bg-[var(--settled-surface)] px-3.5 py-1.5 font-mono text-[12px] font-medium text-[var(--settled)]">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>Sealed on your device</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--line)]">
          {/* Left 7 cols: Form Inputs */}
          <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
            <div>
              <label
                htmlFor="deliverable-file"
                className="block text-[14px] font-medium text-[var(--text)]"
              >
                Choose your finished file (up to 2.5 MB — images, PDF, ZIP, docs, or any file)
              </label>
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`mt-2 flex flex-col sm:flex-row sm:items-center gap-3 rounded-[14px] border border-dashed p-4 transition-colors ${
                  dragActive
                    ? "border-[var(--held)] bg-[var(--held-surface)]/70"
                    : "border-[var(--line-strong)] bg-[var(--bg)]"
                }`}
              >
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
                  className="airy-pill-secondary inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 px-4 py-2 text-[14px] font-medium"
                >
                  <FileUp className="h-4 w-4" aria-hidden="true" />
                  <span>{file ? "Change file" : "Choose file"}</span>
                </button>
                <div className="text-[14px] text-[var(--text-muted)]">
                  {file ? (
                    <span>
                      <strong className="font-medium text-[var(--text)] break-all">{file.name}</strong>{" "}
                      <span className="font-mono text-xs">
                        ({formatFileSize(file.size)}, {file.type || "file"})
                      </span>
                    </span>
                  ) : (
                    <span>
                      Images automatically get a watermarked preview; ZIP folders show a list of
                      included files.
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="deliverable-title"
                  className="block text-[14px] font-medium text-[var(--text)]"
                >
                  Project title
                </label>
                <input
                  id="deliverable-title"
                  type="text"
                  required
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Kora Logo Pack (Final)"
                  className="mt-1.5 block h-[44px] w-full rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 text-[15px] text-[var(--text)] placeholder:text-[var(--text-muted)]/60"
                />
              </div>

              <div>
                <label
                  htmlFor="creator-name"
                  className="block text-[14px] font-medium text-[var(--text)]"
                >
                  Your name or studio
                </label>
                <input
                  id="creator-name"
                  type="text"
                  maxLength={80}
                  value={creatorName}
                  onChange={(e) => setCreatorName(e.target.value)}
                  placeholder="e.g. Ada Okafor Studio"
                  className="mt-1.5 block h-[44px] w-full rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 text-[15px] text-[var(--text)] placeholder:text-[var(--text-muted)]/60"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="deliverable-desc"
                className="block text-[14px] font-medium text-[var(--text)]"
              >
                Note for your client (shown before they pay)
              </label>
              <textarea
                id="deliverable-desc"
                rows={2}
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell your client what is inside or add a quick note about the final delivery."
                className="mt-1.5 block w-full rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] text-[var(--text)] placeholder:text-[var(--text-muted)]/60"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label
                  htmlFor="amount-ckb"
                  className="block text-[14px] font-medium text-[var(--text)]"
                >
                  Price in CKB
                </label>
                <div className="mt-1.5 flex items-center gap-2.5">
                  <input
                    id="amount-ckb"
                    type="text"
                    inputMode="decimal"
                    required
                    value={amountCkb}
                    onChange={(e) => setAmountCkb(e.target.value)}
                    placeholder="120"
                    className="block h-[44px] w-full rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 font-mono text-[15px] tabular-nums text-[var(--text)]"
                  />
                  <span className="shrink-0 font-mono text-xs text-[var(--text-muted)]">
                    ≈ {formatCkbApproxUsd(amountCkb)}
                  </span>
                </div>
              </div>

              {/* Clean 3-way payment window switch */}
              <div>
                <span
                  id="expiry-group-label"
                  className="block text-[14px] font-medium text-[var(--text)]"
                >
                  How long your client has to pay
                </span>
                <div
                  role="group"
                  aria-labelledby="expiry-group-label"
                  className="mt-1.5 grid h-[44px] grid-cols-3 rounded-full border border-[var(--line-strong)] bg-[var(--surface-subtle)] p-1 gap-1"
                >
                  {EXPIRY_OPTIONS.map((opt) => {
                    const selected = expirySeconds === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setExpirySeconds(opt.value)}
                        className={`rounded-full font-mono text-[12px] font-medium ${
                          selected
                            ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                            : "text-[var(--text-muted)] hover:text-[var(--text)]"
                        }`}
                      >
                        {opt.full}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-[12px] border border-[var(--danger)]/40 bg-[var(--danger-surface)] px-4 py-3 text-[14px] text-[var(--danger)]"
              >
                {error}
              </div>
            )}

            {stage && (
              <div
                aria-live="polite"
                className="rounded-[12px] bg-[var(--obsidian)] px-4 py-3 font-mono text-xs text-[var(--obsidian-text)]"
              >
                {stage}
              </div>
            )}
          </div>

          {/* Right 5 cols: Floating Live Client Preview */}
          <aside
            aria-label="Live client preview"
            className="lg:col-span-5 bg-[var(--bg)]/60 p-6 sm:p-8 flex flex-col justify-between gap-5"
          >
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2 font-mono text-[12px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text)]">
                  <Eye className="h-4 w-4 text-[var(--held)]" aria-hidden="true" />
                  <span>What your client sees</span>
                </span>
                <span className="text-[var(--text-muted)]">Live preview</span>
              </div>

              <div className="airy-float overflow-hidden">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3 font-mono text-[12px]">
                  <span className="text-[var(--text-muted)]">Sealed Preview</span>
                  <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 font-medium tabular-nums text-[var(--accent-ink)]">
                    {displayAmount} CKB
                  </span>
                </div>

                <div className="px-4 pt-4">
                  <div className="flex h-32 items-center justify-center overflow-hidden rounded-[12px] bg-[var(--obsidian)]">
                    {localPreviewUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={localPreviewUrl}
                        alt="Local draft preview"
                        className="h-full w-full object-cover opacity-90"
                      />
                    ) : (
                      <div className="px-4 text-center font-mono text-[12px] text-[var(--obsidian-muted)]">
                        {file
                          ? `${file.name} (${formatFileSize(file.size)})`
                          : "Attach a file to preview what your buyer sees"}
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-4 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="font-serif text-[21px] font-normal leading-[1.18] text-[var(--text)] break-words">
                        {displayTitle}
                      </p>
                      <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
                        Sent by{" "}
                        <span className="font-medium text-[var(--text)]">{displayCreator}</span>
                      </p>
                    </div>
                    <div className="shrink-0">
                      <IsoHandlingMarks compact />
                    </div>
                  </div>
                  {description.trim() && (
                    <p className="text-[13px] text-[var(--text-muted)] line-clamp-2">
                      {description.trim()}
                    </p>
                  )}
                </div>

                <div className="voucher-tear bg-[var(--bg)]/70 px-4 py-3 flex items-center justify-between gap-3">
                  <div className="font-mono text-[12px] tabular-nums text-[var(--text)]">
                    <div className="font-medium">{displayAmount} CKB</div>
                    <div className="text-[var(--text-muted)]">{activeExpiry.full} to pay</div>
                  </div>
                  <div className="w-[120px] text-[var(--text)] opacity-75">
                    <VoucherBarcode seed={`${displayTitle}:${displayAmount}`} compact />
                  </div>
                </div>
              </div>
            </div>

            <p className="text-[13px] text-[var(--text-muted)]">
              Your unlock key stays saved in this browser. You can also download a{" "}
              <code className="font-mono text-xs text-[var(--text)]">.latchkey</code> backup right
              after creating the link.
            </p>
          </aside>
        </div>

        {/* Bottom 3-Slot Summary & Action Bar */}
        <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[var(--line)] border-t border-[var(--line)] bg-[var(--bg)]/70">
          <div className="md:col-span-4 px-6 py-4 flex flex-col justify-center">
            <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Selected file
            </span>
            <span className="mt-0.5 truncate font-mono text-[13px] font-medium text-[var(--text)]">
              {file ? `${file.name} (${formatFileSize(file.size)})` : "No file selected yet"}
            </span>
          </div>

          <div className="md:col-span-4 px-6 py-4 flex flex-col justify-center">
            <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Payment terms
            </span>
            <span className="mt-0.5 font-mono text-[13px] font-medium tabular-nums text-[var(--text)]">
              {displayAmount} CKB (≈ {formatCkbApproxUsd(amountCkb)}) — {activeExpiry.short} window
            </span>
          </div>

          <div className="md:col-span-4 px-6 py-4 flex items-center md:justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="airy-pill-primary inline-flex min-h-[44px] w-full md:w-auto items-center justify-center gap-2 px-6 py-2.5 text-[14px] font-medium disabled:opacity-60"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? "Sealing file…" : "Seal File & Create Link"}</span>
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
