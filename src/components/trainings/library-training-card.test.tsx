/**
 * @vitest-environment jsdom
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server/actions/training-view", () => ({
  loadTrainingViewAction: vi.fn().mockResolvedValue({ ok: false, message: "Preview unavailable" }),
}));
vi.mock("@/components/trainings/resource-viewer", () => ({
  ResourceTiles: () => null,
}));

import { LibraryTrainingCard } from "@/components/trainings/library-training-card";

let container: HTMLDivElement;
let root: Root;
let showModalDescriptor: PropertyDescriptor | undefined;
let closeDescriptor: PropertyDescriptor | undefined;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  showModalDescriptor = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
  closeDescriptor = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  if (showModalDescriptor) Object.defineProperty(HTMLDialogElement.prototype, "showModal", showModalDescriptor);
  else delete (HTMLDialogElement.prototype as Partial<HTMLDialogElement>).showModal;
  if (closeDescriptor) Object.defineProperty(HTMLDialogElement.prototype, "close", closeDescriptor);
  else delete (HTMLDialogElement.prototype as Partial<HTMLDialogElement>).close;
});

describe("the Library training preview", () => {
  it("opens as a centred, fullscreen-capable panel and returns to the card on close", async () => {
    act(() =>
      root.render(
        <LibraryTrainingCard trainingId="training-1" href="/trainings/training-1?from=library">
          <span>Staff support services</span>
        </LibraryTrainingCard>,
      ),
    );

    const trigger = container.querySelector<HTMLAnchorElement>('[aria-haspopup="dialog"]');
    expect(trigger?.getAttribute("aria-expanded")).toBe("false");

    await act(async () => {
      trigger?.click();
      await Promise.resolve();
    });

    const dialog = container.querySelector<HTMLDialogElement>("dialog");
    // Centred on the page: `m-auto` in a native dialog, never anchored to an edge.
    expect(dialog?.classList.contains("overlay-panel")).toBe(true);
    expect(dialog?.className).toContain("m-auto");
    expect(dialog?.classList.contains("overlay-panel-filled")).toBe(false);
    expect(dialog?.open).toBe(true);
    expect(trigger?.getAttribute("aria-expanded")).toBe("true");
    expect(trigger?.className).toContain("ring-2");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[aria-label="Full screen"]')?.click();
      await Promise.resolve();
    });
    expect(dialog?.classList.contains("overlay-panel-filled")).toBe(true);

    act(() => container.querySelector<HTMLButtonElement>('[aria-label="Leave full screen"]')?.click());
    expect(dialog?.classList.contains("overlay-panel-filled")).toBe(false);

    act(() => container.querySelector<HTMLButtonElement>('[aria-label="Close"]')?.click());
    expect(dialog?.open).toBe(false);
    expect(trigger?.getAttribute("aria-expanded")).toBe("false");
  });
});
