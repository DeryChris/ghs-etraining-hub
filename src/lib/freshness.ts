/**
 * How old a number is, in words.
 *
 * A dashboard that says only "Live" is a promise; one that says "refreshed 40 s
 * ago" is a fact the reader can check. Kept pure and separate so the wording is
 * tested rather than eyeballed in a browser.
 */
export function describeAge(elapsedMs: number): string {
  if (elapsedMs < 5_000) return "just now";
  const seconds = Math.round(elapsedMs / 1_000);
  if (seconds < 60) return `${seconds} s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return "over a day ago";
}
