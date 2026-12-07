"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export interface SectionLink {
  id: string;
  label: string;
  /** A count shown beside the label, where one is worth knowing from the tab. */
  count?: number;
}

/**
 * The page's own navigation, pinned under the header.
 *
 * A training record is four different jobs — read it, get the files, check the
 * roster, join the discussion — and scrolling past three of them to reach the
 * fourth is the thing that made the old page feel like a wall of forms. The tabs
 * are anchors, so a link to `#attendance` still works without JavaScript, and the
 * scroll spy only moves the highlight.
 *
 * The rule for "which tab is current" is the last section whose top has passed
 * under the bars, not whichever section is largest on screen. With sections of
 * very different heights the second rule jumps about while scrolling; this one
 * only ever moves forward or back.
 */
export function SectionNav({ items, offset = 150 }: { items: SectionLink[]; offset?: number }) {
  const [active, setActive] = useState(items[0]?.id ?? "");

  useEffect(() => {
    let frame = 0;

    function measure() {
      frame = 0;
      let current = items[0]?.id ?? "";
      for (const item of items) {
        const element = document.getElementById(item.id);
        if (!element) continue;
        if (element.getBoundingClientRect().top <= offset) current = item.id;
      }
      setActive(current);
    }

    function onScroll() {
      if (frame) return;
      frame = window.requestAnimationFrame(measure);
    }

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [items, offset]);

  return (
    <nav aria-label="Sections of this training" className="sticky top-[4.75rem] z-20 py-1">
      <ul className="glass flex gap-1 overflow-x-auto rounded-[var(--radius-pill)] border border-hairline p-1 shadow-panel">
        {items.map((item) => {
          const current = item.id === active;
          return (
            <li key={item.id} className="flex-1">
              <a
                href={`#${item.id}`}
                aria-current={current ? "true" : undefined}
                className={cn(
                  "flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-pill)] px-3 text-[13px] font-semibold transition-colors duration-fast",
                  current ? "bg-primary text-primary-ink" : "text-ink-muted hover:bg-surface-2 hover:text-ink",
                )}
              >
                {item.label}
                {typeof item.count === "number" && item.count > 0 && (
                  <span
                    className={cn(
                      "rounded-[var(--radius-pill)] px-1.5 text-[11px] tabular-nums",
                      current ? "bg-primary-ink/20" : "bg-surface-2 text-ink-muted",
                    )}
                  >
                    {item.count}
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
