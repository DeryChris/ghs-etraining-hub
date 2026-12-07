import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The container a data table lives in.
 *
 * No fixed height: a table is as tall as its rows, so a `max-h` would clip the
 * last one. No hard pixel minimum either — `min-w-[980px]` forced a scrollbar on
 * a laptop with room to spare. The only scroll region is horizontal, and only
 * when the columns genuinely cannot fit. Menus and dialogs portal out (see
 * `RowMenu`); nothing that must escape the box is rendered inside it.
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
