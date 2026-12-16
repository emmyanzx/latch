"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

interface HealthSummary {
  mode: "live" | "sandbox";
  hasPayerNode: boolean;
  currency: string;
  storageBackend: string;
}

const NAV_ITEMS = [
  { href: "/", label: "Dispatch" },
  { href: "/deliveries", label: "Deliveries" },
  { href: "/nodes", label: "Nodes" },
] as const;

export function AppHeader({ initialMode }: { initialMode?: "live" | "sandbox" }) {
  const pathname = usePathname();
  const [health, setHealth] = useState<HealthSummary | null>(
    initialMode
      ? { mode: initialMode, hasPayerNode: true, currency: "Fibt", storageBackend: "filesystem" }
      : null,
  );

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: HealthSummary | null) => {
        if (active && data) setHealth(data);
      })
      .catch(() => {
        // Keep initial indicator if health check is temporarily unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  const isLive = health?.mode === "live";
  const modeLabel = isLive
    ? health?.hasPayerNode
      ? "Live Fiber v0.10.1 (Dual-Node)"
      : "Live Fiber v0.10.1 (Creator Node)"
    : "Fiber Testnet Sandbox (Simulated Channel, Real AES-256-GCM)";

  return (
    <header className="border-b border-[var(--line)] bg-[var(--surface)]">
      <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 sm:px-8 py-3">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2.5 text-[var(--text)] no-underline"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-control)] border border-[var(--text)] font-mono text-xs font-medium"
            >
              LT
            </span>
            <span className="font-serif text-[22px] font-medium tracking-[-0.02em]">
              Latch
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const current =
                item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  className={`inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] px-3 text-[15px] font-medium no-underline ${
                    current
                      ? "bg-[var(--surface-subtle)] text-[var(--text)]"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <Link
          href="/nodes"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs text-[var(--text)] no-underline hover:bg-[var(--surface-subtle)]"
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              isLive ? "bg-[var(--settled)]" : "bg-[var(--held)]"
            }`}
          />
          <span>{modeLabel}</span>
        </Link>
      </div>
    </header>
  );
}
