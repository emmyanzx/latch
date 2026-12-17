"use client";

import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  KeyRound,
  Lock,
  Printer,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Unlock,
  Upload,
  Wallet,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { type ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  loadCreatorKey,
  recordKnownDeliveryId,
  saveCreatorKey,
} from "@/lib/crypto/browser-keys";
import {
  bytesToBase64,
  generateDeliveryCredentials,
  parseRecoveryKey,
  type RecoveryKeyFile,
  sealFile,
  serializeRecoveryKey,
  type UnsealResult,
  unsealFile,
} from "@/lib/crypto/vault";
import { createWatermarkedPreview } from "@/lib/crypto/watermark";
import { formatCkbApproxUsd, shannonsToCkb } from "@/lib/fiber/hex";
import type {
  CkbInvoiceStatus,
  FiberCapabilities,
  PaymentStateResult,
} from "@/lib/fiber/types";
import type { DeliveryRecord } from "@/lib/store/types";
import { ChannelMeter, type ChannelSnapshot } from "./ChannelMeter";
import { DarkroomProofStage } from "./DarkroomProofStage";
import { HtlcPhaseTrack } from "./HtlcPhaseTrack";
import { IsoHandlingMarks } from "./IsoHandlingMarks";
import { OfflinePreimagePanel } from "./OfflinePreimagePanel";
import { PrintableInvoiceReceipt } from "./PrintableInvoiceReceipt";
import { ProofStamp } from "./ProofStamp";
import { RpcTranscript } from "./RpcTranscript";
import { VoucherBarcode } from "./VoucherBarcode";

interface PayerWalletSummary {
  name: string;
  pubkey?: string;
  rpcUrlLabel: string;
  reachable: boolean;
  mode: "live" | "sandbox";
}

interface DeliveryDetailResponse {
  modeMismatch?: boolean;
  slug?: string;
  recordMode?: "live" | "sandbox";
  recordTitle?: string;
  message?: string;
  capabilities: FiberCapabilities;
  delivery?: DeliveryRecord;
  invoiceStatus?: CkbInvoiceStatus;
  paymentState?: PaymentStateResult | null;
  channelSnapshot?: ChannelSnapshot;
  payerWallet?: PayerWalletSummary | null;
  demoRoleAvailable?: boolean;
  error?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function splitPreimageCells(hex: string | null | undefined): string[] {
  if (!hex) return Array.from({ length: 8 }, () => "••••••••");
  const clean = hex.replace(/^0x/i, "");
  if (clean.length < 64) {
    return Array.from({ length: 8 }, (_, idx) => clean.slice(idx * 8, idx * 8 + 8) || "--------");
  }
  return Array.from({ length: 8 }, (_, idx) => clean.slice(idx * 8, idx * 8 + 8));
}

function downloadUint8Array(bytes: Uint8Array, filename: string, mimeType: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType || "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DeliveryVaultClient({ deliveryId }: { deliveryId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const justCreated = searchParams.get("created") === "1";

  const [data, setData] = useState<DeliveryDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [creatorKey, setCreatorKey] = useState<RecoveryKeyFile | null>(null);
  const [activeRole, setActiveRole] = useState<"client" | "creator">("client");
  const [payMethod, setPayMethod] = useState<"connected" | "external">("connected");
  const [confirmingPay, setConfirmingPay] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  // Client-side decryption state
  const [unsealed, setUnsealed] = useState<UnsealResult | null>(null);
  const [revealedPreimage, setRevealedPreimage] = useState<string | null>(null);
  const [decryptedImageUrl, setDecryptedImageUrl] = useState<string | null>(null);
  const [decryptedText, setDecryptedText] = useState<string | null>(null);
  const [decryptError, setDecryptError] = useState<string | null>(null);
  const [autoDecrypting, setAutoDecrypting] = useState(false);
  const completedAutoPreimageRef = useRef<string | null>(null);
  const keyFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDelivery = useCallback(async () => {
    try {
      const res = await fetch(`/api/deliveries/${deliveryId}`, { cache: "no-store" });
      const json = (await res.json()) as DeliveryDetailResponse;
      if (!res.ok) {
        setError(json.error || "Delivery not found");
        setData(null);
        return;
      }
      setError(null);
      setData(json);
      if (json.delivery && !json.delivery.isDemoSeed) {
        recordKnownDeliveryId(json.delivery.id);
      }
    } catch {
      setError("Could not reach Latch");
    } finally {
      setLoading(false);
    }
  }, [deliveryId]);

  useEffect(() => {
    const local = loadCreatorKey(deliveryId);
    setCreatorKey(local);
    loadDelivery();
  }, [deliveryId, loadDelivery]);

  useEffect(() => {
    if (!data?.delivery) return;
    const awaitingPayerPreimage =
      data.invoiceStatus === "Paid" &&
      data.capabilities.hasPayerNode &&
      !data.paymentState?.paymentPreimage;
    if (
      data.invoiceStatus !== "Open" &&
      data.invoiceStatus !== "Received" &&
      !awaitingPayerPreimage
    ) {
      return;
    }
    const timer = setInterval(() => {
      loadDelivery();
    }, awaitingPayerPreimage ? 1000 : 2500);
    return () => clearInterval(timer);
  }, [
    data?.delivery,
    data?.invoiceStatus,
    data?.capabilities.hasPayerNode,
    data?.paymentState?.paymentPreimage,
    loadDelivery,
  ]);

  useEffect(() => {
    const invoice = data?.delivery?.invoiceAddress;
    if (!invoice) return;
    QRCode.toDataURL(invoice, {
      width: 220,
      margin: 1,
      color: { dark: "#111317", light: "#FFFFFF" },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(null));
  }, [data?.delivery?.invoiceAddress]);

  const applyUnlockedPayload = useCallback(
    (
      result: UnsealResult,
      preimage: string,
      meta: { mimeType: string; filename: string },
    ) => {
      setUnsealed(result);
      setRevealedPreimage(preimage);
      setDecryptError(null);

      if (meta.mimeType.startsWith("image/")) {
        const copy = new Uint8Array(result.plaintext.byteLength);
        copy.set(result.plaintext);
        const blob = new Blob([copy.buffer], { type: meta.mimeType });
        const url = URL.createObjectURL(blob);
        setDecryptedImageUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      } else if (
        meta.mimeType.startsWith("text/") ||
        meta.filename.toLowerCase().endsWith(".md")
      ) {
        setDecryptedText(new TextDecoder().decode(result.plaintext));
      }
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (decryptedImageUrl) URL.revokeObjectURL(decryptedImageUrl);
    };
  }, [decryptedImageUrl]);

  const stableDeliveryId = data?.delivery?.id ?? null;
  const stablePaymentHash = data?.delivery?.paymentHash ?? null;
  const stableIvBase64 = data?.delivery?.ivBase64 ?? null;
  const stablePlaintextSha256 = data?.delivery?.plaintextSha256 ?? null;
  const stableMimeType = data?.delivery?.mimeType ?? "";
  const stableFilename = data?.delivery?.filename ?? "";
  const stableInvoiceStatus = data?.invoiceStatus ?? null;
  const stablePaymentPreimage = data?.paymentState?.paymentPreimage ?? null;

  useEffect(() => {
    if (
      !stableDeliveryId ||
      !stablePaymentHash ||
      !stableIvBase64 ||
      !stablePlaintextSha256 ||
      stableInvoiceStatus !== "Paid" ||
      !stablePaymentPreimage
    ) {
      return;
    }
    if (completedAutoPreimageRef.current === stablePaymentPreimage) return;

    let cancelled = false;
    setAutoDecrypting(true);
    setDecryptError(null);

    (async () => {
      try {
        const cipherRes = await fetch(`/api/deliveries/${stableDeliveryId}/ciphertext`, {
          cache: "no-store",
        });
        if (!cipherRes.ok) throw new Error("Could not fetch the sealed file");
        const cipherBytes = new Uint8Array(await cipherRes.arrayBuffer());

        const result = await unsealFile({
          deliveryId: stableDeliveryId,
          preimage: stablePaymentPreimage,
          paymentHash: stablePaymentHash,
          ivBase64: stableIvBase64,
          ciphertext: cipherBytes,
          expectedPlaintextSha256: stablePlaintextSha256,
        });
        if (!cancelled) {
          completedAutoPreimageRef.current = stablePaymentPreimage;
          applyUnlockedPayload(result, stablePaymentPreimage, {
            mimeType: stableMimeType,
            filename: stableFilename,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setDecryptError(
            err instanceof Error ? err.message : "Could not unlock file in browser",
          );
        }
      } finally {
        if (!cancelled) {
          setAutoDecrypting(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    stableDeliveryId,
    stablePaymentHash,
    stableIvBase64,
    stablePlaintextSha256,
    stableMimeType,
    stableFilename,
    stableInvoiceStatus,
    stablePaymentPreimage,
    applyUnlockedPayload,
  ]);

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  function handleDownloadRecoveryKey() {
    if (!creatorKey) return;
    const json = serializeRecoveryKey(creatorKey);
    const bytes = new TextEncoder().encode(json);
    downloadUint8Array(bytes, `${creatorKey.deliveryId}.latchkey`, "application/json");
  }

  async function handleImportRecoveryKey(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !data?.delivery) return;
    setActionMessage(null);
    try {
      const raw = await file.text();
      const parsed = parseRecoveryKey(raw);
      if (parsed.deliveryId !== data.delivery.id || parsed.paymentHash !== data.delivery.paymentHash) {
        throw new Error("This .latchkey file belongs to a different delivery.");
      }
      saveCreatorKey(parsed);
      setCreatorKey(parsed);
      setActiveRole("creator");
      setActionMessage("Recovery key loaded—you can now release or cancel this delivery.");
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Invalid .latchkey file");
    } finally {
      event.target.value = "";
    }
  }

  async function handlePayHtlc() {
    if (!data?.delivery) return;
    setActionBusy("pay");
    setActionMessage(null);
    try {
      const res = await fetch(`/api/deliveries/${data.delivery.id}/pay`, { method: "POST" });
      const json = (await res.json()) as {
        error?: string;
        invoiceStatus?: CkbInvoiceStatus;
        paymentState?: PaymentStateResult | null;
        channelSnapshot?: ChannelSnapshot;
      };
      if (!res.ok) throw new Error(json.error || "Could not hold payment");
      setConfirmingPay(false);
      if (json.invoiceStatus) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                invoiceStatus: json.invoiceStatus,
                paymentState: json.paymentState ?? prev.paymentState,
                channelSnapshot: json.channelSnapshot ?? prev.channelSnapshot,
              }
            : prev,
        );
      }
      if (data.demoRoleAvailable) {
        setActiveRole("creator");
      }
      await loadDelivery();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Payment failed");
      setConfirmingPay(false);
    } finally {
      setActionBusy(null);
    }
  }

  async function handleSettleRelease() {
    if (!data?.delivery) return;
    setActionBusy("settle");
    setActionMessage(null);
    try {
      const body = creatorKey
        ? { paymentPreimage: creatorKey.preimage }
        : { useDemoKey: true };
      const res = await fetch(`/api/deliveries/${data.delivery.id}/settle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as {
        error?: string;
        invoiceStatus?: CkbInvoiceStatus;
        paymentState?: PaymentStateResult | null;
        channelSnapshot?: ChannelSnapshot;
      };
      if (!res.ok) throw new Error(json.error || "Could not release file");
      if (json.invoiceStatus) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                invoiceStatus: json.invoiceStatus,
                paymentState: json.paymentState ?? prev.paymentState,
                channelSnapshot: json.channelSnapshot ?? prev.channelSnapshot,
              }
            : prev,
        );
      }
      setActiveRole("client");
      await loadDelivery();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Release failed");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleCancelRefund() {
    if (!data?.delivery) return;
    setActionBusy("cancel");
    setActionMessage(null);
    try {
      const body = creatorKey
        ? { creatorCancelToken: creatorKey.creatorCancelToken }
        : { useDemoKey: true };
      const res = await fetch(`/api/deliveries/${data.delivery.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as {
        error?: string;
        invoiceStatus?: CkbInvoiceStatus;
        paymentState?: PaymentStateResult | null;
        channelSnapshot?: ChannelSnapshot;
      };
      if (!res.ok) throw new Error(json.error || "Could not cancel and refund");
      if (json.invoiceStatus) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                invoiceStatus: json.invoiceStatus,
                paymentState: json.paymentState ?? prev.paymentState,
                channelSnapshot: json.channelSnapshot ?? prev.channelSnapshot,
              }
            : prev,
        );
      }
      await loadDelivery();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Cancel failed");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleResetDemo() {
    if (!data?.delivery) return;
    setActionBusy("reset");
    setActionMessage(null);
    try {
      const res = await fetch(`/api/deliveries/${data.delivery.id}/reset`, { method: "POST" });
      if (!res.ok) {
        const j = (await res.json()) as { error?: string };
        throw new Error(j.error || "Reset failed");
      }
      completedAutoPreimageRef.current = null;
      setUnsealed(null);
      setRevealedPreimage(null);
      setDecryptError(null);
      setAutoDecrypting(false);
      setDecryptedImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setDecryptedText(null);
      setConfirmingPay(false);
      setResetNonce((n) => n + 1);
      setActiveRole("client");
      await loadDelivery();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleLaunchFreshLive(slug: string) {
    setActionBusy("launch-live");
    setActionMessage(null);
    try {
      const assetRes = await fetch(`/api/demo-assets/${slug}`, { cache: "no-store" });
      if (!assetRes.ok) throw new Error("Could not load bundled sample asset");
      const rawBytes = new Uint8Array(await assetRes.arrayBuffer());
      const title = decodeURIComponent(assetRes.headers.get("X-Latch-Title") || slug);
      const description = decodeURIComponent(assetRes.headers.get("X-Latch-Description") || "");
      const creatorName = decodeURIComponent(assetRes.headers.get("X-Latch-Creator") || "Studio");
      const filename = decodeURIComponent(assetRes.headers.get("X-Latch-Filename") || `${slug}.bin`);
      const amountCkb = assetRes.headers.get("X-Latch-Amount-Ckb") || "100";
      const mimeType = assetRes.headers.get("Content-Type") || "application/octet-stream";

      const creds = await generateDeliveryCredentials();
      const sealed = await sealFile({
        deliveryId: creds.deliveryId,
        preimage: creds.preimage,
        paymentHash: creds.paymentHash,
        plaintext: rawBytes,
      });
      const preview = await createWatermarkedPreview(
        new File([rawBytes], filename, { type: mimeType }),
        creds.paymentHash,
      );

      const postRes = await fetch("/api/deliveries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliveryId: creds.deliveryId,
          title,
          description,
          creatorName,
          filename,
          mimeType,
          fileSizeBytes: rawBytes.byteLength,
          amountCkb,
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
      if (!postRes.ok || !json.delivery) throw new Error(json.error || "Live invoice creation failed");
      saveCreatorKey({
        version: 1,
        deliveryId: creds.deliveryId,
        paymentHash: creds.paymentHash,
        preimage: creds.preimage,
        creatorCancelToken: creds.creatorCancelToken,
      });
      router.push(`/d/${json.delivery.id}?created=1`);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Could not start live copy");
      setActionBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[1220px] px-4 sm:px-8 py-12">
        <div className="airy-card p-10 font-mono text-sm text-[var(--text-muted)]">
          Loading delivery and payment status…
        </div>
      </div>
    );
  }

  if (data?.modeMismatch) {
    return (
      <div className="mx-auto max-w-[1220px] px-4 sm:px-8 py-12">
        <div className="airy-card max-w-2xl p-8 space-y-4">
          <ProofStamp
            label={data.capabilities.mode === "live" ? "Live Fiber Mode" : "Demo Sandbox Mode"}
            tone="held"
          />
          <h1 className="font-serif text-[32px] font-normal leading-[1.15]">
            {data.slug ? (
              <>
                Start a fresh copy on your <span className="italic">live Fiber node.</span>
              </>
            ) : (
              <>
                This delivery was created in{" "}
                <span className="italic">
                  {data.recordMode === "live" ? "Live Fiber mode." : "Demo Sandbox mode."}
                </span>
              </>
            )}
          </h1>
          <p className="text-[16px] text-[var(--text-muted)]">{data.message}</p>
          {actionMessage && (
            <p className="text-[14px] text-[var(--danger)]">{actionMessage}</p>
          )}
          <div className="flex flex-wrap gap-3 pt-2">
            {data.slug ? (
              <button
                type="button"
                disabled={actionBusy !== null}
                onClick={() => handleLaunchFreshLive(data.slug!)}
                className="airy-pill-primary inline-flex min-h-[44px] items-center px-5 py-2 text-[14px] font-medium disabled:opacity-60"
              >
                {actionBusy ? "Sealing fresh live copy…" : "Start Fresh Live Copy"}
              </button>
            ) : (
              <Link
                href="/nodes"
                className="airy-pill-primary inline-flex min-h-[44px] items-center px-5 py-2 text-[14px] font-medium no-underline"
              >
                Switch Mode on Fiber Nodes
              </Link>
            )}
            <Link
              href="/dispatch"
              className="airy-pill-secondary inline-flex min-h-[44px] items-center px-4 py-2 text-[14px] font-medium no-underline"
            >
              Back to New Delivery
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data?.delivery) {
    return (
      <div className="mx-auto max-w-[1220px] px-4 sm:px-8 py-12">
        <div className="airy-card max-w-xl p-8 space-y-4">
          <ProofStamp label="Not Found" tone="danger" />
          <h1 className="font-serif text-[30px] font-normal">Delivery not found</h1>
          <p className="text-[16px] text-[var(--text-muted)]">
            {error || "This link may have expired or was mistyped."}
          </p>
          <Link
            href="/dispatch"
            className="airy-pill-primary inline-flex min-h-[44px] items-center px-5 py-2 text-[14px] font-medium no-underline"
          >
            Back to New Delivery
          </Link>
        </div>
      </div>
    );
  }

  const delivery = data.delivery;
  const status = data.invoiceStatus ?? "Open";
  const paymentState = data.paymentState ?? null;
  const canActAsCreator = Boolean(creatorKey || data.demoRoleAvailable);
  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/d/${delivery.id}` : `/d/${delivery.id}`;
  const effectivePreimage = revealedPreimage || paymentState?.paymentPreimage || null;
  const preimageCells = splitPreimageCells(effectivePreimage);

  const requiredShannons = BigInt(delivery.amountShannons || "0");
  const buyerAvailableShannons = BigInt(data.channelSnapshot?.clientLocalShannons || "0");
  const hasConnectedWallet = Boolean(data.capabilities.hasPayerNode);
  const hasEnoughBalance = !hasConnectedWallet || buyerAvailableShannons >= requiredShannons;
  const remainingShannons = hasEnoughBalance ? buyerAvailableShannons - requiredShannons : 0n;
  const shortfallShannons = hasEnoughBalance ? 0n : requiredShannons - buyerAvailableShannons;
  const effectivePayMethod: "connected" | "external" = hasConnectedWallet ? payMethod : "external";
  const walletDisplayName = data.payerWallet?.name
    ? data.payerWallet.name
    : data.capabilities.mode === "live"
      ? "Connected Fiber Node"
      : "Demo Sandbox Wallet";
  const walletModeLabel =
    data.capabilities.mode === "live"
      ? `Live Fiber Testnet · ${data.payerWallet?.rpcUrlLabel || "local node"}`
      : "Demo Sandbox · Browser Session";
  const shortPubkey = data.payerWallet?.pubkey
    ? `${data.payerWallet.pubkey.slice(0, 10)}…${data.payerWallet.pubkey.slice(-6)}`
    : null;
  const paidFromLabel = paymentState
    ? `${walletDisplayName} (${data.capabilities.mode === "live" ? "Fiber Testnet" : "Demo Sandbox"})`
    : "External Fiber Wallet";

  const statusMeta: Record<
    CkbInvoiceStatus,
    {
      label: string;
      shortBand: string;
      bandClasses: string;
      tone: "neutral" | "held" | "settled" | "danger";
      summary: string;
    }
  > = {
    Open: {
      label: "Waiting for Payment",
      shortBand: "Ready to Pay",
      bandClasses: "bg-[var(--accent)] text-[var(--accent-ink)]",
      tone: "neutral",
      summary: "Preview the file, optionally save the sealed copy, and pay into a safe hold.",
    },
    Received: {
      label: "Payment Safely Held",
      shortBand: "Payment Held",
      bandClasses: "bg-[var(--held-solid)] text-white",
      tone: "held",
      summary: `${delivery.amountCkb} CKB is held safely. Waiting for the creator to release the file.`,
    },
    Paid: {
      label: "Paid & Unlocked",
      shortBand: "Paid & Complete",
      bandClasses: "bg-[var(--settled-solid)] text-white",
      tone: "settled",
      summary: "Payment cleared and the unlock key decrypted the original file automatically.",
    },
    Cancelled: {
      label: "Cancelled & Refunded",
      shortBand: "Refunded",
      bandClasses: "bg-[var(--danger-solid)] text-white",
      tone: "danger",
      summary:
        paymentState?.failedError ||
        "This delivery was cancelled by the creator and any held funds were refunded right away.",
    },
    Expired: {
      label: "Payment Expired",
      shortBand: "Expired",
      bandClasses: "bg-[var(--danger-solid)] text-white",
      tone: "danger",
      summary: "The payment timer ran out without release, so funds automatically returned to the buyer.",
    },
  };

  const currentMeta = statusMeta[status];

  const printButtonLabel = status === "Open" ? "Save PDF Invoice" : "Save PDF Receipt";

  return (
    <div className="bg-[var(--bg)] text-[var(--text)] pb-14 print:bg-white print:pb-0">
      <PrintableInvoiceReceipt
        delivery={delivery}
        status={status}
        mode={data.capabilities.mode}
        paidFromLabel={paidFromLabel}
        paymentState={paymentState}
        preimage={effectivePreimage}
        qrDataUrl={qrDataUrl}
      />

      <div className="print:hidden">
      {/* BAND 1: AIRY GALLERY HEADER */}
      <section className="border-b border-[var(--line)] bg-[var(--surface)]/75">
        <div className="mx-auto max-w-[1220px] px-4 sm:px-8 py-7 space-y-5">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/deliveries"
              className="inline-flex min-h-[40px] items-center gap-1.5 text-[14px] font-medium text-[var(--text-muted)] no-underline hover:text-[var(--text)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to History</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <ProofStamp label={currentMeta.label} tone={currentMeta.tone} />
              <button
                type="button"
                onClick={() => window.print()}
                className="airy-pill-secondary inline-flex min-h-[38px] items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-medium"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{printButtonLabel}</span>
              </button>
              {data.demoRoleAvailable && (
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={handleResetDemo}
                  className="airy-pill-secondary inline-flex min-h-[38px] items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-medium"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{actionBusy === "reset" ? "Resetting…" : "Reset Sample"}</span>
                </button>
              )}
            </div>
          </div>

          {/* Title + Floating Price Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end pb-1">
            <div className="lg:col-span-7 space-y-2">
              <h1 className="font-serif text-[34px] sm:text-[44px] font-normal leading-[1.06] tracking-[-0.025em] text-[var(--text)]">
                {delivery.title}
              </h1>
              <p className="text-[16px] text-[var(--text-muted)] max-w-[60ch]">
                {delivery.description || currentMeta.summary}
              </p>
              <p className="text-[14px] text-[var(--text-muted)]">
                Sent by{" "}
                <span className="font-medium text-[var(--text)]">{delivery.creatorName}</span> —{" "}
                <span className="font-mono text-xs text-[var(--text)]">
                  {delivery.filename} ({formatBytes(delivery.fileSizeBytes)})
                </span>
              </p>
            </div>

            <div className="lg:col-span-5">
              <div className="airy-card overflow-hidden">
                <div
                  className={`flex items-center justify-between px-4 py-2 font-mono text-[12px] font-medium ${currentMeta.bandClasses}`}
                >
                  <span>{currentMeta.shortBand}</span>
                  <span className="tabular-nums opacity-90">Fiber Payment</span>
                </div>
                <div className="grid grid-cols-12 divide-x divide-[var(--line)]">
                  <div className="col-span-7 px-4 py-3.5">
                    <div className="font-mono text-[26px] font-medium leading-none tabular-nums text-[var(--text)]">
                      {delivery.amountCkb} CKB
                    </div>
                    <div className="mt-1.5 font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
                      {BigInt(delivery.amountShannons).toLocaleString()} shannons
                    </div>
                  </div>
                  <div className="col-span-5 flex flex-col justify-center bg-[var(--bg)]/60 px-4 py-3.5">
                    <div className="font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--text-muted)]">
                      Approx. USD
                    </div>
                    <div className="mt-0.5 font-mono text-[18px] font-medium tabular-nums text-[var(--text)]">
                      ≈ {formatCkbApproxUsd(delivery.amountCkb)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Step Progress Track */}
      <HtlcPhaseTrack status={status} unsealed={Boolean(unsealed)} />

      {/* BAND 2: MAIN DELIVERY WORKSPACE */}
      <div className="mx-auto max-w-[1220px] px-4 sm:px-8 pt-6 space-y-6">
        {/* Freshly Created Key Backup Banner (shown while awaiting payment) */}
        {justCreated && creatorKey && status === "Open" && !bannerDismissed && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-[var(--settled)]/35 bg-[var(--settled-surface)] p-5"
          >
            <div className="space-y-1">
              <p className="font-medium text-[16px] text-[var(--text)]">
                Your file is sealed and your private link is ready to share.
              </p>
              <p className="text-[14px] text-[var(--text-muted)]">
                Your unlock key lives only in this browser. Save a quick{" "}
                <code className="font-mono text-xs text-[var(--text)]">.latchkey</code> backup
                before sharing the link with your client.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadRecoveryKey}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[var(--settled-solid)] px-4 py-2 text-[14px] font-medium text-white hover:opacity-95"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>Save Recovery Key</span>
              </button>
              <button
                type="button"
                onClick={() => copyText("share", shareUrl)}
                className="airy-pill-secondary inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-[14px] font-medium"
              >
                {copiedKey === "share" ? (
                  <Check className="h-4 w-4 text-[var(--settled)]" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{copiedKey === "share" ? "Link copied" : "Copy Client Link"}</span>
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss share banner"
                className="inline-flex min-h-[38px] items-center rounded-full px-2.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Stage (7 cols): File Preview / Original + Payment & Release Card */}
          <div className="lg:col-span-7 space-y-6">
            <DarkroomProofStage
              delivery={delivery}
              unsealed={Boolean(unsealed)}
              unlocking={autoDecrypting || status === "Paid"}
              decryptedImageUrl={decryptedImageUrl}
              decryptedText={decryptedText}
              onSaveOriginal={() => {
                if (unsealed) {
                  downloadUint8Array(unsealed.plaintext, delivery.filename, delivery.mimeType);
                }
              }}
            />

            {/* Payment & Release Card */}
            <section className="airy-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--bg)]/50 px-6 py-3.5">
                <span className="font-mono text-[12px] font-medium text-[var(--text-muted)]">
                  Payment &amp; Release · {delivery.id.toUpperCase().slice(0, 14)}
                </span>
                <IsoHandlingMarks compact />
              </div>

              <div className="p-6 space-y-5">
                {data.demoRoleAvailable && (status === "Open" || status === "Received") && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-4">
                    <span className="text-[14px] text-[var(--text-muted)]">
                      Demo view switcher (try both sides in one window):
                    </span>
                    <div
                      role="group"
                      aria-label="Demo role switcher"
                      className="inline-flex rounded-full border border-[var(--line-strong)] bg-[var(--surface-subtle)] p-1 gap-1"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveRole("client")}
                        aria-pressed={activeRole === "client"}
                        className={`min-h-[34px] rounded-full px-3.5 text-[13px] font-medium ${
                          activeRole === "client"
                            ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                            : "text-[var(--text-muted)] hover:text-[var(--text)]"
                        }`}
                      >
                        Buyer View
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveRole("creator")}
                        aria-pressed={activeRole === "creator"}
                        className={`min-h-[34px] rounded-full px-3.5 text-[13px] font-medium ${
                          activeRole === "creator"
                            ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                            : "text-[var(--text-muted)] hover:text-[var(--text)]"
                        }`}
                      >
                        Creator View
                      </button>
                    </div>
                  </div>
                )}

                {actionMessage && (
                  <div
                    role="alert"
                    className="rounded-[12px] border border-[var(--danger)]/40 bg-[var(--danger-surface)] px-4 py-3 text-[14px] text-[var(--danger)]"
                  >
                    {actionMessage}
                  </div>
                )}

                {/* OPEN STATE */}
                {status === "Open" && data.demoRoleAvailable && activeRole === "creator" ? (
                  <div className="latch-fade-swap space-y-4">
                    <div className="space-y-1.5">
                      <ProofStamp label="Creator View" tone="accent" />
                      <h2 className="font-serif text-[26px] font-normal leading-[1.15]">
                        Waiting for your buyer to pay{" "}
                        <span className="italic">{delivery.amountCkb} CKB.</span>
                      </h2>
                      <p className="text-[15px] text-[var(--text-muted)]">
                        Your file is sealed privately and your unlock key stays on your device.
                        Share the link below — or switch to Buyer View to try paying this sample
                        right now.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 rounded-[14px] border border-[var(--line)] bg-[var(--bg)] p-4">
                      <button
                        type="button"
                        onClick={() => setActiveRole("client")}
                        className="airy-pill-primary inline-flex min-h-[42px] items-center px-4 py-2 text-[13px] font-medium"
                      >
                        Switch to Buyer View to Pay
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText("share", shareUrl)}
                        className="airy-pill-secondary inline-flex min-h-[42px] items-center gap-1.5 px-4 py-2 text-[13px] font-medium"
                      >
                        {copiedKey === "share" ? (
                          <Check className="h-3.5 w-3.5 text-[var(--settled)]" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{copiedKey === "share" ? "Link copied" : "Copy Client Link"}</span>
                      </button>
                    </div>
                  </div>
                ) : status === "Open" && (
                  <div className="space-y-5">
                    <div className="space-y-1.5">
                      <h2 className="font-serif text-[26px] font-normal leading-[1.15]">
                        Pay {delivery.amountCkb} CKB to{" "}
                        <span className="italic">unlock this file.</span>
                      </h2>
                      <p className="text-[15px] text-[var(--text-muted)]">
                        Choose which Fiber wallet to pay from below. Held safely until the creator
                        releases the unlock key — automatically refunded if they never release.
                      </p>
                    </div>

                    {/* Payment Method Switcher */}
                    {hasConnectedWallet && (
                      <div
                        role="tablist"
                        aria-label="Choose how to pay"
                        className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-[16px] border border-[var(--line)] bg-[var(--surface-subtle)] p-1.5"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={effectivePayMethod === "connected"}
                          onClick={() => {
                            setPayMethod("connected");
                            setActionMessage(null);
                          }}
                          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] px-3.5 py-2 text-[13px] font-semibold ${
                            effectivePayMethod === "connected"
                              ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                              : "text-[var(--text-muted)] hover:text-[var(--text)]"
                          }`}
                        >
                          <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Connected Fiber Wallet</span>
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={effectivePayMethod === "external"}
                          onClick={() => {
                            setPayMethod("external");
                            setConfirmingPay(false);
                            setActionMessage(null);
                          }}
                          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] px-3.5 py-2 text-[13px] font-semibold ${
                            effectivePayMethod === "external"
                              ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                              : "text-[var(--text-muted)] hover:text-[var(--text)]"
                          }`}
                        >
                          <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>External Wallet / QR Code</span>
                        </button>
                      </div>
                    )}

                    {/* TAB 1: CONNECTED FIBER WALLET DETAILS + BALANCE CHECK + CONFIRMATION */}
                    {effectivePayMethod === "connected" && hasConnectedWallet ? (
                      <div className="space-y-4">
                        <div className="rounded-[16px] border border-[var(--line)] bg-[var(--bg)] p-4 sm:p-5 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                aria-hidden="true"
                                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)]"
                              >
                                <Wallet className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-[15px] text-[var(--text)]">
                                    {walletDisplayName}
                                  </span>
                                  <span className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                                    {data.capabilities.mode === "live" ? "Live Testnet" : "Demo Wallet"}
                                  </span>
                                </div>
                                <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)] truncate">
                                  {walletModeLabel}
                                  {shortPubkey ? ` · ${shortPubkey}` : ""}
                                </p>
                              </div>
                            </div>

                            <Link
                              href="/nodes"
                              className="text-[12px] font-medium text-[var(--text-muted)] underline underline-offset-4 hover:text-[var(--text)]"
                            >
                              Inspect wallet
                            </Link>
                          </div>

                          {/* Clear 3-tile balance breakdown */}
                          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div className="rounded-[12px] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5">
                              <dt className="text-[12px] text-[var(--text-muted)]">
                                Available in channel
                              </dt>
                              <dd className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums text-[var(--text)]">
                                {shannonsToCkb(buyerAvailableShannons)} CKB
                              </dd>
                            </div>
                            <div className="rounded-[12px] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5">
                              <dt className="text-[12px] text-[var(--text-muted)]">
                                Amount to pay
                              </dt>
                              <dd className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums text-[var(--held)]">
                                {delivery.amountCkb} CKB
                              </dd>
                            </div>
                            <div className="rounded-[12px] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5">
                              <dt className="text-[12px] text-[var(--text-muted)]">
                                {hasEnoughBalance ? "Balance after payment" : "Shortfall"}
                              </dt>
                              <dd
                                className={`mt-0.5 font-mono text-[15px] font-semibold tabular-nums ${
                                  hasEnoughBalance ? "text-[var(--settled)]" : "text-[var(--danger)]"
                                }`}
                              >
                                {hasEnoughBalance
                                  ? `${shannonsToCkb(remainingShannons)} CKB`
                                  : `Short ${shannonsToCkb(shortfallShannons)} CKB`}
                              </dd>
                            </div>
                          </dl>

                          {!hasEnoughBalance && (
                            <div
                              role="status"
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[12px] border border-[var(--danger)]/35 bg-[var(--danger-surface)] p-3.5 text-[13px] text-[var(--danger)]"
                            >
                              <div className="flex items-start gap-2">
                                <AlertCircle
                                  className="mt-0.5 h-4 w-4 shrink-0"
                                  aria-hidden="true"
                                />
                                <p>
                                  <strong>{walletDisplayName}</strong> has{" "}
                                  <strong className="font-mono">
                                    {shannonsToCkb(buyerAvailableShannons)} CKB
                                  </strong>{" "}
                                  spendable right now, which is{" "}
                                  <strong className="font-mono">
                                    {shannonsToCkb(shortfallShannons)} CKB
                                  </strong>{" "}
                                  short of{" "}
                                  <strong className="font-mono">{delivery.amountCkb} CKB</strong>.
                                  Pay with an external Fiber wallet QR or refill your channel.
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setPayMethod("external")}
                                className="shrink-0 rounded-full border border-[var(--danger)]/40 bg-[var(--surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--danger)] hover:bg-[var(--danger-surface)]"
                              >
                                Use External QR
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Explicit Review & Confirm Panel before locking funds */}
                        {confirmingPay && hasEnoughBalance && (
                          <div className="latch-fade-swap rounded-[16px] border-2 border-[var(--accent)] bg-[var(--surface)] p-4 sm:p-5 space-y-3.5 shadow-sm">
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-semibold text-[15px] text-[var(--text)]">
                                Review &amp; confirm payment
                              </p>
                              <ProofStamp label="Auto-Refund Protected" tone="held" />
                            </div>
                            <dl className="divide-y divide-[var(--line)] text-[13px]">
                              <div className="flex flex-wrap justify-between gap-2 py-2">
                                <dt className="text-[var(--text-muted)]">Paying from</dt>
                                <dd className="font-mono font-medium text-[var(--text)]">
                                  {walletDisplayName} ({data.capabilities.mode === "live" ? "Live Testnet" : "Demo"})
                                </dd>
                              </div>
                              <div className="flex flex-wrap justify-between gap-2 py-2">
                                <dt className="text-[var(--text-muted)]">Held for</dt>
                                <dd className="font-medium text-[var(--text)]">
                                  {delivery.creatorName}
                                </dd>
                              </div>
                              <div className="flex flex-wrap justify-between gap-2 py-2">
                                <dt className="text-[var(--text-muted)]">Amount to pay</dt>
                                <dd className="font-mono font-semibold tabular-nums text-[var(--text)]">
                                  {delivery.amountCkb} CKB (≈ {formatCkbApproxUsd(delivery.amountCkb)})
                                </dd>
                              </div>
                              <div className="flex flex-wrap justify-between gap-2 py-2">
                                <dt className="text-[var(--text-muted)]">Remaining channel balance</dt>
                                <dd className="font-mono tabular-nums text-[var(--settled)]">
                                  {shannonsToCkb(remainingShannons)} CKB
                                </dd>
                              </div>
                            </dl>
                            <p className="text-[12px] text-[var(--text-muted)]">
                              Funds are held safely in a Nervos Fiber channel and only settle to
                              the creator when the real unlock key is released.
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      /* TAB 2: EXTERNAL FIBER WALLET (QR + COPY INVOICE CODE) */
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center rounded-[16px] border border-[var(--line)] bg-[var(--bg)] p-4 sm:p-5">
                        {qrDataUrl && (
                          <div className="sm:col-span-4 flex justify-center">
                            <div className="rounded-[16px] border border-[var(--line)] bg-white p-2.5 shadow-xs">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={qrDataUrl}
                                alt="Fiber payment QR code"
                                width={176}
                                height={176}
                                className="h-[176px] w-[176px]"
                              />
                            </div>
                          </div>
                        )}
                        <div className="sm:col-span-8 space-y-3">
                          <p className="text-[14px] text-[var(--text-muted)]">
                            Scan this QR code or paste the payment code below into any Nervos
                            Fiber wallet or{" "}
                            <code className="font-mono text-xs text-[var(--text)]">
                              fnn-cli send_payment
                            </code>
                            . This page detects the held payment automatically.
                          </p>
                          <div className="rounded-[12px] border border-[var(--line)] bg-[var(--surface)] p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs text-[var(--text-muted)]">
                                Fiber Payment Code ({delivery.currency})
                              </span>
                              <button
                                type="button"
                                onClick={() => copyText("invoice", delivery.invoiceAddress)}
                                className="airy-pill-secondary inline-flex min-h-[32px] items-center gap-1 px-3 text-xs font-medium"
                              >
                                {copiedKey === "invoice" ? (
                                  <Check
                                    className="h-3.5 w-3.5 text-[var(--settled)]"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>{copiedKey === "invoice" ? "Copied" : "Copy"}</span>
                              </button>
                            </div>
                            <p className="mt-2 font-mono text-xs text-[var(--text)] break-all">
                              {delivery.invoiceAddress}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* RECEIVED (PAYMENT HELD) STATE */}
                {status === "Received" && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <ProofStamp label="Payment Safely Held" tone="held" />
                      <h2 className="font-serif text-[26px] font-normal leading-[1.15]">
                        {delivery.amountCkb} CKB is held <span className="italic">and ready.</span>
                      </h2>
                      <p className="text-[15px] text-[var(--text-muted)]">
                        The buyer’s money is held safely on Fiber, and it only reaches the creator
                        when the unlock key is released. If cancelled, the buyer gets an instant
                        refund.
                      </p>
                    </div>

                    {/* Transparent Payment Source Strip */}
                    <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-[14px] border border-[var(--line)] bg-[var(--bg)] p-3.5 text-[12px]">
                      <div>
                        <dt className="text-[var(--text-muted)]">Paid from</dt>
                        <dd className="mt-0.5 font-mono font-medium text-[var(--text)]">
                          {paidFromLabel}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">Amount held</dt>
                        <dd className="mt-0.5 font-mono font-medium tabular-nums text-[var(--held)]">
                          {delivery.amountCkb} CKB
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">Status</dt>
                        <dd className="mt-0.5 font-mono font-medium text-[var(--text)]">
                          Held in Fiber HTLC
                        </dd>
                      </div>
                    </dl>

                    {data.demoRoleAvailable && activeRole === "client" && (
                      <div className="rounded-[14px] border border-[var(--line)] bg-[var(--bg)] p-4 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-[14px] text-[var(--text-muted)]">
                          You are viewing the <strong>Buyer</strong> side. Switch to Creator View to
                          release the file or refund.
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveRole("creator")}
                          className="airy-pill-primary inline-flex min-h-[40px] items-center px-4 py-1.5 text-[13px] font-medium"
                        >
                          Switch to Creator View
                        </button>
                      </div>
                    )}

                    {!canActAsCreator && (
                      <div className="rounded-[14px] border border-[var(--line)] bg-[var(--bg)] p-4 space-y-3">
                        <p className="text-[15px] text-[var(--text)]">
                          Waiting for the creator to click Release. This page refreshes
                          automatically every few seconds.
                        </p>
                        <div className="flex flex-wrap items-center gap-3">
                          <input
                            ref={keyFileInputRef}
                            type="file"
                            accept=".latchkey,.json"
                            onChange={handleImportRecoveryKey}
                            className="sr-only"
                          />
                          <button
                            type="button"
                            onClick={() => keyFileInputRef.current?.click()}
                            className="airy-pill-secondary inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-[14px] font-medium"
                          >
                            <Upload className="h-4 w-4" aria-hidden="true" />
                            <span>Are you the creator? Load your .latchkey</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* PAID / UNLOCKED STATE */}
                {status === "Paid" && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2
                        className={`font-serif text-[26px] font-normal leading-[1.15] ${
                          decryptError
                            ? "text-[var(--danger)]"
                            : unsealed
                              ? "text-[var(--settled)]"
                              : "text-[var(--text)]"
                        }`}
                      >
                        {decryptError
                          ? "File check failed"
                          : unsealed
                            ? "Paid & unlocked!"
                            : autoDecrypting
                              ? "Checking file and unlocking…"
                              : "Payment complete"}
                      </h2>
                      {decryptError ? (
                        <ProofStamp label="Check Failed" tone="danger" />
                      ) : unsealed ? (
                        <ProofStamp label="5 / 5 Checks Passed" tone="settled" />
                      ) : autoDecrypting ? (
                        <ProofStamp label="Unlocking…" tone="held" />
                      ) : (
                        <ProofStamp label="Ready to Unlock" tone="held" />
                      )}
                    </div>

                    {/* Settled Payment Receipt */}
                    <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-[14px] border border-[var(--line)] bg-[var(--bg)] p-3.5 text-[12px]">
                      <div>
                        <dt className="text-[var(--text-muted)]">Paid from</dt>
                        <dd className="mt-0.5 font-mono font-medium text-[var(--text)]">
                          {paidFromLabel}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">Settled amount</dt>
                        <dd className="mt-0.5 font-mono font-medium tabular-nums text-[var(--settled)]">
                          {delivery.amountCkb} CKB
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">Network fee</dt>
                        <dd className="mt-0.5 font-mono font-medium tabular-nums text-[var(--text)]">
                          {paymentState ? `${shannonsToCkb(paymentState.feeShannons)} CKB` : "0 CKB"}
                        </dd>
                      </div>
                    </dl>

                    {decryptError && (
                      <div
                        role="alert"
                        className="rounded-[12px] border border-[var(--danger)]/40 bg-[var(--danger-surface)] p-3 text-[14px] text-[var(--danger)]"
                      >
                        {decryptError}
                      </div>
                    )}

                    {unsealed ? (
                      <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-[14px] border border-[var(--line)] bg-[var(--bg)] font-mono text-xs">
                        {[
                          "1. Unlock key received from Nervos Fiber payment",
                          "2. Unlock key matches the payment hash (SHA-256)",
                          "3. Browser created the file decryption key locally",
                          "4. File unlocked cleanly with zero tampering",
                          "5. Unlocked file matches the original fingerprint",
                        ].map((step) => (
                          <li key={step} className="flex items-center justify-between gap-3 px-4 py-2.5">
                            <span className="text-[var(--text)]">{step}</span>
                            <span className="shrink-0 rounded-full border border-[var(--settled)]/30 bg-[var(--settled-surface)] px-2 py-0.5 font-medium text-[var(--settled)]">
                              Pass
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : autoDecrypting ? (
                      <p className="font-mono text-xs text-[var(--text-muted)]">
                        Verifying the unlock key and decrypting your file in the browser…
                      </p>
                    ) : (
                      <p className="text-[15px] text-[var(--text-muted)]">
                        Payment succeeded. Because you paid from an external Fiber wallet, paste
                        the unlock key (
                        <code className="font-mono text-xs text-[var(--text)]">payment_preimage</code>
                        ) from your wallet into the manual unlock box below.
                      </p>
                    )}
                  </div>
                )}

                {/* CANCELLED / EXPIRED STATE */}
                {(status === "Cancelled" || status === "Expired") && (
                  <div className="space-y-3">
                    <h2 className="font-serif text-[26px] font-normal leading-[1.15] text-[var(--danger)]">
                      {status === "Cancelled"
                        ? "Cancelled — buyer refunded"
                        : "Payment link expired"}
                    </h2>
                    <p className="text-[15px] text-[var(--text-muted)]">{currentMeta.summary}</p>
                    <p className="font-mono text-xs text-[var(--text-muted)]">
                      No unlock key was shared, so the creator’s file stays permanently sealed.
                    </p>
                  </div>
                )}
              </div>

              {/* Soft Ticket Bottom Action Bar */}
              <div className="voucher-tear bg-[var(--bg)]/70 px-6 py-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                  <div className="flex flex-wrap items-center gap-3">
                    {status === "Open" && (
                      <>
                        {!(data.demoRoleAvailable && activeRole === "creator") && (
                          hasConnectedWallet && effectivePayMethod === "connected" ? (
                            !hasEnoughBalance ? (
                              <button
                                type="button"
                                onClick={() => setPayMethod("external")}
                                className="airy-pill-secondary inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-[14px] font-medium"
                              >
                                <QrCode className="h-4 w-4" aria-hidden="true" />
                                <span>Pay with External Wallet QR</span>
                              </button>
                            ) : !confirmingPay ? (
                              <div className="flex flex-col items-start gap-1">
                                <button
                                  type="button"
                                  disabled={actionBusy !== null}
                                  onClick={() => {
                                    setActionMessage(null);
                                    setConfirmingPay(true);
                                  }}
                                  className="airy-pill-primary inline-flex min-h-[44px] items-center gap-2 px-6 py-2.5 text-[14px] font-medium disabled:opacity-60"
                                >
                                  <Wallet className="h-4 w-4" aria-hidden="true" />
                                  <span>Pay {delivery.amountCkb} CKB</span>
                                </button>
                                <span className="pl-1 text-[12px] text-[var(--text-muted)]">
                                  Held safely until the file is released
                                </span>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={actionBusy !== null}
                                  onClick={handlePayHtlc}
                                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--held-solid)] px-6 py-2.5 text-[14px] font-medium text-white hover:opacity-95 disabled:opacity-60"
                                >
                                  <Wallet className="h-4 w-4" aria-hidden="true" />
                                  <span>
                                    {actionBusy === "pay"
                                      ? `Paying from ${walletDisplayName}…`
                                      : `Confirm & Pay ${delivery.amountCkb} CKB`}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={actionBusy !== null}
                                  onClick={() => setConfirmingPay(false)}
                                  className="airy-pill-secondary inline-flex min-h-[44px] items-center px-4 py-2 text-[14px] font-medium disabled:opacity-60"
                                >
                                  Cancel
                                </button>
                              </>
                            )
                          ) : (
                            <p className="max-w-[42ch] text-[13px] text-[var(--text-muted)]">
                              Pay the QR code or Fiber payment code above from your own Fiber
                              wallet. This page updates automatically.
                            </p>
                          )
                        )}

                        {canActAsCreator && (activeRole === "creator" || Boolean(creatorKey)) && (
                          <button
                            type="button"
                            disabled={actionBusy !== null}
                            onClick={handleCancelRefund}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--danger)]/40 bg-[var(--surface)] px-4 py-2 text-[14px] font-medium text-[var(--danger)] hover:bg-[var(--danger-surface)] disabled:opacity-60"
                          >
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            <span>{actionBusy === "cancel" ? "Cancelling…" : "Cancel Link"}</span>
                          </button>
                        )}
                      </>
                    )}

                    {status === "Received" && canActAsCreator && (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                          <span className="font-medium text-[var(--text)]">Creator Controls</span>
                          <span className="text-[var(--settled)]">
                            ({creatorKey ? "Unlock key ready" : "Sample key ready"})
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2.5">
                          <button
                            type="button"
                            disabled={actionBusy !== null}
                            onClick={handleSettleRelease}
                            className="airy-pill-primary inline-flex min-h-[44px] items-center gap-2 px-6 py-2.5 text-[14px] font-medium disabled:opacity-60"
                          >
                            <Unlock className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {actionBusy === "settle"
                                ? "Releasing file…"
                                : `Release File & Get Paid ${delivery.amountCkb} CKB`}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy !== null}
                            onClick={handleCancelRefund}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--danger)]/40 bg-[var(--surface)] px-4 py-2 text-[14px] font-medium text-[var(--danger)] hover:bg-[var(--danger-surface)] disabled:opacity-60"
                          >
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {actionBusy === "cancel" ? "Refunding…" : "Cancel & Refund Buyer"}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    {status === "Received" && !canActAsCreator && (
                      <span className="font-mono text-xs text-[var(--held)]">
                        Waiting for creator to release file
                      </span>
                    )}

                    {status === "Paid" && unsealed && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            downloadUint8Array(unsealed.plaintext, delivery.filename, delivery.mimeType)
                          }
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--settled-solid)] px-6 py-2.5 text-[14px] font-medium text-white hover:opacity-95"
                        >
                          <Download className="h-4 w-4" aria-hidden="true" />
                          <span>Download {delivery.filename}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="airy-pill-secondary inline-flex min-h-[44px] items-center gap-2 px-4 py-2.5 text-[14px] font-medium"
                        >
                          <Printer className="h-4 w-4" aria-hidden="true" />
                          <span>Save PDF Receipt</span>
                        </button>
                      </>
                    )}

                    {status === "Paid" && !unsealed && (
                      <span className="font-mono text-xs text-[var(--text-muted)]">
                        {autoDecrypting ? "Unlocking file…" : "Ready for manual unlock below"}
                      </span>
                    )}

                    {(status === "Cancelled" || status === "Expired") && (
                      <span className="font-mono text-xs text-[var(--danger)]">
                        Closed — money returned to buyer
                      </span>
                    )}
                  </div>

                  <div className="shrink-0 text-[var(--text)] opacity-75">
                    <VoucherBarcode
                      seed={`${delivery.id}:${delivery.paymentHash}`}
                      label={delivery.id.toUpperCase().slice(0, 18)}
                      compact
                    />
                  </div>
                </div>
              </div>
            </section>

            <OfflinePreimagePanel
              key={`${delivery.id}-${resetNonce}`}
              delivery={delivery}
              defaultExpanded={
                status === "Paid" &&
                !unsealed &&
                !autoDecrypting &&
                !paymentState?.paymentPreimage
              }
              onUnlocked={(res, pre) =>
                applyUnlockedPayload(res, pre, {
                  mimeType: delivery.mimeType,
                  filename: delivery.filename,
                })
              }
            />
          </div>

          {/* Right Column (5 cols): Balance Meter, Unlock Key & Technical Verification Details, RPC Log */}
          <aside className="lg:col-span-5 space-y-6">
            {data.channelSnapshot && (
              <ChannelMeter
                snapshot={data.channelSnapshot}
                mode={data.capabilities.mode}
                caption={
                  status === "Received"
                    ? `${delivery.amountCkb} CKB is held safely until the creator releases the file.`
                    : undefined
                }
              />
            )}

            {/* Unlock Key & Verification Details */}
            <section className="airy-card overflow-hidden">
              <div className="p-5 pb-0">
                <div className="rounded-[14px] bg-[var(--obsidian)] p-4 text-[var(--obsidian-text)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {effectivePreimage ? (
                        <Unlock className="h-4 w-4 text-[var(--settled-bright)]" aria-hidden="true" />
                      ) : (
                        <Lock className="h-4 w-4 text-[var(--held-bright)]" aria-hidden="true" />
                      )}
                      <span className="font-mono text-[12px] font-medium">
                        File Unlock Key (Preimage)
                      </span>
                    </div>
                    {effectivePreimage ? (
                      <button
                        type="button"
                        onClick={() => copyText("preimage", effectivePreimage)}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[var(--obsidian-line)] bg-[var(--obsidian-surface)] px-2.5 font-mono text-[11px] text-[var(--obsidian-text)] hover:border-[var(--obsidian-muted)]"
                      >
                        {copiedKey === "preimage" ? (
                          <Check className="h-3.5 w-3.5 text-[var(--settled-bright)]" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{copiedKey === "preimage" ? "Copied" : "Copy key"}</span>
                      </button>
                    ) : (
                      <span className="rounded-full bg-[var(--obsidian-surface)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--obsidian-muted)]">
                        Hidden until paid
                      </span>
                    )}
                  </div>

                  <div
                    aria-label={
                      effectivePreimage
                        ? `File unlock key ${effectivePreimage}`
                        : "Unlock key hidden until creator releases the file"
                    }
                    className="grid grid-cols-2 sm:grid-cols-4 gap-1.5"
                  >
                    {preimageCells.map((cell, idx) => (
                      <div
                        key={idx}
                        className={`rounded-[8px] border px-2 py-2 text-center font-mono text-[12px] tracking-[0.04em] tabular-nums ${
                          effectivePreimage
                            ? "border-[var(--settled)]/60 bg-[var(--obsidian-surface)] text-[#6EE7B7]"
                            : "border-[var(--obsidian-line)] bg-[var(--obsidian-surface)] text-[var(--obsidian-muted)]"
                        }`}
                      >
                        {cell}
                      </div>
                    ))}
                  </div>

                  {!effectivePreimage && (
                    <p className="font-mono text-[11px] text-[var(--obsidian-muted)]">
                      Appears automatically the instant the creator clicks Release.
                    </p>
                  )}
                </div>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-serif text-[22px] font-normal leading-[1.2]">
                    Verification <span className="italic">Details</span>
                  </h2>
                  <ShieldCheck className="h-4 w-4 text-[var(--settled)]" aria-hidden="true" />
                </div>

                <dl className="divide-y divide-[var(--line)] text-[13px]">
                  <div className="py-2.5">
                    <dt className="text-[var(--text-muted)]">Payment hash (SHA-256)</dt>
                    <dd className="mt-1 font-mono text-xs text-[var(--text)] break-all">
                      {delivery.paymentHash}
                    </dd>
                  </div>
                  <div className="py-2.5">
                    <dt className="text-[var(--text-muted)]">Original file fingerprint (SHA-256)</dt>
                    <dd className="mt-1 font-mono text-xs text-[var(--text)] break-all">
                      {delivery.plaintextSha256}
                    </dd>
                  </div>
                  <div className="py-2.5">
                    <dt className="text-[var(--text-muted)]">File protection</dt>
                    <dd className="mt-1 font-mono text-xs text-[var(--text)]">
                      Browser AES-256-GCM (sealed on device)
                    </dd>
                  </div>
                  <div className="py-2.5">
                    <dt className="text-[var(--text-muted)]">Payment link window</dt>
                    <dd className="mt-1 font-mono text-xs tabular-nums text-[var(--text)]">
                      {Math.max(1, Math.round(delivery.expirySeconds / 3600))}{" "}
                      {Math.max(1, Math.round(delivery.expirySeconds / 3600)) === 1
                        ? "hour"
                        : "hours"}
                    </dd>
                  </div>
                  <div className="py-2.5">
                    <dt className="text-[var(--text-muted)]">Auto-refund HTLC safety window</dt>
                    <dd className="mt-1 font-mono text-xs tabular-nums text-[var(--text)]">
                      {Math.round(delivery.finalExpiryDeltaMs / 3_600_000)} hours
                    </dd>
                  </div>
                  <div className="py-2.5">
                    <dt className="text-[var(--text-muted)]">Network payment status</dt>
                    <dd className="mt-1 font-mono text-xs text-[var(--text)]">
                      {paymentState
                        ? `${paymentState.status} (network fee: ${shannonsToCkb(paymentState.feeShannons)} CKB)`
                        : status === "Cancelled"
                          ? "Cancelled (no payment settled)"
                          : status === "Expired"
                            ? "Expired (no payment settled)"
                            : "Waiting for buyer payment"}
                    </dd>
                  </div>
                </dl>

                {creatorKey && (
                  <div className="border-t border-[var(--line)] pt-3">
                    <button
                      type="button"
                      onClick={handleDownloadRecoveryKey}
                      className="airy-pill-secondary inline-flex min-h-[42px] w-full items-center justify-center gap-2 px-4 py-2 text-[14px] font-medium"
                    >
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      <span>Save Recovery Key Backup (.latchkey)</span>
                    </button>
                  </div>
                )}
              </div>
            </section>

            <RpcTranscript entries={delivery.rpcLog} />
          </aside>
        </div>
      </div>
      </div>
    </div>
  );
}
