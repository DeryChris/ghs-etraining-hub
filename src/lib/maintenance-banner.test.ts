import { describe, expect, it } from "vitest";
import {
  bannerIsLive,
  bannerTime,
  bannerWindowProblem,
  MAX_BANNER_DAYS,
} from "@/lib/maintenance-banner";

const now = new Date("2026-11-17T12:00:00Z");
const hour = 60 * 60 * 1000;

describe("bannerIsLive", () => {
  it("shows a banner that is on and inside its window", () => {
    expect(
      bannerIsLive({ isActive: true, startsAt: new Date(now.getTime() - hour), endsAt: null }, now),
    ).toBe(true);
  });

  it("hides one that is switched off, however wide its window", () => {
    expect(
      bannerIsLive({ isActive: false, startsAt: new Date(now.getTime() - hour), endsAt: null }, now),
    ).toBe(false);
  });

  it("hides one that has not started yet", () => {
    expect(
      bannerIsLive({ isActive: true, startsAt: new Date(now.getTime() + hour), endsAt: null }, now),
    ).toBe(false);
  });

  it("hides one whose end has passed, and treats the end instant as over", () => {
    expect(
      bannerIsLive({ isActive: true, startsAt: new Date(now.getTime() - 2 * hour), endsAt: new Date(now.getTime() - hour) }, now),
    ).toBe(false);
    expect(
      bannerIsLive({ isActive: true, startsAt: new Date(now.getTime() - hour), endsAt: new Date(now) }, now),
    ).toBe(false);
  });

  it("keeps one up until its end, one millisecond before", () => {
    expect(
      bannerIsLive({ isActive: true, startsAt: new Date(now.getTime() - hour), endsAt: new Date(now.getTime() + 1) }, now),
    ).toBe(true);
  });
});

describe("bannerWindowProblem", () => {
  const start = new Date("2026-11-17T09:00:00Z");

  it("accepts an open-ended notice and a sane window", () => {
    expect(bannerWindowProblem(start, null)).toBeNull();
    expect(bannerWindowProblem(start, new Date(start.getTime() + 2 * hour))).toBeNull();
  });

  it("refuses an end before the start, and the same instant", () => {
    expect(bannerWindowProblem(start, new Date(start.getTime() - 1))).toMatch(/end after it starts/);
    expect(bannerWindowProblem(start, new Date(start))).toMatch(/end after it starts/);
  });

  it("refuses a window longer than the cap", () => {
    const tooLong = new Date(start.getTime() + (MAX_BANNER_DAYS + 1) * 24 * hour);
    expect(bannerWindowProblem(start, tooLong)).toMatch(/at most 90 days/);
  });

  it("names an unparseable start", () => {
    expect(bannerWindowProblem(new Date("nonsense"), null)).toMatch(/start date and time/);
  });
});

describe("bannerTime", () => {
  it("reads an empty field as no time at all", () => {
    expect(bannerTime("")).toBeNull();
    expect(bannerTime("   ")).toBeNull();
  });

  it("reads the wall clock a person typed, not an offset", () => {
    const parsed = bannerTime("2026-11-17T09:00");
    // Wall-clock reading: the hour typed is the hour meant (Ghana is UTC+0).
    expect(parsed?.getHours()).toBe(9);
    expect(parsed?.getDate()).toBe(17);
  });

  it("returns null for something that is not a date", () => {
    expect(bannerTime("tomorrow morning")).toBeNull();
  });
});
