"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

/**
 * Once-only IntersectionObserver scroll reveal animating strictly compositor props
 * (transform + opacity). Keeps high baseline opacity so dark/light cards never
 * look washed out during fast scrolls, and honors reduced motion.
 */
export function ScrollReveal({
  children,
  delayMs = 0,
  className = "",
}: {
  children: ReactNode;
  delayMs?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    ) {
      setVisible(true);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight + 300) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(el);
            break;
          }
        }
      },
      { threshold: 0.01, rootMargin: "300px 0px 300px 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{
        transitionProperty: "opacity, transform",
        transitionDuration: "220ms",
        transitionTimingFunction: "ease-out",
        transitionDelay: visible ? `${delayMs}ms` : "0ms",
        opacity: visible ? 1 : 0.96,
        transform: visible ? "translate3d(0, 0, 0)" : "translate3d(0, 8px, 0)",
      }}
      className={className}
    >
      {children}
    </div>
  );
}
