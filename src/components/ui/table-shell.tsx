import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The container a data table lives in.
 *
 * Two rules, learned from the directory page:
 *
 * 1. **No fixed height.** A table is as tall as its rows. A container with a
 *    `max-h` either scrolls a page of results into a letterbox or, worse, clips
 *    the last row. The only scroll region here is horizontal, and only when the
 *    columns genuinely cannot fit the width available.
 * 2. **No hard pixel minimum on the table.** `min-w-[980px]` forced a horizontal
 *    scrollbar on a laptop that had room for the columns, because the number was
 *    chosen for a different screen. Cells wrap and truncate instead, and the
 *    table takes the width it is given.
 *
 * Menus and dialogs must not be rendered inside the scrolling box — they portal
 * out (see `RowMenu`). Anything that needs to escape is a sibling of this shell.
 */
export function TableShell({
  children,
  className,
  /** Set when the table has a fixed set of narrow columns and should not scroll at all. */
  scroll = true,
  label,
}: {
  children: ReactNode;
  className?: string;
  scroll?: boolean;
  /** Describes the region for assistive technology when the caption is not enough. */
  label?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-card border border-hairline bg-surface shadow-panel",
        scroll && "overflow-x-auto",
        className,
      )}
      role={label ? "region" : undefined}
      aria-label={label}
      tabIndex={scroll ? 0 : undefined}
    >
      <table className="w-full min-w-full border-collapse text-sm">{children}</table>
    </div>
  );
}
