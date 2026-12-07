import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A secondary figure: smaller than a KPI card, and honest about its denominator.
 *
 * The primary row answers "how much"; these tiles answer "out of what" —
 * 12 of 34 Programme Fields, 78% of held records carrying a count, 4 of 9 active
 * accounts having signed in. A bare count invites a wrong conclusion ("only 12
 * Fields") when the useful statement is the ratio.
 *
 * A tile never invents a denominator: if the total is missing or zero, the bar is
 * not drawn and the context line says what is actually known. Server-rendered —
 * there is no interaction here, so there is nothing to ship to the browser.
 */
export function StatTile({
  icon: Icon,
  label,
  value,
  context,
  color,
  ratio,
  definition,
  className,
}: {
  icon: LucideIcon;
  label: string;
  value: number | string;
  /** One line of qualification: the denominator, the caveat, or both. */
  context?: string;
  /** CSS colour for the icon chip and the ratio bar. */
  color: string;
  /** Draws a share bar. Ignored when the total is missing or zero. */
  ratio?: { value: number; total: number; unit?: string };
  /** Readable on hover and by assistive technology. */
  definition?: string;
  className?: string;
}) {
  const share =
    ratio && ratio.total > 0 ? Math.max(0, Math.min(100, (ratio.value / ratio.total) * 100)) : null;

  return (
    <div
      className={cn(
        "relative flex h-full flex-col rounded-card border border-hairline bg-surface p-4 shadow-panel transition-[border-color,box-shadow] duration-base hover:shadow-lift",
        className,
      )}
      title={definition}
    >
      <div className="flex items-center gap-2">
        <span
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px]"
          style={{ backgroundColor: `color-mix(in srgb, ${color} 13%, transparent)`, color }}
          aria-hidden
        >
          <Icon className="h-4 w-4" />
        </span>
        <p className="min-w-0 text-[11px] font-semibold uppercase leading-tight tracking-[0.09em] text-ink-muted">
          {label}
        </p>
      </div>

      <p className="mt-2.5 text-2xl font-extrabold leading-none tracking-tight text-ink tabular-nums">
        {typeof value === "number" ? value.toLocaleString("en-GB") : value}
      </p>

      {context && <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">{context}</p>}

      {share !== null && (
        <div className="mt-auto pt-2.5">
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
            <div
              className="h-full rounded-full transition-[width] duration-slow ease-out-quint"
              style={{ width: `${share}%`, backgroundColor: color }}
            />
          </div>
          <span className="sr-only">
            {ratio ? `${ratio.value.toLocaleString("en-GB")} of ${ratio.total.toLocaleString("en-GB")}` : null}
            {ratio?.unit ? ` ${ratio.unit}` : ""}
            {`, ${Math.round(share)}%`}
          </span>
        </div>
      )}
    </div>
  );
}

/** The row the tiles sit in: three across, wrapping cleanly at five or six. */
export function StatTileGrid({ children }: { children: React.ReactNode }) {
  return <section aria-label="Supporting figures" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</section>;
}
