import { Suspense } from "react";
import { AppHeader } from "@/components/AppHeader";
import { DeliveryVaultClient } from "@/components/DeliveryVaultClient";
import { getRuntime } from "@/lib/runtime";

export const dynamic = "force-dynamic";

export default async function DeliveryVaultPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { fiber } = getRuntime();

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <AppHeader initialMode={fiber.capabilities.mode} />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-[1220px] px-4 sm:px-8 py-12">
              <div className="airy-card p-10 font-mono text-sm text-[var(--text-muted)]">
                Loading delivery and payment status…
              </div>
            </div>
          }
        >
          <DeliveryVaultClient deliveryId={id} />
        </Suspense>
      </main>
    </div>
  );
}
