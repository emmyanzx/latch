"use client";

import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileArchive,
  FileCode2,
  KeyRound,
  Lock,
  RotateCcw,
  ShieldCheck,
  Unlock,
  Upload,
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
import { OfflinePreimagePanel } from "./OfflinePreimagePanel";
import { ProofStamp } from "./ProofStamp";
import { RpcTranscript } from "./RpcTranscript";

interface DeliveryDetailResponse {
  modeMismatch?: boolean;
  slug?: string;
  message?: string;
  capabilities: FiberCapabilities;
  delivery?: DeliveryRecord;
  invoiceStatus?: CkbInvoiceStatus;
  paymentState?: PaymentStateResult | null;
  channelSnapshot?: ChannelSnapshot;
  demoRoleAvailable?: boolean;
  error?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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
        setError(json.error || "Delivery manifest not found");
        setData(null);
        return;
      }
      setError(null);
      setData(json);
      if (json.delivery && !json.delivery.isDemoSeed) {
        recordKnownDeliveryId(json.delivery.id);
      }
    } catch {
      setError("Could not reach Latch API");
    } finally {
      setLoading(false);
    }
  }, [deliveryId]);

  useEffect(() => {
    const local = loadCreatorKey(deliveryId);
    setCreatorKey(local);
    loadDelivery();
  }, [deliveryId, loadDelivery]);

  // Poll while HTLC is Open, Received, or freshly Paid awaiting payer get_payment preimage propagation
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

  // Render crisp monochrome QR code for the Fiber Hold Invoice
  useEffect(() => {
    const invoice = data?.delivery?.invoiceAddress;
    if (!invoice) return;
    QRCode.toDataURL(invoice, {
      width: 220,
      margin: 1,
      color: { dark: "#0D1520", light: "#FFFFFF" },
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

  // Cleanup object URL on unmount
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

  // Auto-decrypt client-side the instant Fiber get_payment reveals paymentPreimage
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
        if (!cipherRes.ok) throw new Error("Could not fetch encrypted deliverable");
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
            err instanceof Error ? err.message : "Client-side AES-256-GCM decryption failed",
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
        throw new Error("This .latchkey file belongs to a different delivery manifest.");
      }
      saveCreatorKey(parsed);
      setCreatorKey(parsed);
      setActiveRole("creator");
      setActionMessage("Creator recovery key verified and loaded into this browser.");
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
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not lock HTLC payment");
      if (data.demoRoleAvailable) {
        setActiveRole("creator");
      }
      await loadDelivery();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "HTLC payment failed");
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
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not settle Hold Invoice");
      setActiveRole("client");
      await loadDelivery();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Settlement failed");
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
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not cancel Hold Invoice");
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
      setActionMessage(err instanceof Error ? err.message : "Could not launch live copy");
      setActionBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-10 text-[var(--text-muted)]">
        Loading delivery manifest and Fiber Hold Invoice state…
      </div>
    );
  }

  if (data?.modeMismatch && data.slug) {
    return (
      <div className="max-w-2xl rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-8 space-y-4">
        <ProofStamp label="LIVE FIBER MODE GUARD" tone="held" />
        <h1 className="font-serif text-[30px] font-medium leading-[1.15]">
          Static sandbox seeds are disabled on live Fiber nodes
        </h1>
        <p className="text-[16px] text-[var(--text-muted)]">
          {data.message}
        </p>
        {actionMessage && (
          <p className="text-[14px] text-[var(--danger)]">{actionMessage}</p>
        )}
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            disabled={actionBusy !== null}
            onClick={() => handleLaunchFreshLive(data.slug!)}
            className="inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] bg-[var(--accent)] px-5 py-2 text-[15px] font-medium text-[var(--surface)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            {actionBusy ? "Encrypting & issuing live Hold Invoice…" : "Launch Fresh Live Copy"}
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] border border-[var(--line)] px-4 py-2 text-[15px] font-medium text-[var(--text)] no-underline hover:bg-[var(--surface-subtle)]"
          >
            Return to Dispatch Desk
          </Link>
        </div>
      </div>
    );
  }

  if (error || !data?.delivery) {
    return (
      <div className="max-w-xl rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-8 space-y-4">
        <ProofStamp label="MANIFEST UNAVAILABLE" tone="danger" />
        <h1 className="font-serif text-[28px] font-medium">Delivery not found</h1>
        <p className="text-[16px] text-[var(--text-muted)]">{error || "Unknown manifest ID."}</p>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] bg-[var(--accent)] px-5 py-2 text-[15px] font-medium text-[var(--surface)] no-underline hover:bg-[var(--accent-hover)]"
        >
          Return to Dispatch Desk
        </Link>
      </div>
    );
  }

  const delivery = data.delivery;
  const status = data.invoiceStatus ?? "Open";
  const paymentState = data.paymentState ?? null;
  const canActAsCreator = Boolean(creatorKey || data.demoRoleAvailable);
  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/d/${delivery.id}` : `/d/${delivery.id}`;

  const statusMeta: Record<
    CkbInvoiceStatus,
    { label: string; tone: "neutral" | "held" | "settled" | "danger"; summary: string }
  > = {
    Open: {
      label: "AWAITING HTLC LOCK",
      tone: "neutral",
      summary: "Client inspects preview, downloads ciphertext, and locks CKB in Fiber Hold Invoice.",
    },
    Received: {
      label: "HTLC LOCKED ON FIBER",
      tone: "held",
      summary: `${delivery.amountCkb} CKB is cryptographically held on-channel. Awaiting creator preimage release.`,
    },
    Paid: {
      label: "SETTLED & VERIFIED",
      tone: "settled",
      summary: "Hold Invoice settled atomically. Preimage propagated to decrypt deliverable locally.",
    },
    Cancelled: {
      label: "CANCELLED & REFUNDED",
      tone: "danger",
      summary:
        paymentState?.failedError ||
        "Hold Invoice was cancelled by the creator. Held HTLC funds returned immediately.",
    },
    Expired: {
      label: "HTLC EXPIRED",
      tone: "danger",
      summary: "Hold Invoice timelock expired cleanly without settlement; funds returned to payer.",
    },
  };

  const currentMeta = statusMeta[status];

  return (
    <div className="space-y-6">
      {/* Wayfinding Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/deliveries"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-[15px] font-medium text-[var(--text-muted)] no-underline hover:text-[var(--text)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Dispatch Ledger</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <ProofStamp label={currentMeta.label} tone={currentMeta.tone} />
          {data.demoRoleAvailable && (
            <button
              type="button"
              disabled={actionBusy !== null}
              onClick={handleResetDemo}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[14px] font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{actionBusy === "reset" ? "Resetting…" : "Reset Demo"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Freshly Created Key Backup Banner */}
      {justCreated && creatorKey && (
        <div
          role="status"
          className="rounded-[var(--radius-panel)] border border-[var(--settled)] bg-[var(--surface)] p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <p className="font-medium text-[16px] text-[var(--text)]">
              Deliverable sealed locally and Fiber Hold Invoice issued.
            </p>
            <p className="text-[14px] text-[var(--text-muted)]">
              Your 32-byte decryption preimage and cancel token live only in this browser. Back up your <code className="font-mono text-xs">.latchkey</code> file before sharing the unlisted client URL.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadRecoveryKey}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] bg-[var(--settled)] px-4 py-2 text-[14px] font-medium text-[var(--surface)] hover:opacity-90"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>Download .latchkey Backup</span>
            </button>
            <button
              type="button"
              onClick={() => copyText("share", shareUrl)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-[14px] font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              {copiedKey === "share" ? (
                <Check className="h-4 w-4 text-[var(--settled)]" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{copiedKey === "share" ? "Client link copied" : "Copy Client Link"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Title & Summary */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-serif text-[32px] sm:text-[38px] font-medium leading-[1.1] tracking-[-0.02em]">
            {delivery.title}
          </h1>
          <p className="text-[16px] text-[var(--text-muted)] max-w-[66ch]">
            {delivery.description || currentMeta.summary}
          </p>
          <p className="text-[14px] text-[var(--text-muted)]">
            Dispatched by <span className="text-[var(--text)]">{delivery.creatorName}</span> —{" "}
            <span className="font-mono text-xs text-[var(--text)]">
              {delivery.filename} ({formatBytes(delivery.fileSizeBytes)})
            </span>
          </p>
        </div>

        <div className="text-left sm:text-right">
          <div className="font-mono text-[26px] font-medium tabular-nums text-[var(--text)]">
            {delivery.amountCkb} CKB
          </div>
          <div className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
            {BigInt(delivery.amountShannons).toLocaleString()} shannons (≈{" "}
            {formatCkbApproxUsd(delivery.amountCkb)})
          </div>
        </div>
      </div>

      {/* Main 2-Column Vault Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Stage (7 cols): Deliverable Preview / Decrypted Output + State Action Desk */}
        <div className="lg:col-span-7 space-y-6">
          {/* Preview / Decrypted Deliverable Frame */}
          <section className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--surface-subtle)] px-5 py-3">
              <span className="font-mono text-xs font-medium text-[var(--text)]">
                {unsealed
                  ? "DECRYPTED ORIGINAL DELIVERABLE (CLIENT-SIDE WEBCRYPTO)"
                  : delivery.hasPreviewImage
                    ? "WATERMARKED INSPECTION PREVIEW (UNPAID)"
                    : "SEALED DELIVERABLE MANIFEST"}
              </span>
              {unsealed ? (
                <ProofStamp label="SHA-256 VERIFIED" tone="settled" />
              ) : (
                <ProofStamp label="AES-256-GCM LOCKED" tone="neutral" />
              )}
            </div>

            {unsealed && decryptedImageUrl ? (
              <div className="bg-[var(--bg)] p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={decryptedImageUrl}
                  alt={`Decrypted original deliverable: ${delivery.title}`}
                  className="mx-auto max-h-[540px] w-auto rounded-[var(--radius-control)] border border-[var(--line)]"
                />
              </div>
            ) : unsealed && decryptedText ? (
              <div className="max-h-[460px] overflow-y-auto bg-[var(--surface)] p-6">
                <pre className="whitespace-pre-wrap font-mono text-[13px] leading-relaxed text-[var(--text)]">
                  {decryptedText}
                </pre>
              </div>
            ) : delivery.hasPreviewImage ? (
              <div className="bg-[var(--bg)] p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/deliveries/${delivery.id}/preview`}
                  alt={`Watermarked preview of ${delivery.title}`}
                  className="mx-auto max-h-[500px] w-auto rounded-[var(--radius-control)] border border-[var(--line)]"
                />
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
                      {delivery.mimeType} — {formatBytes(delivery.fileSizeBytes)} sealed under AES-256-GCM. Plaintext unlocks automatically in this panel upon Hold Invoice settlement.
                    </p>
                  </div>
                </div>

                {delivery.zipEntries && delivery.zipEntries.length > 0 && (
                  <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] p-4">
                    <p className="font-mono text-xs font-medium text-[var(--text)]">
                      Client-parsed ZIP contents ({delivery.zipEntries.length} files)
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

            {/* Ciphertext Download Strip (Available BEFORE payment for zero-trust verification) */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] bg-[var(--surface)] px-5 py-3.5">
              <span className="text-[13px] text-[var(--text-muted)]">
                {unsealed
                  ? "Decrypted locally in WebCrypto — ready to save."
                  : "Download the immutable encrypted blob before paying to guarantee the file cannot be swapped."}
              </span>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`/api/deliveries/${delivery.id}/ciphertext`}
                  download={`${delivery.id}.latch.enc`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[14px] font-medium text-[var(--text)] no-underline hover:bg-[var(--surface-subtle)]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download .latch.enc</span>
                </a>
                {unsealed && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadUint8Array(unsealed.plaintext, delivery.filename, delivery.mimeType)
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--settled)] px-4 py-2 text-[14px] font-medium text-[var(--surface)] hover:opacity-90"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Save Original File</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* State-Specific Atomic Escrow Action Desk */}
          <section className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-6 space-y-5">
            {data.demoRoleAvailable && (status === "Open" || status === "Received") && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-4">
                <span className="text-[14px] text-[var(--text-muted)]">
                  Sandbox Demo Role Switcher (test both sides in one window):
                </span>
                <div role="group" aria-label="Demo role switcher" className="inline-flex rounded-[var(--radius-control)] border border-[var(--line)] p-0.5 bg-[var(--bg)]">
                  <button
                    type="button"
                    onClick={() => setActiveRole("client")}
                    aria-pressed={activeRole === "client"}
                    className={`min-h-[40px] rounded-[3px] px-3.5 text-[14px] font-medium ${
                      activeRole === "client"
                        ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--line)]"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    Client View
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveRole("creator")}
                    aria-pressed={activeRole === "creator"}
                    className={`min-h-[40px] rounded-[3px] px-3.5 text-[14px] font-medium ${
                      activeRole === "creator"
                        ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--line)]"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    Creator Desk
                  </button>
                </div>
              </div>
            )}

            {actionMessage && (
              <div
                role="alert"
                className="rounded-[var(--radius-control)] border border-[var(--danger)] px-4 py-3 text-[14px] text-[var(--danger)]"
              >
                {actionMessage}
              </div>
            )}

            {/* OPEN STATE */}
            {status === "Open" && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                  {qrDataUrl && (
                    <div className="sm:col-span-4 flex justify-center">
                      <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={qrDataUrl}
                          alt="Fiber Hold Invoice QR code"
                          width={180}
                          height={180}
                          className="h-[180px] w-[180px]"
                        />
                      </div>
                    </div>
                  )}
                  <div className="sm:col-span-8 space-y-3">
                    <h2 className="font-serif text-[24px] font-medium leading-[1.2]">
                      Lock {delivery.amountCkb} CKB in Fiber Hold Invoice
                    </h2>
                    <p className="text-[15px] text-[var(--text-muted)]">
                      Paying this Hold Invoice locks funds inside an on-channel HTLC. The creator cannot claim your CKB without publishing the exact SHA-256 preimage that decrypts this file.
                    </p>

                    <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface-subtle)] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-[var(--text-muted)]">
                          Fiber Hold Invoice ({delivery.currency})
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText("invoice", delivery.invoiceAddress)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--bg)]"
                        >
                          {copiedKey === "invoice" ? (
                            <Check className="h-3.5 w-3.5 text-[var(--settled)]" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{copiedKey === "invoice" ? "Copied" : "Copy"}</span>
                        </button>
                      </div>
                      <p className="mt-1.5 font-mono text-xs text-[var(--text)] break-all">
                        {delivery.invoiceAddress}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {data.capabilities.hasPayerNode ? (
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={handlePayHtlc}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] bg-[var(--accent)] px-6 py-2.5 text-[16px] font-medium text-[var(--surface)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
                    >
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {actionBusy === "pay"
                          ? "Locking HTLC on Fiber…"
                          : `Lock ${delivery.amountCkb} CKB in Fiber HTLC`}
                      </span>
                    </button>
                  ) : (
                    <p className="text-[14px] text-[var(--text-muted)]">
                      Creator-Only Live mode: pay the invoice above from your external Fiber wallet (<code className="font-mono text-xs">fnn-cli payment send_payment</code>). This page polls <code className="font-mono text-xs">get_invoice</code> every 2.5s.
                    </p>
                  )}

                  {canActAsCreator && (activeRole === "creator" || Boolean(creatorKey)) && (
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={handleCancelRefund}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-[14px] font-medium text-[var(--danger)] hover:bg-[var(--surface-subtle)] disabled:opacity-60"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      <span>{actionBusy === "cancel" ? "Cancelling…" : "Cancel Open Invoice"}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* RECEIVED (HTLC HELD) STATE */}
            {status === "Received" && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <ProofStamp label="HTLC LOCKED — AWAITING PREIMAGE" tone="held" />
                  <h2 className="font-serif text-[24px] font-medium leading-[1.2]">
                    {delivery.amountCkb} CKB is held on-channel
                  </h2>
                  <p className="text-[15px] text-[var(--text-muted)]">
                    The client’s payment is locked inside the Fiber Time-Locked Contract (status <code className="font-mono text-xs text-[var(--text)]">Received</code>). Neither party can cheat: settling reveals the decryption key atomically, while cancelling immediately refunds the client.
                  </p>
                </div>

                {canActAsCreator ? (
                  <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-[15px] text-[var(--text)]">
                        Creator Release Desk
                      </span>
                      <span className="font-mono text-xs text-[var(--settled)]">
                        {creatorKey ? "Local preimage loaded" : "Sandbox demo key ready"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={actionBusy !== null}
                        onClick={handleSettleRelease}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] bg-[var(--accent)] px-6 py-2.5 text-[16px] font-medium text-[var(--surface)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
                      >
                        <Unlock className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {actionBusy === "settle"
                            ? "Calling settle_invoice…"
                            : `Release File & Claim ${delivery.amountCkb} CKB`}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy !== null}
                        onClick={handleCancelRefund}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border border-[var(--danger)] bg-[var(--surface)] px-4 py-2 text-[15px] font-medium text-[var(--danger)] hover:bg-[var(--surface-subtle)] disabled:opacity-60"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {actionBusy === "cancel" ? "Cancelling…" : "Decline & Instant Refund"}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] p-5 space-y-3">
                    <p className="text-[15px] text-[var(--text)]">
                      Waiting for the creator to publish the preimage via <code className="font-mono text-xs">settle_invoice</code>. This page polls automatically every 2.5 seconds.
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
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-[14px] font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                      >
                        <Upload className="h-4 w-4" aria-hidden="true" />
                        <span>Are you the creator? Load .latchkey</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PAID / SETTLED STATE */}
            {status === "Paid" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2
                    className={`font-serif text-[24px] font-medium leading-[1.2] ${
                      decryptError
                        ? "text-[var(--danger)]"
                        : unsealed
                          ? "text-[var(--settled)]"
                          : "text-[var(--text)]"
                    }`}
                  >
                    {decryptError
                      ? "Client-side verification failed"
                      : unsealed
                        ? "Atomic exchange complete"
                        : autoDecrypting
                          ? "Verifying preimage and decrypting locally…"
                          : "Hold Invoice settled on Fiber"}
                  </h2>
                  {decryptError ? (
                    <ProofStamp label="VERIFICATION FAILED" tone="danger" />
                  ) : unsealed ? (
                    <ProofStamp label="5 / 5 PROOFS VERIFIED" tone="settled" />
                  ) : autoDecrypting ? (
                    <ProofStamp label="DECRYPTING LOCALLY" tone="held" />
                  ) : (
                    <ProofStamp label="SETTLED — AWAITING LOCAL UNLOCK" tone="held" />
                  )}
                </div>

                {decryptError && (
                  <div role="alert" className="rounded-[var(--radius-control)] border border-[var(--danger)] p-3 text-[14px] text-[var(--danger)]">
                    {decryptError}
                  </div>
                )}

                {unsealed ? (
                  <ul className="divide-y divide-[var(--line)] rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] font-mono text-xs">
                    {[
                      "1. Preimage received from Fiber get_payment (32-byte 0x hex)",
                      "2. SHA-256(preimage) === Hold Invoice payment_hash",
                      "3. HKDF-SHA256 derived 256-bit AES-GCM decryption key locally",
                      "4. AES-256-GCM authenticated ciphertext + AAD delivery binding",
                      "5. SHA-256(decrypted file) === committed manifest plaintext_sha256",
                    ].map((step) => (
                      <li key={step} className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <span className="text-[var(--text)]">{step}</span>
                        <span className="shrink-0 font-medium text-[var(--settled)]">PASS</span>
                      </li>
                    ))}
                  </ul>
                ) : autoDecrypting ? (
                  <p className="font-mono text-xs text-[var(--text-muted)]">
                    Checking SHA-256(preimage) === payment_hash and decrypting AES-256-GCM ciphertext in WebCrypto…
                  </p>
                ) : (
                  <p className="text-[15px] text-[var(--text-muted)]">
                    Settled on Fiber. Because payment was sent from an external Fiber wallet (no server-controlled payer node), paste the <code className="font-mono text-xs text-[var(--text)]">payment_preimage</code> learned by your wallet’s <code className="font-mono text-xs text-[var(--text)]">get_payment</code> into the Offline Unlock panel below to decrypt locally.
                  </p>
                )}

                {unsealed && (
                  <div className="flex flex-wrap gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        downloadUint8Array(unsealed.plaintext, delivery.filename, delivery.mimeType)
                      }
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] bg-[var(--settled)] px-6 py-2.5 text-[16px] font-medium text-[var(--surface)] hover:opacity-90"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>Download {delivery.filename}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* CANCELLED / EXPIRED STATE */}
            {(status === "Cancelled" || status === "Expired") && (
              <div className="space-y-3">
                <h2 className="font-serif text-[24px] font-medium leading-[1.2] text-[var(--danger)]">
                  {status === "Cancelled" ? "Hold Invoice cancelled — funds refunded" : "Hold Invoice expired"}
                </h2>
                <p className="text-[15px] text-[var(--text-muted)]">
                  {currentMeta.summary}
                </p>
                <p className="font-mono text-xs text-[var(--text-muted)]">
                  No preimage was revealed and the encrypted ciphertext remains permanently unreadable.
                </p>
              </div>
            )}
          </section>

          {/* Offline Preimage Unlock Panel (Always available; expanded automatically in external-wallet Paid state) */}
          <OfflinePreimagePanel
            delivery={delivery}
            defaultExpanded={status === "Paid" && !unsealed && !autoDecrypting}
            onUnlocked={(res, pre) =>
              applyUnlockedPayload(res, pre, {
                mimeType: delivery.mimeType,
                filename: delivery.filename,
              })
            }
          />
        </div>

        {/* Right Ledger (5 cols): Live Channel Meter, Cryptographic Commitments, JSON-RPC Transcript */}
        <aside className="lg:col-span-5 space-y-6">
          {data.channelSnapshot && (
            <ChannelMeter
              snapshot={data.channelSnapshot}
              mode={data.capabilities.mode}
              caption={
                status === "Received"
                  ? `${delivery.amountCkb} CKB is locked inside the active HTLC pending preimage settlement.`
                  : undefined
              }
            />
          )}

          {/* Cryptographic Commitments Table */}
          <section className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-[20px] font-medium leading-[1.2]">
                Cryptographic Commitments
              </h2>
              <ShieldCheck className="h-4 w-4 text-[var(--settled)]" aria-hidden="true" />
            </div>

            <dl className="divide-y divide-[var(--line)] text-[13px]">
              <div className="py-2.5">
                <dt className="text-[var(--text-muted)]">Hold Invoice payment_hash (SHA-256)</dt>
                <dd className="mt-1 font-mono text-xs text-[var(--text)] break-all">
                  {delivery.paymentHash}
                </dd>
              </div>
              <div className="py-2.5">
                <dt className="text-[var(--text-muted)]">Plaintext file SHA-256 commitment</dt>
                <dd className="mt-1 font-mono text-xs text-[var(--text)] break-all">
                  {delivery.plaintextSha256}
                </dd>
              </div>
              <div className="py-2.5">
                <dt className="text-[var(--text-muted)]">Cipher & key derivation</dt>
                <dd className="mt-1 font-mono text-xs text-[var(--text)]">
                  AES-256-GCM with HKDF-SHA256 and manifest-bound AAD
                </dd>
              </div>
              <div className="py-2.5">
                <dt className="text-[var(--text-muted)]">Final HTLC timelock delta</dt>
                <dd className="mt-1 font-mono text-xs tabular-nums text-[var(--text)]">
                  {Math.round(delivery.finalExpiryDeltaMs / 3_600_000)}h ({delivery.finalExpiryDeltaMs.toLocaleString()} ms)
                </dd>
              </div>
              <div className="py-2.5">
                <dt className="text-[var(--text-muted)]">Revealed payment_preimage</dt>
                <dd className="mt-1 font-mono text-xs break-all text-[var(--settled)]">
                  {revealedPreimage || paymentState?.paymentPreimage || (
                    <span className="text-[var(--text-muted)]">
                      Withheld until creator executes settle_invoice
                    </span>
                  )}
                </dd>
              </div>
              <div className="py-2.5">
                <dt className="text-[var(--text-muted)]">Payer Fiber payment status</dt>
                <dd className="mt-1 font-mono text-xs text-[var(--text)]">
                  {paymentState
                    ? `${paymentState.status} (fee: ${shannonsToCkb(paymentState.feeShannons)} CKB)`
                    : "No payment dispatched yet"}
                </dd>
              </div>
            </dl>

            {creatorKey && (
              <div className="border-t border-[var(--line)] pt-3">
                <button
                  type="button"
                  onClick={handleDownloadRecoveryKey}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] px-4 py-2 text-[14px] font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>Export Creator Recovery Key (.latchkey)</span>
                </button>
              </div>
            )}
          </section>

          <RpcTranscript entries={delivery.rpcLog} />
        </aside>
      </div>
    </div>
  );
}
