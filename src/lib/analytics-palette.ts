/**
 * The colours the analytics charts are allowed to use.
 *
 * Two jobs, kept apart:
 *
 *  - **Identity** (`SERIES`) — a measure keeps one colour wherever it appears, so
 *    "opens" is teal on the KPI row, in the line chart and in the donut. A reader
 *    learns it once.
 *  - **Category** (`CATEGORY`) — an unordered set (Programme Areas, districts,
 *    resource types) cycles through the palette in a fixed order, so the same
 *    district does not change colour when the ranking moves.
 *
 * These are the institutional colours plus the four chart accents the design
 * system already carries — not a generated palette. Nothing encodes a value with
 * hue: `SERIES.held` is teal whether the number is 3 or 300, and the bars are
 * ranked by length, not by colour.
 */
export const SERIES = {
  records: "#006B3F",
  held: "#00A6A6",
  planned: "#3478F6",
  cancelled: "#CE1126",
  attendees: "#3478F6",
  opens: "#8B5CF6",
  downloads: "#F97316",
  library: "#006B3F",
} as const;

export const CATEGORY = ["#006B3F", "#3478F6", "#8B5CF6", "#F97316", "#00A6A6", "#CE1126"] as const;

export function categoryColor(index: number): string {
  return CATEGORY[index % CATEGORY.length];
}
