"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck,
  ClipboardCheck,
  Download,
  Eye,
  Gauge,
  Info,
  Minus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { useCountUp, useReducedMotion } from "@/components/charts/recharts/use-chart-motion";
import { cn } from "@/lib/utils";

/**
 * A headline figure with its own trend and sparkline.
 *
 * The icon arrives as a **name**, not as a component: this is a client component,
 * and a server component cannot hand a function across the boundary. The map below
 * is the boundary rule made explicit.
 *
 * The number counts up once on arrival — or straight to the value when the reader
 * has asked for less movement — and the sparkline is drawn in the same accent as
 * the card. Colour marks *which measure* this is; it never encodes the size of the
 * figure, which the number itself does.
 */
const ICONS: Record<string, LucideIcon> = {
  records: ClipboardCheck,
  held: CalendarCheck,
  attendees: Users,
  opens: Eye,
  downloads: Download,
  library: Eye,
  recorded: ClipboardCheck,
  average: Gauge,
};

export interface KpiTrendCardProps {
  icon: keyof typeof ICONS | string;
  label: string;
  value: number;
  /** Rendered instead of the counting number when the figure is not a number ("—"). */
  valueText?: string;
  hint?: string;
  /** Percentage change against the comparison period. */
  delta?: number | null;
  /** Wording for a comparison with no baseline ("New activity"). */
  deltaLabel?: string | null;
  /** What the comparison was, in words, for the chip's screen-reader text. */
  comparedWith?: string;
  spark?: number[];
  /** CSS colour for the accent. */
  color: string;
  /** What this measures, in one sentence — shown on hover and read by screen readers. */
  definition?: string;
  className?: string;
}

function Spark({ values, color }: { values: number[]; color: string }) {
  const reduced = useReducedMotion();
  if (values.length < 2) return <span className="h-10" aria-hidden />;
  const data = values.map((value, index) => ({ index, value }));

  return (
    <div className="h-10 w-24" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`spark-${color.replace(/[^a-z0-9]/gi, "")}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.3} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            fill={`url(#spark-${color.replace(/[^a-z0-9]/gi, "")})`}
            dot={false}
            isAnimationActive={!reduced}
            animationDuration={700}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function KpiTrendCard({
  icon,
  label,
  value,
  valueText,
  hint,
  delta,
  deltaLabel,
  comparedWith,
  spark,
  color,
  definition,
  className,
}: KpiTrendCardProps) {
  const reduced = useReducedMotion();
  const shown = useCountUp(value, reduced);
  const Icon = ICONS[icon] ?? ClipboardCheck;
  const hasChange = typeof delta === "number" || Boolean(deltaLabel);
  const up = (delta ?? 0) >= 0;

  return (
    <div
      className={cn(
        "relative isolate flex h-full min-h-[168px] flex-col overflow-hidden rounded-card border border-hairline bg-surface p-5 shadow-panel transition-[border-color,box-shadow,transform] duration-base hover:-translate-y-0.5 hover:shadow-lift",
        className,
      )}
    >
      {/* A hairline of the measure's colour: identity, not magnitude. */}
      <span
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ background: `linear-gradient(90deg, ${color}, color-mix(in srgb, ${color} 25%, transparent))` }}
        aria-hidden
      />

      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-ink-muted">
          {label}
          {definition && (
            <span
              className="ml-1.5 inline-flex translate-y-px items-center text-ink-muted/70"
              title={definition}
              aria-label={definition}
              role="img"
            >
              <Info className="h-3 w-3" />
            </span>
          )}
        </p>
        <span
          className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-control min-[380px]:inline-flex"
          style={{ backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`, color }}
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden />
        </span>
      </div>

      <p className="mt-3 break-words text-3xl font-extrabold leading-none tracking-tight text-ink tabular-nums sm:text-4xl">
        {valueText ?? shown.toLocaleString("en-GB")}
      </p>

      {hint && <p className="mt-2 text-xs leading-relaxed text-ink-muted">{hint}</p>}

      <div className="mt-auto flex items-end justify-between gap-3 pt-3">
        <Spark values={spark ?? []} color={color} />
        {hasChange && (
          <span
            className={cn(
              "inline-flex min-h-7 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold",
              typeof delta === "number" && up ? "text-primary" : "text-ink-muted",
            )}
            style={
              typeof delta === "number" && up
                ? { backgroundColor: "color-mix(in srgb, var(--color-primary) 12%, transparent)" }
                : { backgroundColor: "var(--color-surface-2)" }
            }
          >
            {typeof delta === "number" ? (
              up ? (
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" aria-hidden />
              )
            ) : (
              <Minus className="h-3.5 w-3.5" aria-hidden />
            )}
            {typeof delta === "number" ? `${Math.abs(delta).toFixed(1)}%` : deltaLabel}
            <span className="sr-only"> versus {comparedWith ?? "the comparison period"}</span>
          </span>
        )}
      </div>
    </div>
  );
}
