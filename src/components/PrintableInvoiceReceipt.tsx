"use client";

import { formatCkbApproxUsd, shannonsToCkb } from "@/lib/fiber/hex";
import type { CkbInvoiceStatus, PaymentStateResult } from "@/lib/fiber/types";
import type { DeliveryRecord } from "@/lib/store/types";
import { VoucherBarcode } from "./VoucherBarcode";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatIsoDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function PrintableInvoiceReceipt({
  delivery,
  status,
  mode,
  paidFromLabel,
  paymentState,
  preimage,
  qrDataUrl,
}: {
  delivery: DeliveryRecord;
  status: CkbInvoiceStatus;
  mode: "live" | "sandbox";
  paidFromLabel: string;
  paymentState: PaymentStateResult | null;
  preimage: string | null;
  qrDataUrl: string | null;
}) {
  const isPaid = status === "Paid";
  const isHeld = status === "Received";
  const isVoid = status === "Cancelled" || status === "Expired";

  const docTitle = isPaid
    ? "Paid & Verified Receipt"
    : isHeld
      ? "Payment Held Receipt"
      : isVoid
        ? status === "Cancelled"
          ? "Cancelled & Refunded Receipt"
          : "Expired Payment Invoice"
        : "Payment Invoice";

  const stampLabel = isPaid
    ? "PAID · VERIFIED"
    : isHeld
      ? "FUNDS HELD IN HTLC"
      : isVoid
        ? status === "Cancelled"
          ? "REFUNDED"
          : "EXPIRED"
        : "AWAITING PAYMENT";

  const stampColor = isPaid
    ? "#059669"
    : isHeld
      ? "#2563EB"
      : isVoid
        ? "#DC2626"
        : "#111317";

  const feeCkb = paymentState ? shannonsToCkb(paymentState.feeShannons) : "0";
  const expiryHours = Math.max(1, Math.round(delivery.expirySeconds / 3600));

  return (
    <article
      aria-label={docTitle}
      className="hidden print:block mx-auto max-w-[780px] bg-white text-[#111317] p-2 space-y-6"
    >
      {/* Masthead */}
      <header className="flex items-start justify-between gap-6 border-b-2 border-[#111317] pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#2563EB] font-mono text-[11px] font-semibold text-white">
              L
            </span>
            <span className="font-serif text-[24px] font-medium tracking-[-0.02em] text-[#111317]">
              Latch
            </span>
          </div>
          <h1 className="pt-2 font-serif text-[30px] font-normal leading-tight text-[#111317]">
            {docTitle}
          </h1>
          <p className="font-mono text-[11px] text-[#5C6470]">
            Ref: {delivery.id.toUpperCase()} · Issued {formatIsoDate(delivery.createdAtIso)}
          </p>
        </div>

        <div className="text-right space-y-2">
          <span
            className="inline-block rounded-full border-2 px-3.5 py-1 font-mono text-[11px] font-semibold tracking-[0.06em]"
            style={{ borderColor: stampColor, color: stampColor }}
          >
            {stampLabel}
          </span>
          <p className="font-mono text-[11px] text-[#5C6470]">
            Nervos Fiber v0.10.1 ({mode === "live" ? `Live ${delivery.currency}` : "Demo Sandbox"})
          </p>
        </div>
      </header>

      {/* Parties & File Metadata */}
      <section className="grid grid-cols-2 gap-6 border-b border-[#E3E7EE] pb-5 text-[13px]">
        <div className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#5C6470]">
            Issued By (Creator)
          </p>
          <p className="text-[15px] font-semibold text-[#111317]">{delivery.creatorName}</p>
          <p className="text-[#5C6470]">
            Zero-custody file handoff · Direct Fiber channel settlement
          </p>
        </div>

        <div className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#5C6470]">
            {isPaid || isHeld ? "Payment Source" : "Payment Terms"}
          </p>
          <p className="text-[15px] font-semibold text-[#111317]">
            {isPaid || isHeld ? paidFromLabel : `Payable within ${expiryHours} ${expiryHours === 1 ? "hour" : "hours"}`}
          </p>
          <p className="text-[#5C6470]">
            Auto-refund HTLC window: {Math.round(delivery.finalExpiryDeltaMs / 3_600_000)} hours
          </p>
        </div>
      </section>

      {/* Itemized Deliverable Table */}
      <section className="space-y-3">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-[#CBD3DF] font-mono text-[11px] uppercase tracking-[0.04em] text-[#5C6470]">
              <th className="py-2.5 pr-4">Deliverable</th>
              <th className="py-2.5 px-3">File Details</th>
              <th className="py-2.5 pl-4 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E3E7EE]">
            <tr>
              <td className="py-3.5 pr-4 align-top">
                <div className="font-semibold text-[14px] text-[#111317]">{delivery.title}</div>
                {delivery.description && (
                  <p className="mt-1 text-[12px] text-[#5C6470] max-w-[44ch]">
                    {delivery.description}
                  </p>
                )}
              </td>
              <td className="py-3.5 px-3 align-top font-mono text-[11px] text-[#5C6470]">
                <div className="text-[#111317] font-medium">{delivery.filename}</div>
                <div>
                  {delivery.mimeType} · {formatBytes(delivery.fileSizeBytes)}
                </div>
              </td>
              <td className="py-3.5 pl-4 align-top text-right font-mono tabular-nums">
                <div className="text-[15px] font-semibold text-[#111317]">
                  {delivery.amountCkb} CKB
                </div>
                <div className="text-[11px] text-[#5C6470]">
                  ≈ {formatCkbApproxUsd(delivery.amountCkb)}
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Totals */}
        <div className="ml-auto max-w-[300px] space-y-1.5 border-t border-[#CBD3DF] pt-3 text-[13px]">
          <div className="flex justify-between">
            <span className="text-[#5C6470]">Platform / middleman fee</span>
            <span className="font-mono tabular-nums text-[#111317]">0 CKB</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#5C6470]">Fiber network fee</span>
            <span className="font-mono tabular-nums text-[#111317]">{feeCkb} CKB</span>
          </div>
          <div className="flex justify-between border-t border-[#111317] pt-2 text-[15px] font-semibold">
            <span>{isPaid ? "Total Paid" : "Total Due"}</span>
            <span className="font-mono tabular-nums">
              {delivery.amountCkb} CKB (≈ {formatCkbApproxUsd(delivery.amountCkb)})
            </span>
          </div>
          <p className="text-right font-mono text-[10px] text-[#5C6470] tabular-nums">
            {BigInt(delivery.amountShannons).toLocaleString()} shannons
          </p>
        </div>
      </section>

      {/* Unpaid QR / Invoice Box */}
      {status === "Open" && (
        <section className="flex items-center gap-5 rounded-[14px] border border-[#CBD3DF] bg-[#F8F9FB] p-4">
          {qrDataUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={qrDataUrl}
              alt="Fiber payment QR code"
              width={112}
              height={112}
              className="h-[112px] w-[112px] shrink-0 rounded-[8px] border border-[#E3E7EE] bg-white p-1"
            />
          )}
          <div className="min-w-0 space-y-1.5">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.04em] text-[#111317]">
              Nervos Fiber Hold Invoice ({delivery.currency})
            </p>
            <p className="font-mono text-[10px] text-[#111317] break-all leading-relaxed">
              {delivery.invoiceAddress}
            </p>
            <p className="text-[11px] text-[#5C6470]">
              Funds are held safely on Fiber until the creator releases the unlock key, or refund
              automatically on expiry.
            </p>
          </div>
        </section>
      )}

      {/* Cryptographic Proof Block */}
      <section className="rounded-[14px] border border-[#CBD3DF] bg-[#F8F9FB] p-4 space-y-2.5">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-[#111317]">
          Cryptographic Delivery &amp; Settlement Proof
        </p>
        <dl className="grid grid-cols-1 gap-2 font-mono text-[11px]">
          <div>
            <dt className="text-[#5C6470]">Payment Hash (SHA-256)</dt>
            <dd className="text-[#111317] break-all">{delivery.paymentHash}</dd>
          </div>
          <div>
            <dt className="text-[#5C6470]">Original File Fingerprint (SHA-256)</dt>
            <dd className="text-[#111317] break-all">{delivery.plaintextSha256}</dd>
          </div>
          <div>
            <dt className="text-[#5C6470]">Revealed File Unlock Key (Preimage Proof)</dt>
            <dd className="text-[#111317] break-all font-medium">
              {preimage
                ? preimage
                : "Not yet revealed — populated automatically once payment settles."}
            </dd>
          </div>
        </dl>
        <p className="text-[11px] text-[#5C6470] pt-1">
          Verification: Confirming <code className="font-mono text-[#111317]">SHA-256(preimage) === payment_hash</code>{" "}
          proves atomic payment settlement on Nervos Fiber, and matching the decrypted file’s
          SHA-256 confirms zero tampering.
        </p>
      </section>

      {/* Footer + Barcode */}
      <footer className="flex items-end justify-between gap-4 border-t border-[#E3E7EE] pt-4 text-[11px] text-[#5C6470]">
        <div>
          <p className="font-medium text-[#111317]">Generated by Latch — Zero-Custody File Delivery</p>
          <p>Client-side AES-256-GCM encryption · Nervos CKB Fiber Network v0.10.1 Hold Invoices</p>
        </div>
        <div className="shrink-0 text-[#111317]">
          <VoucherBarcode
            seed={`${delivery.id}:${delivery.paymentHash}`}
            label={delivery.id.toUpperCase().slice(0, 18)}
            compact
          />
        </div>
      </footer>
    </article>
  );
}
