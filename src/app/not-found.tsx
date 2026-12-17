import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { ProofStamp } from "@/components/ProofStamp";
import { VoucherBarcode } from "@/components/VoucherBarcode";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <AppHeader />
      <main className="mx-auto w-full max-w-[1220px] flex-1 px-4 sm:px-8 py-16">
        <div className="airy-card max-w-xl overflow-hidden">
          <div className="p-8">
            <div className="mb-4">
              <ProofStamp label="404 Not Found" tone="danger" />
            </div>
            <h1 className="font-serif text-[32px] font-normal tracking-[-0.02em] leading-[1.12]">
              We couldn’t find that <span className="italic">delivery link.</span>
            </h1>
            <p className="mt-3 text-[16px] text-[var(--text-muted)] max-w-[54ch]">
              This private link may have expired, been mistyped, or only exists on another device.
            </p>
          </div>
          <div className="voucher-tear bg-[var(--bg)]/70 px-8 py-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-3">
              <Link
                href="/dispatch"
                className="airy-pill-primary inline-flex min-h-[44px] items-center justify-center px-5 py-2.5 text-[14px] font-medium no-underline"
              >
                Create a Delivery
              </Link>
              <Link
                href="/deliveries"
                className="airy-pill-secondary inline-flex min-h-[44px] items-center justify-center px-5 py-2.5 text-[14px] font-medium no-underline"
              >
                View History
              </Link>
            </div>
            <div className="w-[110px] text-[var(--text)] opacity-75">
              <VoucherBarcode seed="404-link-not-found" compact />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
