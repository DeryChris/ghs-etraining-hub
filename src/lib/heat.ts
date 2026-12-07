/**
 * The intensity steps a heatmap cell can take.
 *
 * Five steps, not a continuous gradient: a reader can tell "busier than" at a
 * glance from five shades, and cannot from two hundred. The scale is relative to
 * the busiest cell in the same chart — the heatmap answers "where is the activity
 * concentrated *in this period*", not "is this a lot in absolute terms", and the
 * numbers are printed in the cells so the absolute figure is never lost.
 */

export const HEAT_STEPS = [0, 1, 2, 3, 4] as const;
export type HeatLevel = (typeof HEAT_STEPS)[number];

export function heatLevel(value: number, max: number): HeatLevel {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (!Number.isFinite(max) || max <= 0) return 0;
  const share = value / max;
  if (share > 0.75) return 4;
  if (share > 0.5) return 3;
  if (share > 0.25) return 2;
  return 1;
}

/** Background and foreground for a cell, so the number is readable at every step. */
export function heatStyle(level: HeatLevel): { backgroundColor: string; color: string } {
  switch (level) {
    case 4:
      return { backgroundColor: "color-mix(in srgb, var(--color-primary) 82%, white)", color: "#ffffff" };
    case 3:
      return { backgroundColor: "color-mix(in srgb, var(--color-primary) 52%, white)", color: "#ffffff" };
    case 2:
      return { backgroundColor: "color-mix(in srgb, var(--color-primary) 28%, white)", color: "var(--color-ink)" };
    case 1:
      return { backgroundColor: "color-mix(in srgb, var(--color-primary) 12%, white)", color: "var(--color-ink)" };
    default:
      return { backgroundColor: "var(--color-surface-2)", color: "var(--color-ink-muted)" };
  }
}

/** The busiest cell, which the scale is relative to. */
export function heatMax(values: number[][]): number {
  let max = 0;
  for (const row of values) for (const value of row) max = Math.max(max, value);
  return max;
}
