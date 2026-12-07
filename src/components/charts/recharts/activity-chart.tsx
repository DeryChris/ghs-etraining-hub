"use client";

import { useId } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltip } from "@/components/charts/recharts/chart-tooltip";
import { CHART_MOTION, useInView, useReducedMotion } from "@/components/charts/recharts/use-chart-motion";

export interface ActivitySeries {
  key: string;
  label: string;
  color: string;
  values: number[];
}

/**
 * The page's main trend chart: one row per bucket, one line per measure.
 *
 * A line is drawn rather than a bar because the question is shape over time — is
 * delivery rising, flat, or falling off after a peak — and because three stacked
 * bars per month (held, planned, cancelled) read as one tall column with colours
 * in it, which is exactly the impression the data must not give: a cancelled
 * training is not a held one with a different coat on.
 *
 * The fill under each line is the same number, at 12% — it makes the chart legible
 * on a projector without turning three crossing series into mud.
 */
export function ActivityChart({
  points,
  series,
  height = 300,
  unit = "records",
}: {
  points: { key: string; label: string }[];
  series: ActivitySeries[];
  height?: number;
  unit?: string;
}) {
  const gradientId = useId().replace(/:/g, "");
  const reduced = useReducedMotion();
  const { ref, inView } = useInView<HTMLDivElement>();
  const animate = inView && !reduced && points.length > 1;

  const data = points.map((point, index) => {
    const row: Record<string, string | number> = { label: point.label };
    for (const item of series) row[item.key] = item.values[index] ?? 0;
    return row;
  });

  return (
    <div ref={ref} style={{ height }} className="w-full">
      {inView && (
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <defs>
              {series.map((item) => (
                <linearGradient key={item.key} id={`${gradientId}-${item.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={item.color} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={item.color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid stroke="var(--color-hairline)" strokeDasharray="3 6" vertical={false} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "var(--color-ink-muted)" }}
              interval="preserveStartEnd"
              minTickGap={18}
              dy={6}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={44}
              tick={{ fontSize: 11, fill: "var(--color-ink-muted)" }}
              allowDecimals={false}
            />
            <Tooltip
              content={<ChartTooltip unit={unit} />}
              cursor={{ stroke: "var(--color-hairline)", strokeWidth: 1 }}
            />
            {series.map((item, index) => (
              <Area
                key={`${item.key}-fill`}
                type="monotone"
                dataKey={item.key}
                stroke="none"
                fill={`url(#${gradientId}-${item.key})`}
                isAnimationActive={animate}
                animationDuration={CHART_MOTION.duration}
                animationBegin={CHART_MOTION.begin + index * CHART_MOTION.stagger}
                animationEasing={CHART_MOTION.easing}
                activeDot={false}
              />
            ))}
            {series.map((item, index) => (
              <Line
                key={item.key}
                type="monotone"
                dataKey={item.key}
                name={item.label}
                stroke={item.color}
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--color-surface)" }}
                isAnimationActive={animate}
                animationDuration={CHART_MOTION.duration}
                animationBegin={CHART_MOTION.begin + index * CHART_MOTION.stagger}
                animationEasing={CHART_MOTION.easing}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
