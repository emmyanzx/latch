"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ThemeToggle } from "./ThemeToggle";

interface HealthSummary {
  mode: "live" | "sandbox";
  hasPayerNode: boolean;
  currency: string;
  storageBackend: string;
}

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/dispatch", label: "New Delivery" },
  { href: "/deliveries", label: "History" },
  { href: "/nodes", label: "Fiber Nodes" },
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

    function onModeChanged(event: Event) {
      const detail = (event as CustomEvent<HealthSummary>).detail;
      if (active && detail) {
        setHealth(detail);
      }
    }

    window.addEventListener("latch:mode-changed", onModeChanged);
    return () => {
      active = false;
      window.removeEventListener("latch:mode-changed", onModeChanged);
    };
  }, []);

  const isLive = health?.mode === "live";
  const isHome = pathname === "/";
  const modeLabel = isLive
    ? health?.hasPayerNode
      ? "Live Fiber (2 Nodes)"
      : "Live Fiber Node"
    : "Demo Sandbox";

  return (
    <header className="print:hidden sticky top-0 z-30 border-b border-[var(--line)]/80 bg-[var(--bg)]/90 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 sm:px-8 py-3">
        {/* Left: Calm Editorial Wordmark */}
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 text-[var(--text)] no-underline"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--held-solid)] font-mono text-[11px] font-semibold text-white"
          >
            L
          </span>
          <span className="font-serif text-[24px] font-medium tracking-[-0.02em] text-[var(--text)]">
            Latch
          </span>
        </Link>

        {/* Center: Soft Floating Capsule Navbar (Mindly-inspired) */}
        <nav
          aria-label="Primary navigation"
          className="order-3 sm:order-2 mx-auto sm:mx-0 flex items-center gap-0.5 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] p-1"
        >
          {NAV_ITEMS.map((item) => {
            const current =
              item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={`inline-flex min-h-[38px] items-center whitespace-nowrap rounded-full px-2.5 sm:px-4 text-[12.5px] sm:text-[14px] font-medium no-underline ${
                  current
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Theme Toggle + Live Status Pill + Action Pill on Home */}
        <div className="order-2 sm:order-3 flex items-center gap-2">
          <ThemeToggle />

          <Link
            href="/nodes"
            className="hidden md:inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--text-muted)] no-underline hover:text-[var(--text)]"
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                isLive ? "bg-[var(--settled)]" : "bg-[var(--held)]"
              }`}
            />
            <span>{modeLabel}</span>
          </Link>

          {isHome ? (
            <Link
              href="/dispatch"
              className="airy-pill-primary inline-flex min-h-[42px] items-center gap-1.5 px-4 sm:px-5 py-2 text-[14px] font-medium no-underline"
            >
              <span>Create a Delivery</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : (
            <Link
              href="/nodes"
              className="md:hidden inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--text)] no-underline"
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  isLive ? "bg-[var(--settled)]" : "bg-[var(--held)]"
                }`}
              />
              <span>{isLive ? "Live Fiber" : "Sandbox"}</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
