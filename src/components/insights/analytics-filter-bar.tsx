import Link from "next/link";
import { CalendarRange, Filter, RotateCcw } from "lucide-react";
import type { AnalyticsRange, CompareMode, RangePreset } from "@/lib/analytics-range";
import type { FilterOptions } from "@/lib/server/analytics-queries";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The one place the reporting period and scope are chosen.
 *
 * Everything below this bar answers to it, so it has to be unmistakable what is
 * currently applied: the period is written out in words, not just "12 months",
 * because a rolling window ending today has a different start date every day and
 * two people reading the same screen on different mornings must not compare two
 * different windows thinking they are the same one.
 *
 * Two kinds of control, deliberately:
 *
 *  - **Period and comparison are links.** Choosing one is a navigation, so it is a
 *    URL, it can be bookmarked, shared, and back-buttoned, and it works with no
 *    JavaScript at all.
 *  - **Scope and custom dates are a GET form.** Programme Area, Programme Field,
 *    district and exact dates are applied together, and a native form submit is
 *    the one filter widget that still works on a slow connection with a script
 *    that has not loaded.
 *
 * The Programme Field list is grouped by its parent Programme Area: the hierarchy
 * is in the control, not in a footnote.
 */

const PRESET_LABELS: Record<RangePreset, string> = {
  "7d": "7 days",
  "30d": "30 days",
  "90d": "90 days",
  "6m": "6 months",
  "12m": "12 months",
  ytd: "This year",
  "prev-year": "Last year",
};

const COMPARE_LABELS: Record<CompareMode, string> = {
  "previous-period": "Previous period",
  "previous-year": "Same period last year",
  none: "No comparison",
};

export interface FilterState {
  areaId: string | null;
  fieldId: string | null;
  districtId: string | null;
}

export function analyticsHref(
  section: string,
  range: AnalyticsRange,
  filters: FilterState,
  overrides: { preset?: string; compare?: CompareMode } = {},
): string {
  const params = new URLSearchParams();
  params.set("section", section);

  const preset = overrides.preset ?? range.preset;
  if (preset === "custom") {
    params.set("range", "custom");
    params.set("from", range.from);
    params.set("to", range.to);
  } else {
    params.set("range", preset);
  }

  const compare = overrides.compare ?? range.compare;
  if (compare !== "previous-period") params.set("compare", compare);

  if (filters.areaId) params.set("area", filters.areaId);
  if (filters.fieldId) params.set("field", filters.fieldId);
  if (filters.districtId) params.set("district", filters.districtId);

  return `/insights?${params.toString()}`;
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        "inline-flex min-h-9 items-center rounded-control border px-3 py-1.5 text-xs font-semibold transition-colors duration-fast",
        active
          ? "border-primary/30 bg-primary/10 text-ink"
          : "border-hairline bg-surface text-ink-muted hover:border-primary/30 hover:text-ink",
      )}
    >
      {children}
    </Link>
  );
}

export function AnalyticsFilterBar({
  section,
  range,
  filters,
  options,
  className,
}: {
  section: string;
  range: AnalyticsRange;
  filters: FilterState;
  options: FilterOptions;
  className?: string;
}) {
  const fieldsByParent = new Map<string, { id: string; name: string }[]>();
  for (const field of options.fields) {
    const list = fieldsByParent.get(field.parentId) ?? [];
    list.push({ id: field.id, name: field.name });
    fieldsByParent.set(field.parentId, list);
  }

  const activeCount = [filters.areaId, filters.fieldId, filters.districtId].filter(Boolean).length;

  return (
    <section
      aria-labelledby="analytics-period"
      className={cn("rounded-card border border-hairline bg-surface p-5 shadow-panel", className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="analytics-period" className="flex items-center gap-2 text-sm font-bold text-ink">
            <CalendarRange className="h-4 w-4 text-primary" aria-hidden />
            Reporting period
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-muted">
            <span className="font-semibold text-ink">
              {formatDate(range.from)} – {formatDate(range.to)}
            </span>{" "}
            ({range.days.toLocaleString("en-GB")} {range.days === 1 ? "day" : "days"})
            {range.comparison ? (
              <>
                {" "}
                compared with the{" "}
                {range.compare === "previous-year" ? "same period last year" : "period immediately before"},{" "}
                {formatDate(range.comparison.from)} – {formatDate(range.comparison.to)}.
              </>
            ) : (
              <> with no comparison shown.</>
            )}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
          <Filter className="h-3.5 w-3.5" aria-hidden />
          {activeCount === 0 ? "Whole service in your scope" : `${activeCount} filter${activeCount === 1 ? "" : "s"} applied`}
        </span>
      </div>

      <div className="mt-4 space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">Period</p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(PRESET_LABELS) as RangePreset[]).map((preset) => (
            <Chip
              key={preset}
              href={analyticsHref(section, range, filters, { preset })}
              active={range.preset === preset}
            >
              {PRESET_LABELS[preset]}
            </Chip>
          ))}
        </div>
      </div>

      <div className="mt-4 space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">Compare with</p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(COMPARE_LABELS) as CompareMode[]).map((mode) => (
            <Chip
              key={mode}
              href={analyticsHref(section, range, filters, { compare: mode })}
              active={range.compare === mode}
            >
              {COMPARE_LABELS[mode]}
            </Chip>
          ))}
        </div>
      </div>

      <form method="get" action="/insights" className="mt-5 grid gap-3 border-t border-hairline/60 pt-4 sm:grid-cols-2 xl:grid-cols-4">
        <input type="hidden" name="section" value={section} />
        <input type="hidden" name="range" value="custom" />
        <input type="hidden" name="compare" value={range.compare} />

        <label className="block text-xs font-semibold text-ink-muted">
          Programme Area
          <select
            name="area"
            defaultValue={filters.areaId ?? ""}
            className="mt-1 block w-full rounded-control border border-hairline bg-surface px-3 py-2 text-sm font-normal text-ink"
          >
            <option value="">All Programme Areas</option>
            {options.areas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-semibold text-ink-muted">
          Programme Field
          <select
            name="field"
            defaultValue={filters.fieldId ?? ""}
            className="mt-1 block w-full rounded-control border border-hairline bg-surface px-3 py-2 text-sm font-normal text-ink"
          >
            <option value="">All Programme Fields</option>
            {options.areas.map((area) => {
              const fields = fieldsByParent.get(area.id) ?? [];
              if (fields.length === 0) return null;
              return (
                <optgroup key={area.id} label={area.name}>
                  {fields.map((field) => (
                    <option key={field.id} value={field.id}>
                      {field.name}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </label>

        <label className="block text-xs font-semibold text-ink-muted">
          District
          <select
            name="district"
            defaultValue={filters.districtId ?? ""}
            className="mt-1 block w-full rounded-control border border-hairline bg-surface px-3 py-2 text-sm font-normal text-ink"
          >
            <option value="">All districts</option>
            {options.districts.map((district) => (
              <option key={district.id} value={district.id}>
                {district.name}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs font-semibold text-ink-muted">
            From
            <input
              type="date"
              name="from"
              defaultValue={range.from}
              max={range.to}
              className="mt-1 block w-full rounded-control border border-hairline bg-surface px-2 py-2 text-sm font-normal text-ink"
            />
          </label>
          <label className="block text-xs font-semibold text-ink-muted">
            To
            <input
              type="date"
              name="to"
              defaultValue={range.to}
              max={range.to}
              className="mt-1 block w-full rounded-control border border-hairline bg-surface px-2 py-2 text-sm font-normal text-ink"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:col-span-2 xl:col-span-4">
          <button
            type="submit"
            className="inline-flex min-h-9 items-center rounded-control border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-ink transition-colors duration-fast hover:border-primary/50"
          >
            Apply filters
          </button>
          {activeCount > 0 && (
            <Link
              href={analyticsHref(section, range, { areaId: null, fieldId: null, districtId: null })}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-control border border-hairline px-3 py-1.5 text-xs font-semibold text-ink-muted transition-colors duration-fast hover:text-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              Clear scope filters
            </Link>
          )}
          <span className="text-xs text-ink-muted">
            Reading activity is filed by Training Material, not by place, so a district filter narrows training figures
            only.
          </span>
        </div>
      </form>
    </section>
  );
}
