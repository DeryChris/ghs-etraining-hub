// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The figures keep up on their own — and say so.
 *
 * The behaviour worth pinning is the timer and the manual control, because the
 * failure this replaced was silence: a dashboard that never asked again and never
 * admitted how old it was.
 */
const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

const { LiveRefresh } = await import("./live-refresh");

let container: HTMLDivElement;
let root: Root;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  refresh.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function render(props: { seconds?: number; status?: boolean } = {}) {
  act(() => {
    root.render(<LiveRefresh label="service statistics" seconds={props.seconds ?? 30} status={props.status ?? true} />);
  });
}

describe("LiveRefresh", () => {
  it("asks the server for the page again on its own timer", () => {
    vi.useFakeTimers();
    render();
    expect(refresh).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(refresh).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("offers a manual refresh, and says how old the figures are", () => {
    render();
    const button = container.querySelector("button");
    expect(button?.textContent).toContain("Refresh now");
    expect(container.textContent).toContain("Live figures");
    expect(container.textContent).toContain("just now");

    act(() => button?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("renders nothing where a visible strip would be noise", () => {
    render({ status: false });
    expect(container.textContent).toBe("");
  });
});
