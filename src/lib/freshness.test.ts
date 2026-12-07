import { describe, expect, it } from "vitest";
import { describeAge } from "./freshness";

describe("describeAge", () => {
  it("calls the first few seconds 'just now'", () => {
    expect(describeAge(0)).toBe("just now");
    expect(describeAge(4_900)).toBe("just now");
  });

  it("counts seconds, then minutes, then hours", () => {
    expect(describeAge(5_000)).toBe("5 s ago");
    expect(describeAge(45_000)).toBe("45 s ago");
    expect(describeAge(90_000)).toBe("2 min ago");
    expect(describeAge(45 * 60_000)).toBe("45 min ago");
    expect(describeAge(3 * 3_600_000)).toBe("3 h ago");
  });

  it("admits when it has been left open far too long", () => {
    expect(describeAge(26 * 3_600_000)).toBe("over a day ago");
  });

  it("never counts backwards when a clock disagrees with itself", () => {
    expect(describeAge(-2_000)).toBe("just now");
  });
});
