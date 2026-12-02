"use client";

import { cn } from "@/lib/utils";

/*
 * What the menu still draws on itself: the flag's three bands, as a hairline
 * under the wordmark.
 *
 * The rail used to carry two more layers — a repeating ECG trace down its length
 * and a cross-in-ring seal at its foot. Both were medical decoration on a
 * records system, both were painted under 12% opacity to stay out of the way,
 * and both cost a composited SVG layer on every page. The gradient, the wash and
 * the flag rule are the whole of it now.
 */

/** The flag's three bands, as a hairline under the mark. */
export function SidebarFlagLine({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("flex h-[3px] w-full overflow-hidden rounded-full", className)}>
      <span className="h-full flex-1 bg-ghs-red" />
      <span className="h-full flex-1 bg-ghs-gold" />
      <span className="h-full flex-1 bg-white/70" />
    </span>
  );
}
