/**
 * Turning a pasted list of employee numbers into something a server can act on.
 *
 * Forgiving about layout, strict about content: newlines, commas, semicolons,
 * tabs and spaces all separate numbers; surrounding whitespace and a leading
 * apostrophe (what Excel leaves behind) are dropped; a token that does not look
 * like an employee number does not survive; repeats collapse; a silly-long paste
 * is truncated and the caller is told.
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

export interface StaffIdImportPreview {
  /** Numbers that would be added — not already on the roster. */
  fresh: string[];
  /** Numbers already on the roster, so adding them again does nothing. */
  alreadyOnRoster: string[];
  /** Tokens dropped because they are not employee numbers. */
  rejected: string[];
  /** Repeats inside the paste itself. */
  duplicates: number;
  /** True when the paste was longer than the limit and the tail was ignored. */
  truncated: boolean;
}

/**
 * What a paste would actually do, before anything is written.
 *
 * A head count is an official figure, so importing a roster is a step somebody
 * should be able to check first: how many names this paste adds, how many are
 * already recorded (a re-paste is not an error), and which tokens were dropped
 * because they were not employee numbers at all. The panel shows these three
 * numbers and nothing is sent until the count is agreed.
 */
export function previewStaffIdImport(
  parsed: ParsedStaffIds,
  rosterStaffIds: Iterable<string>,
): StaffIdImportPreview {
  const onRoster = new Set(Array.from(rosterStaffIds, (id) => id.toLowerCase()));
  const fresh: string[] = [];
  const alreadyOnRoster: string[] = [];

  for (const id of parsed.ids) {
    if (onRoster.has(id.toLowerCase())) alreadyOnRoster.push(id);
    else fresh.push(id);
  }

  return {
    fresh,
    alreadyOnRoster,
    rejected: parsed.rejected,
    duplicates: parsed.duplicates,
    truncated: parsed.truncated,
  };
}
