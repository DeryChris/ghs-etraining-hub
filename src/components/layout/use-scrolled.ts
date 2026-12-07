"use client";

import { useEffect, useState } from "react";

/**
 * True once the page has scrolled past `threshold`.
 *
 * The public header rises off the page and takes a panel when content passes
 * under it; the signed-in headers do the same, so the bar behaves the same way
 * wherever you are.
 */
export function useScrolled(threshold = 8): boolean {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > threshold);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);

  return scrolled;
}
