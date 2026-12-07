import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { sqlTimestamp } from "./sql-time";

/*
 * The dashboard's "figures could not be loaded" banner came from here: a raw
 * `Date` inside a `sql` template reaches postgres.js as a parameter it refuses to
 * serialise, so the statement is never sent. These tests assert what actually
 * goes to the driver — a string bound to a cast — because that is the part no
 * typecheck can see and no hand-run in `psql` reproduces.
 */

const dialect = new PgDialect();
const render = (fragment: ReturnType<typeof sqlTimestamp>) => dialect.sqlToQuery(fragment);

describe("sqlTimestamp", () => {
  it("binds an ISO string, not a Date object", () => {
    const at = new Date("2026-11-17T09:30:00.000Z");
    const { sql: text, params } = render(sqlTimestamp(at));

    expect(text).toBe("$1::timestamptz");
    expect(params).toEqual(["2026-11-17T09:30:00.000Z"]);
    expect(params.some((value) => value instanceof Date)).toBe(false);
  });

  it("keeps the instant, in UTC", () => {
    const at = new Date("2026-01-01T00:00:00.000Z");
    expect(render(sqlTimestamp(at)).params).toEqual([at.toISOString()]);
  });

  it("composes inside a larger statement without unwrapping the cast", () => {
    const at = new Date("2026-11-17T09:30:00.000Z");
    const { sql: text, params } = render(sql`count(*) filter (where created_at >= ${sqlTimestamp(at)})`);

    expect(text).toBe("count(*) filter (where created_at >= $1::timestamptz)");
    expect(params).toEqual(["2026-11-17T09:30:00.000Z"]);
  });
});
