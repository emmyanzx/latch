import { AppHeader } from "@/components/AppHeader";
import { DeliveriesLedgerClient } from "@/components/DeliveriesLedgerClient";
import { getRuntime } from "@/lib/runtime";

export const dynamic = "force-dynamic";

export default function DeliveriesPage() {
  const { fiber } = getRuntime();
  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader initialMode={fiber.capabilities.mode} />
      <main className="flex-1">
        <DeliveriesLedgerClient />
      </main>
    </div>
  );
}
