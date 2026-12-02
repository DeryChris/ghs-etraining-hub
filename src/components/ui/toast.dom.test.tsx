// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ToastProvider, useActionToast, useToast } from "./toast";

/**
 * The corner answers, and it answers once.
 *
 * The failure this guards against is the initial state: an untouched action
 * state is `{ ok: false, message: null }` — the same shape as a refusal — so a
 * naive hook announces "not saved" before anybody has pressed anything. The
 * second guard is that one save is one toast, however many times React renders.
 */

let container: HTMLDivElement;
let root: Root;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const IDLE = { ok: false, message: null };

function Harness({ state }: { state: { ok?: boolean; message?: string | null; error?: string | null; done?: boolean } }) {
  useActionToast(state, { success: "Saved." });
  return <button type="button">submit</button>;
}

function render(state: Parameters<typeof Harness>[0]["state"]) {
  act(() => {
    root.render(
      <ToastProvider>
        <Harness state={state} />
      </ToastProvider>,
    );
  });
}

describe("useActionToast", () => {
  it("says nothing for an untouched form", () => {
    render(IDLE);
    expect(container.textContent).not.toContain("Saved.");
    expect(container.textContent).not.toContain("not saved");
  });

  it("announces success once, with the action's own sentence", () => {
    render(IDLE);
    render({ ok: true, message: "Training saved." });
    const toasts = container.querySelectorAll("[data-tone]");
    expect(toasts).toHaveLength(1);
    expect(toasts[0].textContent).toContain("Training saved.");
  });

  it("announces a refusal as an error, not a success", () => {
    render(IDLE);
    render({ ok: false, message: "That title is already used." });
    const toasts = container.querySelectorAll("[data-tone]");
    expect(toasts).toHaveLength(1);
    expect(toasts[0].getAttribute("data-tone")).toBe("error");
    expect(toasts[0].getAttribute("role")).toBe("alert");
  });

  it("does not repeat itself when the same state is rendered again", () => {
    const state = { ok: true, message: "Training saved." };
    render(IDLE);
    render(state);
    render(state);
    expect(container.querySelectorAll("[data-tone]")).toHaveLength(1);
  });
});

describe("useToast", () => {
  it("degrades to silence outside a provider instead of throwing", () => {
    function Lonely() {
      const { toast } = useToast();
      return (
        <button type="button" onClick={() => toast({ tone: "info", message: "never seen" })}>
          go
        </button>
      );
    }
    act(() => root.render(<Lonely />));
    const button = container.querySelector("button");
    expect(() => act(() => button?.dispatchEvent(new MouseEvent("click", { bubbles: true })))).not.toThrow();
    expect(container.querySelectorAll("[data-tone]")).toHaveLength(0);
  });
});

