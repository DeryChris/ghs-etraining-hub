/**
 * The numbers the platform operates under, in one place.
 *
 * Settings shows these read-only: they are deployment policy enforced in code,
 * and a page that quoted numbers of its own would eventually quote the wrong
 * ones. Call sites import from here so the page and the behaviour cannot drift.
 */

export interface RateLimitRule {
  /** The bucket key's scope, as `rateLimitKey(scope, …)` uses it. */
  scope: string;
  label: string;
  limit: number;
  windowSeconds: number;
}

export const RATE_LIMIT_RULES = {
  complaint: { scope: "complaint", label: "Complaints submitted", limit: 5, windowSeconds: 10 * 60 },
  "staff-lookup": { scope: "staff-lookup", label: "Staff lookups", limit: 30, windowSeconds: 10 * 60 },
  "training-lookup": { scope: "training-lookup", label: "Training lookups", limit: 40, windowSeconds: 10 * 60 },
  "complaint-status": { scope: "complaint-status", label: "Complaint status checks", limit: 30, windowSeconds: 10 * 60 },
  "complaint-reply": { scope: "complaint-reply", label: "Complaint replies", limit: 20, windowSeconds: 10 * 60 },
  message: { scope: "message", label: "Messages sent", limit: 30, windowSeconds: 5 * 60 },
  "register.lookup": { scope: "register.lookup", label: "Registration lookups", limit: 10, windowSeconds: 60 * 60 },
} as const satisfies Record<string, RateLimitRule>;

/** The bcrypt cost every hash in this application is written at. */
export const PASSWORD_HASH_COST = 12;

/** How long a superseded document version must stay readable (GHS records policy). */
export const DOCUMENT_RETENTION_YEARS = 7;

/** "5 in 10 minutes", for a table cell. */
export function describeRateLimit(rule: RateLimitRule): string {
  const minutes = rule.windowSeconds / 60;
  const window = minutes >= 60 ? `${minutes / 60} hour${minutes === 60 ? "" : "s"}` : `${minutes} minute${minutes === 1 ? "" : "s"}`;
  return `${rule.limit} in ${window}`;
}
