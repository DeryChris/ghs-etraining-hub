import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const captured = vi.hoisted(() => ({
  where: null as unknown,
  rows: [] as Record<string, string>[],
  select: vi.fn(),
}));

vi.mock("@/db/index", () => ({
  db: {
    select: (...args: unknown[]) => {
      captured.select(...args);
      return {
        from: () => ({
          where: (condition: unknown) => {
            captured.where = condition;
            return {
              groupBy: async () => captured.rows,
            };
          },
        }),
      };
    },
  },
}));

import { PgDialect } from "drizzle-orm/pg-core";
import {
  complaintMessagesMatchingSearch,
  complaintsMatchingSearch,
} from "@/lib/server/complaint-queries";

const districtComplaintId = "ed8782e8-cd68-4cdf-9c87-c24e11cb9278";

describe("complaint inbox search access", () => {
  beforeEach(() => {
    captured.where = null;
    captured.rows = [{ id: districtComplaintId }];
    captured.select.mockClear();
  });

  it("keeps field searches constrained to the caller's already-scoped complaint IDs", async () => {
    const result = await complaintsMatchingSearch(
      [districtComplaintId],
      "training notes",
    );
    const query = new PgDialect().sqlToQuery(
      captured.where as Parameters<PgDialect["sqlToQuery"]>[0],
    );

    expect(result).toEqual([districtComplaintId]);
    expect(query.sql).toContain('"complaints"."id" in');
    expect(query.params).toContain(districtComplaintId);
    expect(query.params).toContain("%training notes%");
  });

  it("constrains complaint-message text search to IDs from the authorized queue", async () => {
    captured.rows = [{ complaintId: districtComplaintId }];
    const result = await complaintMessagesMatchingSearch(
      [districtComplaintId],
      "published file",
    );
    const query = new PgDialect().sqlToQuery(
      captured.where as Parameters<PgDialect["sqlToQuery"]>[0],
    );

    expect(result).toEqual([districtComplaintId]);
    expect(query.sql).toContain('"complaint_messages"."complaint_id" in');
    expect(query.params).toContain(districtComplaintId);
    expect(query.params).toContain("%published file%");
  });

  it("does not issue an unbounded complaint-history search without authorized IDs", async () => {
    const result = await complaintMessagesMatchingSearch([], "password");

    expect(result).toEqual([]);
    expect(captured.select).not.toHaveBeenCalled();
  });
});
