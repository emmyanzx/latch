import { AppHeader } from "@/components/AppHeader";
import { DeliveriesLedgerClient } from "@/components/DeliveriesLedgerClient";
import { getRuntime } from "@/lib/runtime";

export const dynamic = "force-dynamic";

export default function DeliveriesPage() {
  const { fiber } = getRuntime();
  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader initialMode={fiber.capabilities.mode} />
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 sm:px-8 py-10">
        <DeliveriesLedgerClient />
      </main>
    </div>
  );
}
