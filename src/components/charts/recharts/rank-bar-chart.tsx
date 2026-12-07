"use client";

import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/charts/recharts/chart-tooltip";
import { CHART_MOTION, useInView, useReducedMotion } from "@/components/charts/recharts/use-chart-motion";

export interface RankBarItem {
  label: string;
  value: number;
  color: string;
  /** The parent in the hierarchy, e.g. the Programme Area above a Programme Field. */
  hint?: string;
}

/**
 * A ranked comparison, one bar per category, longest first.
 *
 * Horizontal because the labels are words — "Nadowli-Kaleo", "Health Promotion" —
 * and a vertical chart would either rotate them or abbreviate them past
 * recognition. Every bar carries its own value at the end, so the chart does not
 * need a gridline to be readable, and colour separates the categories rather than
 * encoding the value: length already does that.
 */
export function RankBarChart({
  items,
  unit,
  labelWidth = 128,
  barSize = 18,
}: {
  items: RankBarItem[];
  unit?: string;
  labelWidth?: number;
  barSize?: number;
}) {
  const reduced = useReducedMotion();
  const { ref, inView } = useInView<HTMLDivElement>();
  const height = Math.max(96, items.length * (barSize + 18) + 8);

  return (
    <div ref={ref} style={{ height }} className="w-full">
      {inView && (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={items} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }}>
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="label"
              width={labelWidth}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: "var(--color-ink)" }}
            />
            <Tooltip content={<ChartTooltip unit={unit} />} cursor={{ fill: "var(--color-surface-2)" }} />
            <Bar
              dataKey="value"
              name={unit ? `Reported ${unit}` : "Value"}
              barSize={barSize}
              radius={[0, 6, 6, 0]}
              isAnimationActive={inView && !reduced}
              animationDuration={CHART_MOTION.duration}
              animationBegin={CHART_MOTION.begin}
              animationEasing={CHART_MOTION.easing}
            >
              {items.map((item) => (
                <Cell key={item.label} fill={item.color} />
              ))}
              <LabelList
                dataKey="value"
                position="right"
                formatter={(value) => (typeof value === "number" ? value.toLocaleString("en-GB") : String(value ?? ""))}
                style={{ fontSize: 12, fontWeight: 700, fill: "var(--color-ink)" }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}

      {/*
        * The same ranking as text, for screen readers and for anything that cannot
        * measure a container: an SVG bar is a picture of a number, and a picture is
        * not the number.
        */}
      <ul className="sr-only">
        {items.map((item) => (
          <li key={`${item.hint ?? ""}:${item.label}`}>
            {item.hint ? `${item.hint}, ` : ""}
            {item.label}: {item.value.toLocaleString("en-GB")}
            {unit ? ` ${unit}` : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}
