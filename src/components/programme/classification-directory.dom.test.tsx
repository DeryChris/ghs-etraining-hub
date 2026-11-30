// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

/**
 * The directory's promises, as clicks: a card is a summary and nothing unfolds
 * inside it, the Programme Fields open in a drawer, and searching a field the
 * administrator knows by name brings up the Programme Area they do not.
 *
 * Both are the kind of thing a type check cannot see — a card that quietly grew
 * a panel, or a search that filtered rows but left the parent nowhere — so they
 * are checked here. The server actions are stubs: this is about what is shown.
 */

import { ClassificationDirectory, type ClassificationActions } from "./classification-directory";
import type { ClassificationArea } from "@/lib/classification";

const stub = async () => undefined;
const actions: ClassificationActions = {
  createArea: stub,
  createField: stub,
  updateArea: stub,
  updateField: stub,
  archiveArea: stub,
  archiveField: stub,
  deleteArea: stub,
  deleteField: stub,
  assignPerson: stub,
  unassignPerson: stub,
};

const areas: ClassificationArea[] = [
  {
    id: "area-admin",
    code: "PF-ADM",
    name: "Administration and Support Services",
    description: null,
    isArchived: false,
    directTrainingCount: 0,
    trainingCount: 2,
    fields: [
      { id: "f-bme", code: "PF-ADM-01", name: "Biomedical Equipment", description: null, isArchived: false, trainingCount: 2, fileCount: 0, people: [] },
      { id: "f-estate", code: "PF-ADM-02", name: "Estate Management", description: null, isArchived: false, trainingCount: 0, fileCount: 0, people: [] },
      { id: "f-admin", code: "PF-ADM-03", name: "Health Administration", description: null, isArchived: false, trainingCount: 0, fileCount: 0, people: [] },
      { id: "f-transport", code: "PF-ADM-04", name: "Transport Management", description: null, isArchived: false, trainingCount: 0, fileCount: 0, people: [] },
      { id: "f-records", code: "PF-ADM-05", name: "Records Management", description: null, isArchived: false, trainingCount: 0, fileCount: 0, people: [] },
    ],
  },
  {
    id: "area-clin",
    code: "PF-CLN",
    name: "Clinical Services",
    description: null,
    isArchived: false,
    directTrainingCount: 0,
    trainingCount: 0,
    fields: [
      { id: "f-mid", code: "PF-CLN-01", name: "Midwifery", description: null, isArchived: false, trainingCount: 0, fileCount: 0, people: [] },
    ],
  },
];

let container: HTMLDivElement;
let root: Root;

beforeAll(() => {
  // `<dialog>`'s modal methods are not implemented in jsdom.
  const proto = HTMLDialogElement.prototype as unknown as Record<string, unknown>;
  proto.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
  // jsdom has no layout, so it has no scrolling either.
  Element.prototype.scrollIntoView = () => undefined;
});

beforeEach(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function render() {
  await act(async () => root.render(<ClassificationDirectory areas={areas} assignable={[]} actions={actions} />));
}

function card(name: string): HTMLElement {
  const heading = [...container.querySelectorAll("h2")].find((node) => node.textContent?.includes(name));
  expect(heading, `card ${name}`).toBeTruthy();
  return (heading as HTMLElement).closest("article") as HTMLElement;
}

function button(name: string, within: ParentNode = container): HTMLButtonElement {
  const found = [...within.querySelectorAll("button")].find((node) => node.textContent?.includes(name));
  expect(found, `button ${name}`).toBeTruthy();
  return found as HTMLButtonElement;
}

/** The panel the browser has been told to show. */
function openPanel(): HTMLElement | null {
  return document.querySelector("dialog[open]") as HTMLElement | null;
}

async function type(value: string) {
  const input = container.querySelector('input[type="search"]') as HTMLInputElement;
  expect(input).not.toBeNull();
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("the Programme Area directory", () => {
  it("shows a card per area with its counts and no child rows", async () => {
    await render();

    const admin = card("Administration and Support Services");
    expect(admin.textContent).toContain("5 Programme Fields");
    expect(admin.textContent).toContain("2 trainings");
    expect(container.textContent).not.toContain("Biomedical Equipment");
    expect(openPanel()).toBeNull();
  });

  it("opens the Programme Fields in a drawer instead of unfolding the card", async () => {
    await render();
    await act(async () => button("View 5 Programme Fields", card("Administration and Support Services")).click());

    const drawer = openPanel();
    expect(drawer).not.toBeNull();
    expect(drawer?.textContent).toContain("Programme Area · PF-ADM");
    expect(drawer?.textContent).toContain("Biomedical Equipment");
    expect(drawer?.textContent).toContain("Estate Management");
    expect(drawer?.textContent).toContain("Records Management");

    // Every row is inside the panel; nothing unfolded into the card itself.
    const rows = [...container.querySelectorAll('li[id^="field-"]')];
    expect(rows).toHaveLength(5);
    expect(rows.every((row) => row.closest("dialog"))).toBe(true);
  });

  it("reveals the parent of a field the visitor searched for", async () => {
    await render();
    await type("biomedical");

    const admin = card("Administration and Support Services");
    expect(admin.textContent).toContain("Found");
    expect(container.textContent).not.toContain("Clinical Services");

    await act(async () => button("Biomedical Equipment", admin).click());
    expect(openPanel()?.textContent).toContain("Biomedical Equipment");
    expect(openPanel()?.textContent).toContain("Matched");
  });

  it("finds an area by its code", async () => {
    await render();
    await type("pf-cln");

    expect(card("Clinical Services")).toBeTruthy();
    expect(container.textContent).not.toContain("Administration and Support Services");
  });

  it("says so when nothing matches, and clears back to the directory", async () => {
    await render();
    await type("radiography");

    expect(container.textContent).toContain("No matching classifications found");
    await act(async () => button("Clear search").click());

    expect(container.textContent).toContain("Administration and Support Services");
    expect(openPanel()).toBeNull();
  });

  it("lets a card be exactly as tall as its own contents", async () => {
    await render();

    // Grid items stretch to the tallest item in the row by default, which drew a
    // tall empty card beside a taller one — it looked as if both had opened.
    const list = container.querySelector("ul.grid") as HTMLElement;
    expect(list.className).toContain("items-start");
  });

  it("switches to the archived classifications", async () => {
    await render();
    await act(async () => button("Archived").click());

    expect(container.textContent).toContain("No archived classifications");
  });
});
