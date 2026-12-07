import { sql, type SQL } from "drizzle-orm";

/**
 * A `Date` as a drizzle `sql` fragment.
 *
 * postgres.js refuses a JavaScript `Date` bound straight into a `sql` template
 * ("Received an instance of Date") and the statement never reaches Postgres.
 * `gte()`/`lt()` on a real column are fine — the column encoder converts it — so
 * this is only needed for raw templates:
 *
 *   sql`${auditLogs.createdAt} >= ${sqlTimestamp(since)}`
 */
export function sqlTimestamp(value: Date): SQL {
  return sql`${value.toISOString()}::timestamptz`;
}
