import Link from "next/link";
import { ChevronDown, Filter, RotateCcw, SlidersHorizontal } from "lucide-react";
import type { AnalyticsRange, CompareMode, RangePreset } from "@/lib/analytics-range";
import type { FilterOptions } from "@/lib/server/analytics-queries";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The reporting controls, as one compact toolbar.
 *
 * Four dropdowns and one button. The period, the comparison, the Programme Area
 * and the district are the only scope decisions the page has, so they sit in one
 * row at the top rather than in a panel of prose — the charts are the page, and
 * everything above them is a control on the charts.
 *
 * The exact-date range and the Programme Field live behind **Advanced**, because
 * they are the two choices somebody makes deliberately and rarely, and putting
 * them in the row would cost the common case its width on a phone.
 *
 * Both forms are ordinary GET submissions. There is no client state to get out of
 * step with the URL, no spinner to invent, and the page still filters if the
 * JavaScript bundle has not arrived.
 */

const PRESET_LABELS: Record<RangePreset, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  "6m": "Last 6 months",
  "12m": "Last 12 months",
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

/** Shared select styling: one control look, one arrow, everywhere in the toolbar. */
function selectClass() {
  return cn(
    "mt-1 block w-full appearance-none rounded-control border border-hairline bg-surface py-2 pl-3 pr-8 text-sm font-semibold normal-case tracking-normal text-ink",
    "transition-colors duration-fast hover:border-primary/30 focus-visible:border-primary/50",
  );
}

function Labelled({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block min-w-0 text-[11px] font-semibold uppercase tracking-[0.11em] text-ink-muted", className)}>
      {label}
      <span className="relative mt-1 block">
        {children}
        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" aria-hidden />
      </span>
    </label>
  );
}

export function AnalyticsToolbar({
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
  const custom = range.preset === "custom";

  return (
    <section
      aria-labelledby="analytics-period"
      className={cn("rounded-card border border-hairline bg-surface p-4 shadow-panel sm:p-5", className)}
    >
      <h2 id="analytics-period" className="sr-only">
        Reporting period and scope
      </h2>

      <form method="get" action="/insights" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_auto] xl:items-end">
        <input type="hidden" name="section" value={section} />
        {filters.fieldId && <input type="hidden" name="field" value={filters.fieldId} />}
        {custom && <input type="hidden" name="from" value={range.from} />}
        {custom && <input type="hidden" name="to" value={range.to} />}

        <Labelled label="Reporting period">
          <select name="range" defaultValue={range.preset} className={selectClass()}>
            {(Object.keys(PRESET_LABELS) as RangePreset[]).map((preset) => (
              <option key={preset} value={preset}>
                {PRESET_LABELS[preset]}
              </option>
            ))}
            <option value="custom">
              Custom · {formatDate(range.from)} – {formatDate(range.to)}
            </option>
          </select>
        </Labelled>

        <Labelled label="Compare with">
          <select name="compare" defaultValue={range.compare} className={selectClass()}>
            {(Object.keys(COMPARE_LABELS) as CompareMode[]).map((mode) => (
              <option key={mode} value={mode}>
                {COMPARE_LABELS[mode]}
              </option>
            ))}
          </select>
        </Labelled>

        <Labelled label="Programme Area">
          <select name="area" defaultValue={filters.areaId ?? ""} className={selectClass()}>
            <option value="">All Programme Areas</option>
            {options.areas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </select>
        </Labelled>

        <Labelled label="District">
          <select name="district" defaultValue={filters.districtId ?? ""} className={selectClass()}>
            <option value="">All districts</option>
            {options.districts.map((district) => (
              <option key={district.id} value={district.id}>
                {district.name}
              </option>
            ))}
          </select>
        </Labelled>

        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="inline-flex min-h-10 w-full items-center justify-center rounded-control bg-primary px-5 text-sm font-bold text-white transition-colors duration-fast hover:bg-primary/90 xl:w-auto"
          >
            Apply filters
          </button>
        </div>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-hairline/60 pt-3">
        <p className="text-xs leading-relaxed text-ink-muted">
          <span className="font-semibold text-ink">
            {formatDate(range.from)} – {formatDate(range.to)}
          </span>{" "}
          ({range.days.toLocaleString("en-GB")} {range.days === 1 ? "day" : "days"})
          {range.comparison ? (
            <>
              {" · compared with "}
              {range.compare === "previous-year" ? "the same period last year" : "the period before"}
              {", "}
              {formatDate(range.comparison.from)} – {formatDate(range.comparison.to)}
            </>
          ) : (
            <> · no comparison shown</>
          )}
        </p>

        {activeCount > 0 && (
          <Link
            href={analyticsHref(section, range, { areaId: null, fieldId: null, districtId: null })}
            className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-2.5 py-1 text-[11px] font-semibold text-ink-muted transition-colors duration-fast hover:text-ink"
          >
            <RotateCcw className="h-3 w-3" aria-hidden />
            Clear {activeCount} filter{activeCount === 1 ? "" : "s"}
          </Link>
        )}

        <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
          <Filter className="h-3 w-3" aria-hidden />
          {activeCount === 0 ? "Whole scope" : `${activeCount} applied`}
        </span>
      </div>

      <details className="mt-3 border-t border-hairline/60 pt-3">
        <summary className="flex w-fit cursor-pointer items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
          Advanced: Programme Field and exact dates
        </summary>

        <form
          method="get"
          action="/insights"
          className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))_auto] xl:items-end"
        >
          <input type="hidden" name="section" value={section} />
          <input type="hidden" name="compare" value={range.compare} />
          <input type="hidden" name="range" value="custom" />
          {filters.areaId && <input type="hidden" name="area" value={filters.areaId} />}
          {filters.districtId && <input type="hidden" name="district" value={filters.districtId} />}

          <Labelled label="Programme Field">
            <select name="field" defaultValue={filters.fieldId ?? ""} className={selectClass()}>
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
          </Labelled>

          <label className="block text-[11px] font-semibold uppercase tracking-[0.11em] text-ink-muted">
            From
            <input
              type="date"
              name="from"
              defaultValue={range.from}
              max={range.to}
              className="mt-1 block w-full rounded-control border border-hairline bg-surface px-2 py-2 text-sm font-normal text-ink"
            />
          </label>
          <label className="block text-[11px] font-semibold uppercase tracking-[0.11em] text-ink-muted">
            To
            <input
              type="date"
              name="to"
              defaultValue={range.to}
              max={range.to}
              className="mt-1 block w-full rounded-control border border-hairline bg-surface px-2 py-2 text-sm font-normal text-ink"
            />
          </label>

          <button
            type="submit"
            className="inline-flex min-h-10 items-center justify-center rounded-control border border-primary/30 bg-primary/10 px-4 text-sm font-bold text-ink transition-colors duration-fast hover:border-primary/50"
          >
            Apply dates
          </button>
        </form>

        <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">
          Reading activity is filed by Training Material, not by place, so a district filter narrows training figures
          only.
        </p>
      </details>
    </section>
  );
}
