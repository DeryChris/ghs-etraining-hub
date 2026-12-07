"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { ChartTooltip } from "@/components/charts/recharts/chart-tooltip";
import { CHART_MOTION, useInView, useReducedMotion } from "@/components/charts/recharts/use-chart-motion";

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

/**
 * A composition of one measure, in one unit.
 *
 * The donut answers "how is this total made up" — shares of opens across
 * Programme Areas, or published materials by type. It is never used to sit two
 * different measures next to each other: a ring whose arcs are "opens",
 * "downloads" and "readers" would be a single picture of three incompatible
 * things, and the percentages would be arithmetic on units that cannot be added.
 *
 * The centre carries the total the arcs actually sum to, and the legend repeats
 * every slice with its number and share — so the chart is readable with colour
 * ignored, which is also what the data table underneath is for.
 */
export function EngagementDonut({
  slices,
  centreLabel,
  unit,
  height = 260,
}: {
  slices: DonutSlice[];
  centreLabel: string;
  unit?: string;
  height?: number;
}) {
  const reduced = useReducedMotion();
  const { ref, inView } = useInView<HTMLDivElement>();

  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const data = slices.map((slice) => ({ ...slice, share: total > 0 ? (slice.value / total) * 100 : 0 }));

  return (
    <div ref={ref} className="grid gap-4 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)] sm:items-center">
      <div className="relative mx-auto w-full max-w-[220px]" style={{ height }}>
        {inView && (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Tooltip content={<ChartTooltip unit={unit} />} />
              <Pie
                data={data}
                dataKey="value"
                nameKey="label"
                innerRadius="62%"
                outerRadius="92%"
                paddingAngle={2}
                cornerRadius={6}
                startAngle={90}
                endAngle={-270}
                stroke="none"
                isAnimationActive={inView && !reduced}
                animationDuration={CHART_MOTION.duration}
                animationBegin={CHART_MOTION.begin}
                animationEasing={CHART_MOTION.easing}
              >
                {data.map((slice) => (
                  <Cell key={slice.label} fill={slice.color} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        )}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-extrabold tabular-nums tracking-tight text-ink">
            {total >= 10_000 ? `${(total / 1000).toFixed(1)}k` : total.toLocaleString("en-GB")}
          </span>
          <span className="mt-0.5 max-w-[9rem] text-[11px] font-semibold uppercase tracking-[0.11em] text-ink-muted">
            {centreLabel}
          </span>
        </div>
      </div>

      <ul className="space-y-2.5">
        {data.map((slice) => (
          <li key={slice.label} className="flex items-center gap-2.5 text-sm">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: slice.color }} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-ink" title={slice.label}>
              {slice.label}
            </span>
            <span className="shrink-0 tabular-nums text-ink-muted">
              {slice.value.toLocaleString("en-GB")}
            </span>
            <span className="w-11 shrink-0 text-right text-xs font-semibold tabular-nums text-ink">
              {Math.round(slice.share)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
