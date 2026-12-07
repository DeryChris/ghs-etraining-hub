"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * Whether this reader has asked for less movement.
 *
 * Read through `useSyncExternalStore` rather than an effect because the answer is
 * available synchronously on the client and the charts need it on their first
 * render: deciding "animate" and then switching it off one frame later would play
 * exactly the animation somebody asked not to see.
 */
const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

/**
 * Draw a chart when it arrives on screen, not when it is parsed.
 *
 * The page has several charts stacked down a phone screen; animating all of them
 * at once means the ones nobody is looking at have finished before they are
 * scrolled to, and the ones being looked at compete with each other. This hands
 * back a ref to attach and a boolean that flips once, when the chart is within a
 * screen of the viewport.
 */
export function useInView<T extends Element>(rootMargin = "160px") {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(
    // No IntersectionObserver (older browsers, some webviews): draw immediately.
    () => typeof window !== "undefined" && !("IntersectionObserver" in window),
  );

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [rootMargin]);

  return { ref, inView };
}

/**
 * A number that climbs to its new value instead of appearing there.
 *
 * It starts from whatever was last on screen, so a period change reads as a
 * movement between two real figures rather than a flicker. With reduced motion it
 * renders the value directly — no frame-by-frame at all.
 */
export function useCountUp(value: number, reduced: boolean, durationMs = 700): number {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);

  useEffect(() => {
    if (reduced) return;
    const from = fromRef.current;
    if (from === value) return;
    const start = performance.now();
    let frame = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      // Ease-out cubic: quick off the mark, settles rather than stops.
      const eased = 1 - (1 - progress) ** 3;
      setDisplay(Math.round(from + (value - from) * eased));
      if (progress < 1) frame = requestAnimationFrame(step);
      else fromRef.current = value;
    };

    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      fromRef.current = value;
    };
  }, [value, reduced, durationMs]);

  return reduced ? value : display;
}

/** The animation length every chart shares, so a page does not animate in five rhythms. */
export const CHART_MOTION = {
  duration: 760,
  easing: "ease-out",
  begin: 80,
  stagger: 90,
} as const;
