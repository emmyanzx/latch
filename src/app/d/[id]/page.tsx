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
    <div className="min-h-screen flex flex-col">
      <AppHeader initialMode={fiber.capabilities.mode} />
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 sm:px-8 py-8">
        <Suspense
          fallback={
            <div className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-10 text-[var(--text-muted)]">
              Loading delivery vault…
            </div>
          }
        >
          <DeliveryVaultClient deliveryId={id} />
        </Suspense>
      </main>
    </div>
  );
}
