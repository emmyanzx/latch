import { AppHeader } from "@/components/AppHeader";
import { NodesConsoleClient } from "@/components/NodesConsoleClient";
import { getRuntime } from "@/lib/runtime";

export const dynamic = "force-dynamic";

export default function NodesPage() {
  const { fiber } = getRuntime();
  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader initialMode={fiber.capabilities.mode} />
      <main className="flex-1">
        <NodesConsoleClient />
      </main>
    </div>
  );
}
