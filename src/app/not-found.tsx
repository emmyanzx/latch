import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { ProofStamp } from "@/components/ProofStamp";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 sm:px-8 py-16">
        <div className="max-w-xl border border-[var(--line)] rounded-[var(--radius-panel)] bg-[var(--surface)] p-8">
          <div className="mb-4">
            <ProofStamp label="404 MANIFEST ABSENT" tone="danger" />
          </div>
          <h1 className="text-3xl font-medium tracking-[-0.02em] leading-[1.15]">
            Delivery manifest not found
          </h1>
          <p className="mt-3 text-[17px] text-[var(--text-muted)] max-w-[58ch]">
            This unlisted capability link may have expired, been mistyped, or belongs to a different local Fiber storage directory.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent)] px-5 py-2.5 text-[15px] font-medium text-[var(--surface)] hover:bg-[var(--accent-hover)]"
            >
              Return to Dispatch Desk
            </Link>
            <Link
              href="/deliveries"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-5 py-2.5 text-[15px] font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              View Local Ledger
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
