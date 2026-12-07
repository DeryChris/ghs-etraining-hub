import type { ReactNode } from "react";
import { CalendarRange } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The frame every analytics chart sits in.
 *
 * It carries the four things a chart cannot say for itself — what it is, what
 * period it covers, what the colours mean, and the numbers behind it — so no
 * individual chart has to remember. The range is a chip rather than a sentence:
 * with the period chosen at the top of the page, every card still has to be
 * unambiguous when it is screenshotted on its own.
 *
 * The table is a real disclosure, not a hidden accessibility checkbox: a reader
 * who wants the figures opens "The numbers" and gets them, and a screen reader gets
 * the same table whether it is open or closed.
 */
export interface LegendItem {
  label: string;
  color: string;
}

export function ChartFrame({
  title,
  description,
  rangeLabel,
  legend,
  accent,
  actions,
  children,
  table,
  footnote,
  className,
}: {
  title: string;
  description?: string;
  /** The active reporting period, in words. */
  rangeLabel?: string;
  legend?: LegendItem[];
  /** A CSS colour for the heading marker. */
  accent?: string;
  actions?: ReactNode;
  children: ReactNode;
  table: { head: string[]; rows: (string | number)[][] };
  footnote?: string;
  className?: string;
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        "flex flex-col rounded-card border border-hairline bg-surface p-5 shadow-panel transition-shadow duration-base hover:shadow-lift",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-bold tracking-tight text-ink">
            {accent && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: accent }} aria-hidden />}
            {title}
          </h2>
          {description && <p className="mt-1 max-w-[62ch] text-sm leading-relaxed text-ink-muted">{description}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          {rangeLabel && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface-2 px-2.5 py-1 text-[11px] font-semibold text-ink-muted">
              <CalendarRange className="h-3 w-3" aria-hidden />
              {rangeLabel}
            </span>
          )}
        </div>
      </div>

      {legend && legend.length > 1 && (
        <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
          {legend.map((item) => (
            <li key={item.label} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} aria-hidden />
              {item.label}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex-1">{children}</div>

      {footnote && <p className="mt-3 text-xs leading-relaxed text-ink-muted">{footnote}</p>}

      <details className="mt-4 border-t border-hairline/60 pt-3">
        <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
          The numbers
        </summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-hairline/60">
                {table.head.map((heading) => (
                  <th key={heading} scope="col" className="py-1.5 pr-3 font-semibold text-ink-muted">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, index) => (
                <tr key={index} className="border-b border-hairline/30 last:border-0">
                  {row.map((cell, cellIndex) => (
                    <td
                      key={cellIndex}
                      className={cn("py-1.5 pr-3 tabular-nums", cellIndex === 0 ? "text-ink" : "text-ink-muted")}
                    >
                      {typeof cell === "number" ? cell.toLocaleString("en-GB") : cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
