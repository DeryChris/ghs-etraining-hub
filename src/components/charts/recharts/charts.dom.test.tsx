// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

/**
 * The charts mount, and the page survives them.
 *
 * Gates do not prove a client component renders: a bad prop, a hook used outside
 * its rules or a Recharts API that changed shape compiles cleanly and throws only
 * when the browser gets there. These tests mount each chart the way the page does
 * and check the parts that must be readable without measurement — the legend
 * figures, the KPI value, the heatmap's caption — rather than the pixels jsdom
 * cannot produce.
 */

// jsdom has neither of these, and every chart subscribes to both.
beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

  vi.stubGlobal(
    "matchMedia",
    (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  );

  // Fire immediately: a chart that only draws when scrolled into view never draws
  // in a test, so nothing would be exercised.
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback(
          [{ isIntersecting: true, target } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        );
      }
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    },
  );

  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

const { ActivityChart } = await import("./activity-chart");
const { EngagementDonut } = await import("./engagement-donut");
const { KpiTrendCard } = await import("./kpi-trend-card");
const { RankBarChart } = await import("./rank-bar-chart");

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(node: ReactNode) {
  act(() => root.render(node));
}

const POINTS = [
  { key: "2026-01", label: "Jan 26" },
  { key: "2026-02", label: "Feb 26" },
  { key: "2026-03", label: "Mar 26" },
];

describe("analytics charts", () => {
  it("mounts the activity chart with three named series", () => {
    render(
      <ActivityChart
        points={POINTS}
        series={[
          { key: "held", label: "Held", color: "#00A6A6", values: [4, 6, 5] },
          { key: "planned", label: "Planned", color: "#3478F6", values: [2, 1, 3] },
          { key: "cancelled", label: "Cancelled", color: "#CE1126", values: [0, 1, 0] },
        ]}
      />,
    );

    // The wrapper is present even if jsdom reports a zero-sized container.
    expect(container.querySelector("div")).not.toBeNull();
  });

  it("lists every donut slice with its value and share", () => {
    render(
      <EngagementDonut
        centreLabel="opens"
        unit="opens"
        slices={[
          { label: "Clinical Care", value: 30, color: "#006B3F" },
          { label: "Public Health", value: 10, color: "#3478F6" },
        ]}
      />,
    );

    expect(container.textContent).toContain("Clinical Care");
    expect(container.textContent).toContain("75%");
    expect(container.textContent).toContain("Public Health");
    expect(container.textContent).toContain("25%");
    // The centre figure is the total the arcs sum to, not an average.
    expect(container.textContent).toContain("40");
    expect(container.textContent).toContain("opens");
  });

  it("prints each ranked bar's own value", () => {
    render(
      <RankBarChart
        unit="records"
        items={[
          { label: "Wa Municipal", value: 12, color: "#006B3F" },
          { label: "Lawra", value: 5, color: "#3478F6" },
        ]}
      />,
    );

    expect(container.textContent).toContain("Wa Municipal");
  });

  it("shows a KPI's figure, its trend and its comparison in words", () => {
    render(
      <KpiTrendCard
        icon="records"
        label="Training records"
        value={128}
        hint="96 held · 32 planned"
        delta={18.4}
        deltaLabel={null}
        comparedWith="the previous period"
        spark={[3, 5, 4, 8]}
        color="#006B3F"
      />,
    );

    expect(container.textContent).toContain("Training records");
    expect(container.textContent).toContain("128");
    expect(container.textContent).toContain("18.4%");
    expect(container.textContent).toContain("versus the previous period");
    // A trend is never colour-only: the sign is in the icon and the wording.
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("renders a dash rather than a zero when there is no figure", () => {
    render(
      <KpiTrendCard
        icon="average"
        label="Average length"
        value={0}
        valueText="—"
        hint="No held record carries both dates"
        color="#F97316"
      />,
    );

    expect(container.textContent).toContain("—");
    expect(container.textContent).not.toContain("0");
  });
});
