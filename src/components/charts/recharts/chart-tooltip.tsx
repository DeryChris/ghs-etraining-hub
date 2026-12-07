"use client";

import type { ReactNode } from "react";

/**
 * One tooltip for every chart on the page.
 *
 * Recharts' default tooltip is a white box with the series colour on a bullet —
 * readable, but it does not say what unit you are looking at, and on Insights the
 * unit is the whole argument ("opens", "records", "reported attendees"). Each
 * entry carries its own name and its own value, formatted with thousands
 * separators, and nothing is ever summed across series here: the tooltip shows the
 * figures that were plotted, not a total the data does not support.
 */
interface TooltipEntry {
  name?: ReactNode;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
}

export function ChartTooltip({
  active,
  payload,
  label,
  unit,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: ReactNode;
  unit?: string;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-control border border-hairline bg-surface px-3 py-2 shadow-lift">
      <p className="text-[11px] font-semibold uppercase tracking-[0.11em] text-ink-muted">{label}</p>
      <ul className="mt-1.5 space-y-1">
        {payload.map((entry) => (
          <li key={String(entry.dataKey ?? entry.name)} className="flex items-center gap-2 text-sm">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: entry.color ?? "var(--chart-1)" }}
              aria-hidden
            />
            <span className="text-ink-muted">{entry.name}</span>
            <span className="ml-auto font-semibold tabular-nums text-ink">
              {typeof entry.value === "number" ? entry.value.toLocaleString("en-GB") : entry.value}
              {unit && <span className="ml-1 text-xs font-normal text-ink-muted">{unit}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
