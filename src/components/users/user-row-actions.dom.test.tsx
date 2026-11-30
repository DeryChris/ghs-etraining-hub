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

const districts = [{ id: "d-wa", name: "Wa Municipal" }];
const subDistricts = [{ id: "s-wa", districtId: "d-wa", name: "Wa Central" }];
const facilities = [{ id: "f-hosp", districtId: "d-wa", subDistrictId: "s-wa", name: "Wa Regional Hospital" }];

async function renderRow(
  overrides: {
    facility?: string | null;
    posting?: { districtId: string | null; subDistrictId: string | null; facilityId: string | null };
  } = {},
) {
  await act(async () =>
    root.render(
      /* The real row sits in a right-aligned table cell; keep that here, so any
         style that leaks into the overlays shows up in the tests too. */
      <div className="text-right">
        <UserRowActions
          compact
          userId="00000000-0000-0000-0000-000000000001"
          fullName="Ama Mensah"
          email="ama@example.gov.gh"
          role="LEARNER"
          region="Upper West"
          grade="Midwife"
          facility={overrides.facility === undefined ? "Wa Regional Hospital" : overrides.facility}
          posting={overrides.posting}
          districts={districts}
          subDistricts={subDistricts}
          facilities={facilities}
          isActive
          isUnitHead={false}
          isSelf={false}
          fields={[]}
          grants={{ fieldIds: [], areaIds: [] }}
        />
      </div>,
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

  it("does not inherit the table cell's right alignment", async () => {
    await renderRow();
    await choose("View and edit details");

    // Labels and hints were right-aligned inside a `text-right` cell while the
    // inputs stayed left. The panel states its own alignment.
    expect(document.querySelector("dialog")?.className).toContain("text-start");
  });

  it("edits the posting with the establishment lists, opened on today's place", async () => {
    await renderRow({ posting: { districtId: "d-wa", subDistrictId: "s-wa", facilityId: "f-hosp" } });
    await choose("View and edit details");

    const dialog = document.querySelector("dialog");
    expect(dialog).not.toBeNull();
    // The three ids are what the filters, the notices and the district boundary match on.
    // A Select posts through a real (hidden) <select>, so that is where the value lives.
    expect(dialog?.querySelector<HTMLSelectElement>('select[name="districtId"]')?.value).toBe("d-wa");
    expect(dialog?.querySelector<HTMLSelectElement>('select[name="subDistrictId"]')?.value).toBe("s-wa");
    expect(dialog?.querySelector<HTMLSelectElement>('select[name="facilityId"]')?.value).toBe("f-hosp");
    // No free-text place field is left to type an unresolvable spelling into.
    expect(dialog?.querySelector('input[name="facility"]')).toBeNull();
    expect(dialog?.querySelector('input[name="region"]')).toBeNull();
    expect(dialog?.textContent).toContain("Wa Municipal");
  });

  it("says out loud when the payroll text was never linked to a facility", async () => {
    await renderRow({ facility: "Wa Regional Hospital", posting: { districtId: null, subDistrictId: null, facilityId: null } });
    await choose("View and edit details");

    expect(document.querySelector("dialog")?.textContent).toContain("not linked to the establishment list");
  });

  it("opens the password dialog when the menu item is chosen", async () => {
    await renderRow();
    await choose("Reset password");

    const dialogs = [...document.querySelectorAll("dialog")];
    expect(dialogs.some((node) => node.textContent?.toLowerCase().includes("password"))).toBe(true);
  });
});
