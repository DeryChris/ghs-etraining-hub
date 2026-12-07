import { describe, expect, it } from "vitest";
import { withOtherSlices } from "./donut";

const total = (items: { value: number }[]) => items.reduce((sum, item) => sum + item.value, 0);

describe("withOtherSlices", () => {
  it("keeps a short list exactly as it is, ranked", () => {
    expect(
      withOtherSlices([
        { label: "A", value: 3 },
        { label: "B", value: 9 },
      ]),
    ).toEqual([
      { label: "B", value: 9 },
      { label: "A", value: 3 },
    ]);
  });

  it("groups the tail without losing any of the total", () => {
    const items = [
      { label: "A", value: 50 },
      { label: "B", value: 20 },
      { label: "C", value: 10 },
      { label: "D", value: 7 },
      { label: "E", value: 5 },
      { label: "F", value: 3 },
      { label: "G", value: 1 },
    ];
    const slices = withOtherSlices(items, 4);
    expect(slices.map((slice) => slice.label)).toEqual(["A", "B", "C", "D", "Other"]);
    expect(slices.at(-1)?.value).toBe(9);
    expect(total(slices)).toBe(total(items));
  });

  it("drops empty categories, because an empty arc is not a slice", () => {
    expect(
      withOtherSlices([
        { label: "A", value: 0 },
        { label: "B", value: 4 },
      ]),
    ).toEqual([{ label: "B", value: 4 }]);
    expect(withOtherSlices([], 5)).toEqual([]);
  });
});
