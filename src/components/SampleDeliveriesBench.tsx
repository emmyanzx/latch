"use client";

import { ArrowRight, FileCode2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveCreatorKey } from "@/lib/crypto/browser-keys";
import { bytesToBase64, generateDeliveryCredentials, sealFile } from "@/lib/crypto/vault";
import { createWatermarkedPreview } from "@/lib/crypto/watermark";
import { IsoHandlingMarks } from "./IsoHandlingMarks";
import { VoucherBarcode } from "./VoucherBarcode";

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
        throw new Error(json.error || "Live Fiber node could not create the payment hold");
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
      setError(err instanceof Error ? err.message : "Could not start live sample");
      setLaunchingSlug(null);
    }
  }

  const featured = items[0];
  const secondary = items.slice(1);

  return (
    <section aria-labelledby="samples-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="samples-heading"
            className="font-serif text-[28px] sm:text-[32px] font-normal leading-[1.1] tracking-[-0.025em]"
          >
            Try a sample delivery <span className="italic">right now.</span>
          </h2>
          <p className="mt-1 text-[15px] text-[var(--text-muted)] max-w-[62ch]">
            {mode === "sandbox"
              ? "Pick any sample below to walk through the full flow—preview the sealed file, hold a test payment, and watch the clean original unlock in your browser."
              : "Connected to live Nervos Fiber nodes. Pick any sample below to seal a fresh copy in your browser and run a real Testnet payment swap."}
          </p>
        </div>
        <span className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1 font-mono text-[12px] text-[var(--text-muted)]">
          {items.length} ready samples
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[14px] border border-[var(--danger)]/40 bg-[var(--danger-surface)] px-4 py-3 text-[15px] text-[var(--danger)]"
        >
          {error}
        </div>
      )}

      {/* Asymmetric Gallery Sample Grid (7 + 5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {featured && (
          <article className="lg:col-span-7 airy-card overflow-hidden flex flex-col justify-between">
            <div>
              {/* Top Action Header — Primary CTA visible immediately without scrolling */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--line)]">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[var(--chip-warm-bg)] px-2.5 py-0.5 font-mono text-[12px] font-medium text-[var(--chip-warm)]">
                    Featured Sample
                  </span>
                  <span className="font-mono text-[12px] text-[var(--text-muted)]">#LCH-8014</span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-full bg-[var(--surface-subtle)] px-3 py-1 font-mono text-[13px] font-medium tabular-nums text-[var(--text)]">
                    {featured.amountCkb} CKB
                  </span>
                  {mode === "sandbox" ? (
                    <Link
                      href={`/d/${featured.id}`}
                      className="airy-pill-primary inline-flex min-h-[38px] items-center gap-1.5 px-4 py-1.5 text-[13px] font-medium no-underline"
                    >
                      <span>Try This Sample</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={launchingSlug !== null}
                      onClick={() => launchFreshLiveCopy(featured)}
                      className="airy-pill-primary inline-flex min-h-[38px] items-center gap-1.5 px-4 py-1.5 text-[13px] font-medium disabled:opacity-60"
                    >
                      <span>
                        {launchingSlug === featured.slug
                          ? "Sealing on Fiber…"
                          : "Run Live Sample"}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Compact Framed Gallery Preview Stage */}
              {featured.hasPreviewImage && (
                <div className="px-5 pt-4">
                  <div className="overflow-hidden rounded-[14px] border border-[var(--line)] bg-[var(--obsidian)] p-2">
                    <div className="h-[175px] sm:h-[200px] w-full overflow-hidden rounded-[10px]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/deliveries/${featured.id}/preview`}
                        alt={`Watermarked preview of ${featured.title}`}
                        width={1200}
                        height={825}
                        className="h-full w-full object-cover object-top"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Details */}
              <div className="p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-serif text-[23px] font-normal leading-[1.15] tracking-[-0.02em]">
                      {featured.title}
                    </h3>
                    <p className="mt-1 text-[14px] text-[var(--text-muted)] line-clamp-2">
                      {featured.description}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <IsoHandlingMarks compact />
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Ticket Footer */}
            <div className="voucher-tear bg-[var(--bg)]/70 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 font-mono text-[12px] text-[var(--text-muted)]">
                <span className="text-[var(--text)]">{featured.creatorName}</span>
                {" · "}
                <span className="tabular-nums">
                  {featured.filename} ({formatBytes(featured.fileSizeBytes)})
                </span>
              </div>

              <div className="hidden sm:block text-[var(--text)] opacity-75">
                <VoucherBarcode seed={featured.id} compact />
              </div>
            </div>
          </article>
        )}

        {/* Right 5 Cols: Secondary Samples */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {secondary.map((item, idx) => (
            <article
              key={item.id}
              className="airy-card overflow-hidden flex flex-1 flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-5 py-2.5 font-mono text-[12px]">
                  <span className="text-[var(--text-muted)]">Sample #LCH-80{15 + idx}</span>
                  <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 font-medium tabular-nums text-[var(--text)]">
                    {item.amountCkb} CKB
                  </span>
                </div>

                <div className="p-4">
                  <div className="flex items-start gap-3.5">
                    {item.hasPreviewImage ? (
                      <div className="h-20 w-24 shrink-0 overflow-hidden rounded-[12px] border border-[var(--line)] bg-[var(--obsidian)] p-1">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/api/deliveries/${item.id}/preview`}
                          alt={`Watermarked preview of ${item.title}`}
                          width={240}
                          height={180}
                          className="h-full w-full rounded-[8px] object-cover"
                        />
                      </div>
                    ) : (
                      <div
                        aria-hidden="true"
                        className="flex h-20 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-[12px] border border-[var(--line)] bg-[var(--obsidian)] text-[var(--obsidian-text)]"
                      >
                        <FileCode2 className="h-5 w-5 text-[var(--held-bright)]" />
                        <span className="font-mono text-[10px] text-[var(--obsidian-muted)]">
                          SEALED
                        </span>
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <h3 className="font-serif text-[20px] font-normal leading-[1.15]">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-[13px] text-[var(--text-muted)] line-clamp-2">
                        {item.description}
                      </p>
                      <p className="mt-1.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                        {item.creatorName} — {formatBytes(item.fileSizeBytes)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="voucher-tear flex items-center justify-between gap-3 bg-[var(--bg)]/70 px-5 py-3">
                <span className="truncate font-mono text-xs text-[var(--text-muted)]">
                  {item.filename}
                </span>
                {mode === "sandbox" ? (
                  <Link
                    href={`/d/${item.id}`}
                    className="airy-pill-secondary inline-flex min-h-[40px] shrink-0 items-center gap-1.5 px-4 py-1.5 text-[14px] font-medium no-underline"
                  >
                    <span>Try sample</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={launchingSlug !== null}
                    onClick={() => launchFreshLiveCopy(item)}
                    className="airy-pill-secondary inline-flex min-h-[40px] shrink-0 items-center gap-1.5 px-4 py-1.5 text-[14px] font-medium disabled:opacity-60"
                  >
                    <span>{launchingSlug === item.slug ? "Sealing…" : "Run live"}</span>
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
