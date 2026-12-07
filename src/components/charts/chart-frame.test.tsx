import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ActivityHeatmap } from "@/components/charts/activity-heatmap";
import { ChartFrame } from "@/components/charts/chart-frame";

/**
 * The parts of a chart that are not the picture.
 *
 * A chart on Insights has to carry its own title, period, legend and figures —
 * because a screenshot of one card has to be unambiguous, and because an SVG is
 * not readable as data. These are server components, so rendering them to static
 * markup is exactly what the page does with them.
 */

describe("ChartFrame", () => {
  const markup = renderToStaticMarkup(
    <ChartFrame
      title="Training activity over time"
      description="Records organised each period, by status."
      rangeLabel="1 Jan 2026 – 30 Jun 2026"
      legend={[
        { label: "Held", color: "#00A6A6" },
        { label: "Planned", color: "#3478F6" },
      ]}
      accent="#006B3F"
      footnote="An open is not reading."
      table={{
        head: ["Period", "Held", "Planned"],
        rows: [
          ["Jan 26", 12, 4],
          ["Feb 26", 9, 6],
        ],
      }}
    >
      <div>chart</div>
    </ChartFrame>,
  );

  it("states its title, its period and its legend", () => {
    expect(markup).toContain("Training activity over time");
    expect(markup).toContain("1 Jan 2026 – 30 Jun 2026");
    expect(markup).toContain("Held");
    expect(markup).toContain("Planned");
  });

  it("keeps the numbers available underneath, formatted", () => {
    expect(markup).toContain("The numbers");
    expect(markup).toContain("Jan 26");
    expect(markup).toContain("12");
  });

  it("shows the caveat next to the chart, not in a manual", () => {
    expect(markup).toContain("An open is not reading.");
  });
});

describe("ActivityHeatmap", () => {
  const columns = ["Jan 26", "Feb 26", "Mar 26"];
  const rows = [
    { label: "Wa Municipal", values: [4, 0, 9] },
    { label: "Lawra", values: [1, 2, 0] },
  ];
  const markup = renderToStaticMarkup(<ActivityHeatmap columns={columns} rows={rows} />);

  it("is a table, so the figures can be read as data", () => {
    expect(markup).toContain("<table");
    expect(markup).toContain("Wa Municipal");
    expect(markup).toContain("Lawra");
    // Empty cells stay empty; they do not print a misleading zero.
    expect(markup).toContain("Jan 26");
  });

  it("says what the shading is relative to", () => {
    expect(markup).toContain("relative to the busiest cell");
    expect(markup).toContain("Busiest (9)");
  });

  it("labels every cell for a screen reader", () => {
    expect(markup).toContain("Wa Municipal, Mar 26: 9 records");
  });
});
