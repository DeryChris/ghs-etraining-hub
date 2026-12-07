import { describe, expect, it } from "vitest";
import { heatLevel, heatMax, heatStyle } from "./heat";

describe("heatLevel", () => {
  it("keeps an empty cell empty, and never divides by an empty maximum", () => {
    expect(heatLevel(0, 12)).toBe(0);
    expect(heatLevel(5, 0)).toBe(0);
    expect(heatLevel(Number.NaN, 3)).toBe(0);
  });

  it("spreads activity across five readable steps", () => {
    expect(heatLevel(1, 10)).toBe(1);
    expect(heatLevel(3, 10)).toBe(2);
    expect(heatLevel(6, 10)).toBe(3);
    expect(heatLevel(9, 10)).toBe(4);
    expect(heatLevel(10, 10)).toBe(4);
  });

  it("gives every step a distinct, labelled treatment", () => {
    const styles = [0, 1, 2, 3, 4].map((level) => heatStyle(level as 0 | 1 | 2 | 3 | 4).backgroundColor);
    expect(new Set(styles).size).toBe(5);
    // The two darkest steps switch to white text; the lighter ones stay on ink.
    expect(heatStyle(3).color).toBe("#ffffff");
    expect(heatStyle(1).color).toBe("var(--color-ink)");
  });

  it("finds the busiest cell in a matrix", () => {
    expect(heatMax([[0, 4], [9, 2]])).toBe(9);
    expect(heatMax([])).toBe(0);
  });
});
