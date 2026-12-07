import { describe, expect, it } from "vitest";
import { daysBetween, resolveAnalyticsRange } from "./analytics-range";

const TODAY = "2026-11-17";

function resolve(input: Omit<Parameters<typeof resolveAnalyticsRange>[0], "today">) {
  return resolveAnalyticsRange({ ...input, today: TODAY });
}

describe("resolveAnalyticsRange", () => {
  it("defaults to the last twelve months, ending today", () => {
    const range = resolve({});
    expect(range.preset).toBe("12m");
    expect(range.from).toBe("2025-12-01");
    expect(range.to).toBe(TODAY);
    expect(range.granularity).toBe("month");
  });

  it("counts a 30-day window as thirty days, not thirty-one", () => {
    const range = resolve({ preset: "30d" });
    expect(range.from).toBe("2026-10-19");
    expect(range.days).toBe(30);
    expect(daysBetween(range.from, range.to)).toBe(30);
    expect(range.granularity).toBe("week");
  });

  it("compares against the equally long window immediately before", () => {
    const range = resolve({ preset: "30d", compare: "previous-period" });
    expect(range.comparison).toEqual({ from: "2026-09-19", to: "2026-10-18" });
  });

  it("compares against the same dates a year earlier", () => {
    const range = resolve({ preset: "30d", compare: "previous-year" });
    expect(range.comparison).toEqual({ from: "2025-10-19", to: "2025-11-17" });
  });

  it("offers no comparison when none was asked for", () => {
    expect(resolve({ compare: "none" }).comparison).toBeNull();
  });

  it("reads year to date from January, and the previous year as a whole year", () => {
    expect(resolve({ preset: "ytd" })).toMatchObject({ from: "2026-01-01", to: TODAY, granularity: "month" });
    expect(resolve({ preset: "prev-year" })).toMatchObject({ from: "2025-01-01", to: "2025-12-31" });
  });

  it("accepts a custom range, and repairs one that is backwards or in the future", () => {
    expect(resolve({ preset: "custom", from: "2026-02-01", to: "2026-03-01" })).toMatchObject({
      preset: "custom",
      from: "2026-02-01",
      to: "2026-03-01",
    });

    const backwards = resolve({ preset: "custom", from: "2026-03-01", to: "2026-02-01" });
    expect(backwards.from).toBe("2026-02-01");
    expect(backwards.to).toBe("2026-03-01");

    expect(resolve({ preset: "custom", from: "2026-10-01", to: "2027-01-01" }).to).toBe(TODAY);
  });

  it("lets a chosen preset override the custom dates still in the URL", () => {
    const range = resolve({ preset: "30d", from: "2025-01-01", to: "2025-03-01" });
    expect(range.preset).toBe("30d");
    expect(range.from).toBe("2026-10-19");
    expect(range.days).toBe(30);

    // ...but dates with no preset are still a custom range, from old links.
    const linked = resolve({ from: "2026-02-01", to: "2026-03-01" });
    expect(linked.preset).toBe("custom");
    expect(linked.from).toBe("2026-02-01");
  });

  it("ignores junk instead of crashing on it", () => {
    const range = resolve({ preset: "since-forever", compare: "sideways" });
    expect(range.preset).toBe("12m");
    expect(range.compare).toBe("previous-period");
    expect(resolve({ preset: "12m", from: "not-a-date", to: "13/11/2026" }).preset).toBe("12m");
  });
});
