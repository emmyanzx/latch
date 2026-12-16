"use client";

import { ArrowRight, FileCode2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveCreatorKey } from "@/lib/crypto/browser-keys";
import { bytesToBase64, generateDeliveryCredentials, sealFile } from "@/lib/crypto/vault";
import { createWatermarkedPreview } from "@/lib/crypto/watermark";
import { ProofStamp } from "./ProofStamp";

export interface SampleBenchItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  creatorName: string;
  filename: string;
  mimeType: string;
  fileSizeBytes: number;
  amountCkb: string;
  hasPreviewImage: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function SampleDeliveriesBench({
  items,
  mode,
}: {
  items: SampleBenchItem[];
  mode: "live" | "sandbox";
}) {
  const router = useRouter();
  const [launchingSlug, setLaunchingSlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function launchFreshLiveCopy(item: SampleBenchItem) {
    setError(null);
    setLaunchingSlug(item.slug);
    try {
      const assetRes = await fetch(`/api/demo-assets/${item.slug}`, { cache: "no-store" });
      if (!assetRes.ok) throw new Error("Could not load bundled sample asset");
      const rawBytes = new Uint8Array(await assetRes.arrayBuffer());
      const creds = await generateDeliveryCredentials();
      const sealed = await sealFile({
        deliveryId: creds.deliveryId,
        preimage: creds.preimage,
        paymentHash: creds.paymentHash,
        plaintext: rawBytes,
      });

      const fileObj = new File([rawBytes], item.filename, { type: item.mimeType });
      const preview = await createWatermarkedPreview(fileObj, creds.paymentHash);

      const postRes = await fetch("/api/deliveries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliveryId: creds.deliveryId,
          title: item.title,
          description: item.description,
          creatorName: item.creatorName,
          filename: item.filename,
          mimeType: item.mimeType,
          fileSizeBytes: rawBytes.byteLength,
          amountCkb: item.amountCkb,
          expirySeconds: 3600,
          paymentHash: creds.paymentHash,
          cancelTokenHash: creds.cancelTokenHash,
          plaintextSha256: sealed.plaintextSha256,
          ivBase64: sealed.ivBase64,
          ciphertextBase64: bytesToBase64(sealed.ciphertext),
          previewBase64: preview?.previewBase64,
          previewMimeType: preview?.mimeType,
        }),
      });
      const json = (await postRes.json()) as { delivery?: { id: string }; error?: string };
      if (!postRes.ok || !json.delivery) {
        throw new Error(json.error || "Live Fiber node rejected new_invoice");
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
      setError(err instanceof Error ? err.message : "Could not launch live sample");
      setLaunchingSlug(null);
    }
  }

  const featured = items[0];
  const secondary = items.slice(1);

  return (
    <section aria-labelledby="samples-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="samples-heading" className="font-serif text-[28px] font-medium leading-[1.15]">
            Ready-to-test sample deliveries
          </h2>
          <p className="mt-1 text-[16px] text-[var(--text-muted)] max-w-[62ch]">
            {mode === "sandbox"
              ? "Each sample is encrypted with real AES-256-GCM and isolated to your browser session so you can test Hold Invoice locking, settlement decryption, and instant cancellation."
              : "Connected to a live Fiber node. Pick any sample below to encrypt a fresh local copy with a brand-new preimage and issue a real Testnet Hold Invoice."}
          </p>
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

      {/* Asymmetric 2+1 Editorial Grid (not 3 identical cards) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {featured && (
          <article className="lg:col-span-7 flex flex-col justify-between rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
            <div>
              {featured.hasPreviewImage && (
                <div className="border-b border-[var(--line)] bg-[var(--surface-subtle)] aspect-[16/10] w-full overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/deliveries/${featured.id}/preview`}
                    alt={`Watermarked preview of ${featured.title}`}
                    width={1200}
                    height={825}
                    className="h-full w-full object-cover"
                  />
                </div>
              )}
              <div className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ProofStamp label={`${featured.amountCkb} CKB ESCROW`} tone="accent" />
                  <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                    {featured.filename} ({formatBytes(featured.fileSizeBytes)})
                  </span>
                </div>
                <h3 className="mt-3 font-serif text-[24px] font-medium leading-[1.2]">
                  {featured.title}
                </h3>
                <p className="mt-2 text-[15px] text-[var(--text-muted)]">
                  {featured.description}
                </p>
                <p className="mt-3 text-[14px] text-[var(--text-muted)]">
                  Dispatched by <span className="text-[var(--text)]">{featured.creatorName}</span>
                </p>
              </div>
            </div>

            <div className="border-t border-[var(--line)] bg-[var(--bg)] px-6 py-4">
              {mode === "sandbox" ? (
                <Link
                  href={`/d/${featured.id}`}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] bg-[var(--accent)] px-5 py-2 text-[15px] font-medium text-[var(--surface)] no-underline hover:bg-[var(--accent-hover)]"
                >
                  <span>Open Escrow Vault</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={launchingSlug !== null}
                  onClick={() => launchFreshLiveCopy(featured)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] bg-[var(--accent)] px-5 py-2 text-[15px] font-medium text-[var(--surface)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
                >
                  <span>
                    {launchingSlug === featured.slug
                      ? "Encrypting & issuing on live node…"
                      : "Seal Sample on Live Fiber"}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </article>
        )}

        <div className="lg:col-span-5 flex flex-col gap-5">
          {secondary.map((item) => (
            <article
              key={item.id}
              className="flex flex-1 flex-col justify-between rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] overflow-hidden"
            >
              <div className="p-5">
                <div className="flex items-start gap-4">
                  {item.hasPreviewImage ? (
                    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface-subtle)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/deliveries/${item.id}/preview`}
                        alt={`Watermarked preview of ${item.title}`}
                        width={240}
                        height={180}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : (
                    <div
                      aria-hidden="true"
                      className="flex h-20 w-24 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                    >
                      <FileCode2 className="h-7 w-7" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-[var(--text)] tabular-nums">
                        {item.amountCkb} CKB
                      </span>
                      <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                        {formatBytes(item.fileSizeBytes)}
                      </span>
                    </div>
                    <h3 className="mt-1 font-serif text-[20px] font-medium leading-[1.2]">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-[14px] text-[var(--text-muted)] line-clamp-2">
                      {item.description}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] bg-[var(--bg)] px-5 py-3">
                <span className="truncate font-mono text-xs text-[var(--text-muted)]">
                  {item.filename}
                </span>
                {mode === "sandbox" ? (
                  <Link
                    href={`/d/${item.id}`}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[14px] font-medium text-[var(--text)] no-underline hover:bg-[var(--surface-subtle)]"
                  >
                    <span>Open vault</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={launchingSlug !== null}
                    onClick={() => launchFreshLiveCopy(item)}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[14px] font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)] disabled:opacity-60"
                  >
                    <span>
                      {launchingSlug === item.slug ? "Sealing…" : "Seal on Live Fiber"}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

