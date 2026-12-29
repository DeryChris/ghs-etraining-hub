import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/db/index", () => ({ db: {} }));
// The subqueries are built by `notification-filter`, which needs a real client to
// render through drizzle. The clause this test is about is the extra one the
// unread feed adds on top of whatever that module returns.
vi.mock("@/lib/server/notification-filter", async () => {
  const { sql } = await import("drizzle-orm");
  return {
    visibleNotifications: () => sql`visible`,
    readByUser: (userId: string) => sql`read_by(${userId})`,
  };
});
vi.mock("@/lib/server/settings-queries", async () => {
  const { resolveNotificationPrefs } = await import("@/lib/notifications");
  return { getPreferences: async () => ({ notifications: resolveNotificationPrefs(null) }) };
});

import { readFileSync } from "node:fs";
import { PgDialect } from "drizzle-orm/pg-core";
import type { Viewer } from "@/lib/viewer";

/** The condition handed to `.where()` by the last feed query, rendered as SQL. */
const captured = vi.hoisted(() => ({ where: null as unknown }));

vi.mock("@/db/index", () => {
  const chain = {
    from: () => chain,
    leftJoin: () => chain,
    where: (condition: unknown) => {
      captured.where = condition;
      return chain;
    },
    orderBy: () => chain,
    limit: async () => [],
  };
  return { db: { select: () => chain } };
});

import { listNotifications, listUnreadNotifications } from "./notification-queries";

const dialect = new PgDialect();
const viewer = { id: "u1", role: "NURSE" } as unknown as Viewer;

function renderedWhere() {
  if (!captured.where) throw new Error("no condition was captured");
  return dialect.sqlToQuery(captured.where as Parameters<typeof dialect.sqlToQuery>[0]).sql;
}

describe("the notification feed", () => {
  /*
   * Announcements and Official notices are lists of things still to read. A
   * notice that has been read belongs to the history on /notifications, so the
   * two home screens ask for the unread feed and the filter has to be in the
   * query — not in the page, where a LIMIT of four could return four read
   * notices and an empty panel.
   */
  it("excludes read notices when the unread feed is asked for", async () => {
    const rows = await listUnreadNotifications(viewer, 4);
    expect(rows).toEqual([]);
    expect(renderedWhere()).toMatch(/not exists/i);
  });

  it("keeps read notices in the full feed that /notifications lists", async () => {
    const rows = await listNotifications(viewer, 50);
    expect(rows).toEqual([]);
    expect(renderedWhere()).not.toMatch(/not exists/i);
  });
});

describe("the home screens", () => {
  /*
   * A source guard, because the rule is about which query a panel is allowed to
   * call: the staff dashboard's Announcements and the admin dashboard's Official
   * notices must never render the historical feed.
   */
  const home = readFileSync("src/app/(dash)/dashboard/staff-home.tsx", "utf8");
  const admin = readFileSync("src/app/(dash)/dashboard/page.tsx", "utf8");

  it("Announcements asks for unread notices only", () => {
    expect(home).toContain("listUnreadNotifications(session, 4)");
    expect(home).not.toMatch(/\blistNotifications\(/);
  });

  it("Official notices asks for unread notices only", () => {
    expect(admin).toContain("listUnreadNotifications(session, 4)");
    expect(admin).not.toMatch(/\blistNotifications\(/);
  });
});
