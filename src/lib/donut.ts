/**
 * Turn a long ranking into the handful of slices a ring can carry.
 *
 * A donut with thirteen arcs is a colour wheel, not a chart. Everything past the
 * first few categories is grouped into one honest "Other" slice that keeps the
 * total — so the centre figure always equals the sum of the parts, and the exact
 * breakdown stays available in the data table underneath.
 *
 * Zero-value categories are dropped: an empty arc is a slice of nothing, and it
 * would still take a legend row away from something real.
 */
export interface Slice {
  label: string;
  value: number;
}

export function withOtherSlices(items: Slice[], limit = 5, otherLabel = "Other"): Slice[] {
  const ranked = [...items].filter((item) => item.value > 0).sort((a, b) => b.value - a.value);
  if (ranked.length <= limit) return ranked;

  const head = ranked.slice(0, limit);
  const rest = ranked.slice(limit).reduce((sum, item) => sum + item.value, 0);
  return rest > 0 ? [...head, { label: otherLabel, value: rest }] : head;
}
