import { describe, expect, it } from "vitest";
import { formatSignIn } from "./format";

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

describe("formatSignIn", () => {
  it("says never, rather than inventing a date, when there is no sign-in", () => {
    expect(formatSignIn(null)).toBe("Never signed in");
    expect(formatSignIn(undefined)).toBe("Never signed in");
    expect(formatSignIn(new Date("not a date"))).toBe("Never signed in");
  });

  it("names today and yesterday in words", () => {
    expect(formatSignIn(new Date())).toBe("Today");
    expect(formatSignIn(daysAgo(1))).toBe("Yesterday");
  });

  it("uses a plain date once it is older than that", () => {
    expect(formatSignIn(new Date("2026-11-12T09:30:00Z"))).toMatch(/Nov 2026/);
  });
});
