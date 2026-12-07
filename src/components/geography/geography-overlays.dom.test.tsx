// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

/**
 * The geography page keeps its management in overlays — and the overlays open.
 *
 * Two failures are possible here and neither shows up in a type check: a menu
 * that renders its own dialog and unmounts it in the same click (the failure the
 * user directory shipped with), and a "Manage district" button that changes no
 * state at all. Both are click tests, so here are the clicks.
 */

import { DistrictCard } from "./district-card";
import { RegionActions } from "./region-actions";
import type { GeographyDistrict } from "@/lib/geography";

const action = async () => undefined;

const district: GeographyDistrict = {
  id: "d-wa",
  name: "Wa Municipal",
  kind: "MUNICIPAL",
  capital: "Wa",
  subDistricts: [
    { id: "s-central", name: "Wa Central" },
    { id: "s-east", name: "Wa East" },
  ],
  facilities: [
    {
      id: "f-hosp",
      name: "Wa Regional Hospital",
      type: "REGIONAL_HOSPITAL",
      ownership: "GHS",
      isActive: true,
      subDistrictId: "s-central",
    },
    {
      id: "f-chps",
      name: "Busa CHPS",
      type: "CHPS_COMPOUND",
      ownership: "GHS",
      isActive: false,
      subDistrictId: "s-east",
    },
  ],
};

const drawer = {
  createSubDistrict: action,
  updateSubDistrict: action,
  deleteSubDistrict: action,
  createFacility: action,
  updateFacility: action,
  setFacilityActive: action,
  deleteFacility: action,
};

let container: HTMLDivElement;
let root: Root;

beforeAll(() => {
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

async function renderCard(canEditDistrict = true) {
  await act(async () =>
    root.render(
      <DistrictCard
        district={district}
        regionId="r-uw"
        regionName="Upper West"
        canEditDistrict={canEditDistrict}
        canManageChildren
        updateDistrict={action}
        deleteDistrict={action}
        drawer={drawer}
      />,
    ),
  );
}

/** The overlay that is actually showing content — closed dialogs render nothing. */
function openDialog(): HTMLDialogElement | undefined {
  return [...document.querySelectorAll("dialog")].find((node) => (node.textContent ?? "").length > 0);
}

async function clickButton(label: string) {
  const button = [...document.querySelectorAll("button")].find((node) =>
    (node.textContent ?? "").trim().includes(label),
  );
  expect(button, `button “${label}”`).toBeTruthy();
  await act(async () => (button as HTMLButtonElement).click());
}

async function chooseMenuItem(label: string) {
  const trigger = container.querySelector('button[aria-haspopup="menu"]');
  expect(trigger).not.toBeNull();
  await act(async () => (trigger as HTMLButtonElement).click());

  const item = [...document.querySelectorAll('[role="menuitem"]')].find((node) =>
    (node.textContent ?? "").includes(label),
  );
  expect(item, `menu item “${label}”`).toBeTruthy();
  await act(async () => (item as HTMLButtonElement).click());
}

describe("district card overlays", () => {
  it("opens the district drawer from the card", async () => {
    await renderCard();
    await clickButton("Manage district");

    const dialog = openDialog();
    expect(dialog).toBeDefined();
    expect(dialog?.textContent).toContain("District overview");
    expect(dialog?.textContent).toContain("Wa Central");
    expect(dialog?.textContent).toContain("Wa Regional Hospital");
  });

  it("opens the same drawer from the three-dot menu", async () => {
    await renderCard();
    await chooseMenuItem("View district details");
    expect(openDialog()?.textContent).toContain("District overview");
  });

  it("opens the edit dialog from the menu", async () => {
    await renderCard();
    await chooseMenuItem("Edit district");
    expect(openDialog()?.textContent).toContain("Edit Wa Municipal");
  });

  it("opens a confirmation before deleting", async () => {
    await renderCard();
    await chooseMenuItem("Delete district");
    expect(openDialog()?.textContent).toContain("Delete Wa Municipal?");
  });

  it("adds a sub-district inside the drawer without leaving it", async () => {
    await renderCard();
    await clickButton("Manage district");
    await clickButton("Add sub-district");

    const dialog = openDialog();
    expect(dialog?.textContent).toContain("Sub-district name");
    // The parent district is fixed by the drawer, not chosen in the form.
    const parent = dialog?.querySelector<HTMLInputElement>('input[name="districtId"]');
    expect(parent?.value).toBe("d-wa");
  });

  it("asks before throwing away what was typed in a step", async () => {
    await renderCard();
    await clickButton("Manage district");
    await clickButton("Add sub-district");

    const input = openDialog()?.querySelector<HTMLInputElement>('input[name="name"]');
    expect(input).toBeTruthy();
    await act(async () => {
      const field = input as HTMLInputElement;
      field.value = "Wa Central";
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });

    await clickButton("Cancel");
    expect(openDialog()?.textContent).toContain("Leave without saving?");

    await clickButton("Keep editing");
    expect(openDialog()?.textContent).toContain("Sub-district name");
    expect(openDialog()?.textContent).not.toContain("Leave without saving?");
  });

  it("edits a facility in a focused step of the drawer", async () => {
    await renderCard();
    await clickButton("Manage district");

    const menu = [...document.querySelectorAll('button[aria-haspopup="menu"]')].find(
      (node) => node.getAttribute("aria-label") === "Actions for Wa Regional Hospital",
    );
    expect(menu).toBeTruthy();
    await act(async () => (menu as HTMLButtonElement).click());

    // A menu inside the drawer must render inside the dialog: a body-level portal
    // paints underneath a top-layer <dialog>, which reads as a dead button.
    expect(openDialog()?.querySelector('[role="menu"]')).not.toBeNull();

    const edit = [...document.querySelectorAll('[role="menuitem"]')].find((node) =>
      (node.textContent ?? "").includes("Edit facility"),
    );
    expect(edit).toBeTruthy();
    await act(async () => (edit as HTMLButtonElement).click());

    const dialog = openDialog();
    expect(dialog?.textContent).toContain("Facility name");
    expect(dialog?.textContent).toContain("Parent district");
  });

  it("offers no rename or delete to somebody who may not change a district", async () => {
    await renderCard(false);
    await clickButton("Manage district");

    const trigger = container.querySelector('button[aria-haspopup="menu"]');
    await act(async () => (trigger as HTMLButtonElement).click());
    const labels = [...document.querySelectorAll('[role="menuitem"]')].map((node) => node.textContent ?? "");
    expect(labels).toEqual(["View district details"]);
  });
});

describe("region card menu", () => {
  async function renderRegion(canEdit: boolean) {
    await act(async () =>
      root.render(
        <RegionActions
          region={{ id: "r-uw", code: "UW", name: "Upper West" }}
          counts={{ districts: 11, subDistricts: 75, facilities: 445 }}
          canEdit={canEdit}
          updateRegion={action}
        />,
      ),
    );
  }

  it("shows the region's own counts", async () => {
    await renderRegion(true);
    await chooseMenuItem("View region details");
    const text = openDialog()?.textContent ?? "";
    expect(text).toContain("Upper West Region");
    expect(text).toContain("445");
  });

  it("never offers deleting the only live region", async () => {
    await renderRegion(true);
    const trigger = container.querySelector('button[aria-haspopup="menu"]');
    await act(async () => (trigger as HTMLButtonElement).click());
    const labels = [...document.querySelectorAll('[role="menuitem"]')].map((node) => node.textContent ?? "");
    expect(labels.some((label) => /delete/i.test(label))).toBe(false);
  });

  it("hides the edit step from a reader who may not change it", async () => {
    await renderRegion(false);
    const trigger = container.querySelector('button[aria-haspopup="menu"]');
    await act(async () => (trigger as HTMLButtonElement).click());
    const labels = [...document.querySelectorAll('[role="menuitem"]')].map((node) => node.textContent ?? "");
    expect(labels).toEqual(["View region details"]);
  });
});
