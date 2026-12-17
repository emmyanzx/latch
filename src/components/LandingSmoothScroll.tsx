"use client";

import { useEffect } from "react";

/**
 * Lightweight, responsive wheel-inertia smoothing scoped strictly to the Landing Page (/).
 * - Only activates on desktop fine-pointer mouse wheels (never hijacks touch/trackpad gestures
 *   that already have OS inertia, or scrollable inner containers).
 * - Uses a strict rAF stop condition so zero frames run while idle.
 * - Honors prefers-reduced-motion: reduce and stays out of /dispatch, /d/[id], /deliveries, /nodes.
 */
export function LandingSmoothScroll() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;

    let currentY = window.scrollY;
    let targetY = window.scrollY;
    let rafId: number | null = null;
    let animating = false;
    let lastTime = 0;

    // Frame-rate independent exponential damping (feels identical on 60Hz, 120Hz, 144Hz+)
    const DAMPING = 9.5;

    function maxScrollY(): number {
      return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    }

    function stop() {
      animating = false;
      lastTime = 0;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function step(now: number) {
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 1 / 60;
      lastTime = now;
      const diff = targetY - currentY;
      if (Math.abs(diff) < 0.5) {
        currentY = targetY;
        window.scrollTo({ top: currentY, behavior: "instant" as ScrollBehavior });
        stop();
        return;
      }
      const alpha = 1 - Math.exp(-DAMPING * dt);
      currentY += diff * alpha;
      window.scrollTo({ top: currentY, behavior: "instant" as ScrollBehavior });
      rafId = requestAnimationFrame(step);
    }

    function hasScrollableParent(el: EventTarget | null): boolean {
      let node = el instanceof HTMLElement ? el : null;
      while (node && node !== document.body && node !== document.documentElement) {
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        if (
          (overflowY === "auto" || overflowY === "scroll") &&
          node.scrollHeight > node.clientHeight + 2
        ) {
          return true;
        }
        node = node.parentElement;
      }
      return false;
    }

    function onWheel(e: WheelEvent) {
      // Allow browser zoom (Ctrl/Meta+wheel), horizontal wheels, or inner scroll containers
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (hasScrollableParent(e.target)) return;

      e.preventDefault();

      // Normalize line/page delta modes cleanly into pixels
      let deltaPx = e.deltaY;
      if (e.deltaMode === 1) deltaPx *= 36;
      else if (e.deltaMode === 2) deltaPx *= window.innerHeight;

      if (!animating) {
        currentY = window.scrollY;
        targetY = currentY;
      }

      targetY = Math.max(0, Math.min(maxScrollY(), targetY + deltaPx * 1.05));

      if (!animating) {
        animating = true;
        rafId = requestAnimationFrame(step);
      }
    }

    // Keep synced if user drags scrollbar, uses keyboard arrows/PageDown, or jumps via hash link
    function onNativeScroll() {
      if (!animating) {
        currentY = window.scrollY;
        targetY = window.scrollY;
      }
    }

    function onInterrupt() {
      stop();
      currentY = window.scrollY;
      targetY = window.scrollY;
    }

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("scroll", onNativeScroll, { passive: true });
    window.addEventListener("mousedown", onInterrupt, { passive: true });
    window.addEventListener("keydown", onInterrupt, { passive: true });
    window.addEventListener("touchstart", onInterrupt, { passive: true });

    return () => {
      stop();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onNativeScroll);
      window.removeEventListener("mousedown", onInterrupt);
      window.removeEventListener("keydown", onInterrupt);
      window.removeEventListener("touchstart", onInterrupt);
    };
  }, []);

  return null;
}
