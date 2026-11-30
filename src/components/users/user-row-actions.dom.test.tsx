// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The menu opens the dialog — it does not own it.
 *
 * This is the bug that shipped: the dialogs lived inside the portalled menu, so
 * choosing an action opened a dialog and unmounted it in the same click. A menu
 * that renders buttons but nothing happens is the kind of failure only a click
 * test catches, so here is the click.
 */

vi.mock("@/lib/server/actions/users", () => ({
  resetUserPasswordAction: async () => ({ ok: true, message: null }),
  sendPasswordResetAction: async () => ({ ok: true, message: null }),
  setUserAccessAction: async () => ({ ok: true, message: null }),
  updateUserDetailsAction: async () => ({ ok: true, message: null }),
  changeUserRoleAction: async () => ({ ok: true, message: null }),
  setUserActiveAction: async () => ({ ok: true, message: null }),
}));

import { UserRowActions } from "./user-row-actions";

let container: HTMLDivElement;
let root: Root;

beforeAll(() => {
  // jsdom has no modal dialog; the component only needs the element to exist.
  HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) {
    this.open = false;
  };
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderRow() {
  await act(async () =>
    root.render(
      <UserRowActions
        compact
        userId="00000000-0000-0000-0000-000000000001"
        fullName="Ama Mensah"
        email="ama@example.gov.gh"
        role="LEARNER"
        region="Upper West"
        grade="Midwife"
        facility="Wa Regional Hospital"
        isActive
        isUnitHead={false}
        isSelf={false}
        fields={[]}
        grants={{ fieldIds: [], areaIds: [] }}
      />,
    ),
  );
}

async function choose(label: string) {
  const trigger = container.querySelector('button[aria-haspopup="menu"]');
  expect(trigger).not.toBeNull();
  await act(async () => (trigger as HTMLButtonElement).click());

  const items = [...document.querySelectorAll('[role="menuitem"]')];
  const item = items.find((node) => node.textContent?.includes(label));
  expect(item, `menu item “${label}”`).toBeTruthy();
  await act(async () => (item as HTMLButtonElement).click());
}

describe("UserRowActions compact menu", () => {
  it("renders the menu trigger in the row", async () => {
    await renderRow();
    expect(container.textContent).not.toContain("View and edit details");
  });

  it("opens the details dialog when the menu item is chosen", async () => {
    await renderRow();
    await choose("View and edit details");

    const dialog = document.querySelector("dialog");
    expect(dialog).not.toBeNull();
    // The panel only renders its contents while open, so the title proves it opened.
    expect(dialog?.textContent).toContain("Edit details");
  });

  it("opens the password dialog when the menu item is chosen", async () => {
    await renderRow();
    await choose("Reset password");

    const dialogs = [...document.querySelectorAll("dialog")];
    expect(dialogs.some((node) => node.textContent?.toLowerCase().includes("password"))).toBe(true);
  });
});
