import { sql, type SQL } from "drizzle-orm";

/**
 * A `Date` as a drizzle `sql` fragment.
 *
 * Drizzle hands the parameters in a `sql` template to the driver as it finds
 * them, and postgres.js — the driver this app runs on — refuses a JavaScript
 * `Date` there: it throws `Received an instance of Date` while building the
 * statement. The query never reaches Postgres, and because these are dashboard
 * figures the page degrades to "Some figures could not be loaded" instead of
 * crashing, which is how it went unnoticed: the tests build the query but never
 * send it, and hand-running the same SQL in `psql` works.
 *
 * `gte()`/`lt()` on a real column do not have the problem — the column's encoder
 * turns the `Date` into a timestamp first. It is only a raw `sql` template that
 * passes the value straight through, so it is only those that need this.
 *
 * An ISO string with an explicit cast is the same instant, in a form no driver
 * can misread:
 *
 *   sql`${auditLogs.createdAt} >= ${sqlTimestamp(since)}`
 */
export function sqlTimestamp(value: Date): SQL {
  return sql`${value.toISOString()}::timestamptz`;
}
