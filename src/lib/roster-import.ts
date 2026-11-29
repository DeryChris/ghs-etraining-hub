/**
 * Turning a pasted list of employee numbers into something a server can act on.
 *
 * The register is on paper, in a spreadsheet column, or in a WhatsApp message
 * from the facilitator. Asking an officer to retype forty six-digit numbers one
 * at a time is how rosters end up half-recorded, so the panel takes the column
 * as it was pasted.
 *
 * Rules, deliberately forgiving about layout and strict about content:
 * - any mix of newlines, commas, semicolons, tabs and spaces separates numbers;
 * - surrounding whitespace and a leading apostrophe (what Excel leaves behind
 *   when a number is stored as text) are dropped;
 * - a token must look like an employee number — digits, optionally with the
 *   internal separator form — and nothing else survives;
 * - repeats collapse, so pasting the same column twice is harmless;
 * - a silly-long paste is truncated rather than sent, and the caller is told.
 */

/** How many numbers one paste may carry. A session larger than this is a data-entry error. */
export const ROSTER_PASTE_LIMIT = 500;

/** An employee number: digits, with optional single dashes or slashes inside. */
const STAFF_ID = /^\d[\d/-]{2,15}$/;

export interface ParsedStaffIds {
  /** Unique, in the order first seen. */
  ids: string[];
  /** Tokens that were dropped because they are not employee numbers. */
  rejected: string[];
  /** How many repeats were folded away. */
  duplicates: number;
  /** True when the paste was longer than the limit and the tail was ignored. */
  truncated: boolean;
}

export function parseStaffIdList(input: string, limit = ROSTER_PASTE_LIMIT): ParsedStaffIds {
  const tokens = input
    .split(/[\s,;]+/)
    .map((token) => token.replace(/^['"]+/, "").trim())
    .filter((token) => token.length > 0);

  const seen = new Set<string>();
  const ids: string[] = [];
  const rejected: string[] = [];
  let duplicates = 0;
  let truncated = false;

  for (const token of tokens) {
    if (!STAFF_ID.test(token)) {
      if (rejected.length < 20) rejected.push(token.slice(0, 24));
      continue;
    }
    const key = token.toLowerCase();
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    if (ids.length >= limit) {
      truncated = true;
      continue;
    }
    seen.add(key);
    ids.push(token);
  }

  return { ids, rejected, duplicates, truncated };
}

/** A one-line account of what a paste contained, for the person who pasted it. */
export function describeParsedStaffIds(parsed: ParsedStaffIds): string | null {
  const parts: string[] = [];
  if (parsed.duplicates > 0) parts.push(`${parsed.duplicates} repeated`);
  if (parsed.rejected.length > 0) {
    parts.push(`${parsed.rejected.length} not an employee number (${parsed.rejected.slice(0, 3).join(", ")}${parsed.rejected.length > 3 ? "…" : ""})`);
  }
  if (parsed.truncated) parts.push(`only the first ${ROSTER_PASTE_LIMIT} used`);
  return parts.length ? parts.join(" · ") : null;
}
