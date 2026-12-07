/**
 * The reporting window, and the window it is compared with.
 *
 * Every figure on Insights is "in a period", and a figure without a period is an
 * argument waiting to happen — "24 trainings" answers nothing until somebody asks
 * *since when*. So the range is resolved once, from the URL, and passed down: one
 * definition of the period for every card on the page, and one definition of the
 * period it is compared against.
 *
 * Pure and tested, because off-by-one errors here are invisible: a 30-day window
 * that is really 31 days still draws a plausible chart.
 */

export const RANGE_PRESETS = ["7d", "30d", "90d", "6m", "12m", "ytd", "prev-year"] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];

export const COMPARE_MODES = ["previous-period", "previous-year", "none"] as const;
export type CompareMode = (typeof COMPARE_MODES)[number];

export const DEFAULT_PRESET: RangePreset = "12m";
export const DEFAULT_COMPARE: CompareMode = "previous-period";

export interface RangeBoundary {
  /** Inclusive, `YYYY-MM-DD` in Accra. */
  from: string;
  /** Inclusive. */
  to: string;
}

export interface AnalyticsRange extends RangeBoundary {
  preset: RangePreset | "custom";
  /** Week buckets for a quarter or less; months beyond that. */
  granularity: "week" | "month";
  /** Days covered, inclusive. */
  days: number;
  compare: CompareMode;
  /** The period the comparison is measured against, when there is one. */
  comparison: RangeBoundary | null;
}

const DAY = 86_400_000;

function parse(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

function key(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(value: string, days: number): string {
  return key(new Date(parse(value).getTime() + days * DAY));
}

/** Whole days between two keys, inclusive of both ends. */
export function daysBetween(from: string, to: string): number {
  return Math.round((parse(to).getTime() - parse(from).getTime()) / DAY) + 1;
}

function startOfMonth(value: string, monthsBack: number): string {
  const date = parse(value);
  return key(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - monthsBack, 1)));
}

function yearsBack(value: string, years: number): string {
  const date = parse(value);
  const year = date.getUTCFullYear() - years;
  const month = date.getUTCMonth();
  const day = Math.min(date.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
  return key(new Date(Date.UTC(year, month, day)));
}

function isKey(value: string | null | undefined): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function granularityFor(days: number): "week" | "month" {
  return days <= 92 ? "week" : "month";
}

function presetRange(preset: RangePreset, today: string): RangeBoundary {
  switch (preset) {
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "90d":
      return { from: addDays(today, -89), to: today };
    case "6m":
      return { from: startOfMonth(today, 5), to: today };
    case "12m":
      return { from: startOfMonth(today, 11), to: today };
    case "ytd":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case "prev-year": {
      const year = Number(today.slice(0, 4)) - 1;
      return { from: `${year}-01-01`, to: `${year}-12-31` };
    }
  }
}

/**
 * The period to compare with.
 *
 * `previous-period` is the equally long window immediately before this one — the
 * only comparison that is fair for a 30-day view. `previous-year` shifts the same
 * calendar dates back one year, which is what answers "is this better than this
 * time last year". Neither is offered when it would compare against a fraction of
 * itself, which is why the caller gets `null` rather than a guess.
 */
function comparisonFor(compare: CompareMode, range: RangeBoundary, days: number): RangeBoundary | null {
  if (compare === "none") return null;
  if (compare === "previous-year") {
    return { from: yearsBack(range.from, 1), to: yearsBack(range.to, 1) };
  }
  const to = addDays(range.from, -1);
  return { from: addDays(to, -(days - 1)), to };
}

export function resolveAnalyticsRange(input: {
  preset?: string | null;
  from?: string | null;
  to?: string | null;
  compare?: string | null;
  /** Today in Accra, `YYYY-MM-DD`. Injected so the function stays deterministic. */
  today: string;
}): AnalyticsRange {
  const today = input.today;
  const compare: CompareMode = (COMPARE_MODES as readonly string[]).includes(input.compare ?? "")
    ? (input.compare as CompareMode)
    : DEFAULT_COMPARE;

  let preset: RangePreset | "custom" =
    (RANGE_PRESETS as readonly string[]).includes(input.preset ?? "") ? (input.preset as RangePreset) : DEFAULT_PRESET;
  let boundary: RangeBoundary;

  /*
   * A preset wins over stray dates. The toolbar keeps the current from/to in the
   * URL when the range is already custom, so choosing "Last 30 days" arrives with
   * both a preset and two dates — and the dates are the ones that must be ignored.
   */
  const presetKnown = (RANGE_PRESETS as readonly string[]).includes(input.preset ?? "");
  if (input.preset === "custom" || (!presetKnown && isKey(input.from) && isKey(input.to))) {
    preset = "custom";
    let from = isKey(input.from) ? input.from : addDays(today, -364);
    let to = isKey(input.to) ? input.to : today;
    // A reversed range is a typo, not a question; answer the question it meant.
    if (from > to) [from, to] = [to, from];
    // Nothing has happened in the future, and a window that includes it would
    // divide this period's figures by a longer one in the comparison.
    if (to > today) to = today;
    if (from > today) from = today;
    boundary = { from, to };
  } else {
    boundary = presetRange(preset, today);
  }

  const days = daysBetween(boundary.from, boundary.to);

  return {
    ...boundary,
    preset,
    days,
    granularity: granularityFor(days),
    compare,
    comparison: comparisonFor(compare, boundary, days),
  };
}
