import { AppHeader } from "@/components/AppHeader";
import { NodesConsoleClient } from "@/components/NodesConsoleClient";
import { getRuntime } from "@/lib/runtime";

export const dynamic = "force-dynamic";

export default function NodesPage() {
  const { fiber } = getRuntime();
  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader initialMode={fiber.capabilities.mode} />
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 sm:px-8 py-10">
        <NodesConsoleClient />
      </main>
    </div>
  );
}
