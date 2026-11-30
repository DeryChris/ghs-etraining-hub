// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

/**
 * The directory's two promises, as clicks: a card starts folded, and searching a
 * field the administrator knows by name brings up the Programme Area they do not.
 *
 * Both are the kind of thing a type check cannot see — a toggle that changes no
 * state, or a search that filters rows but leaves the parent shut — so they are
 * checked here. The server actions are stubs: this is about what the page shows.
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
  await act(async () =>
    root.render(<ClassificationDirectory areas={areas} assignable={[]} actions={actions} />),
  );
}

function card(name: string): HTMLElement {
  const heading = [...container.querySelectorAll("h2")].find((node) => node.textContent?.includes(name));
  expect(heading, `card ${name}`).toBeTruthy();
  return (heading as HTMLElement).closest("article") as HTMLElement;
}

function toggle(name: string): HTMLButtonElement {
  const button = card(name).querySelector('button[aria-expanded]');
  expect(button, `toggle for ${name}`).not.toBeNull();
  return button as HTMLButtonElement;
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
  it("starts folded, showing the counts and no child rows", async () => {
    await render();

    expect(card("Administration and Support Services").textContent).toContain("5 Programme Fields");
    expect(card("Administration and Support Services").textContent).toContain("2 trainings");
    expect(toggle("Administration and Support Services").getAttribute("aria-expanded")).toBe("false");
    expect(container.textContent).not.toContain("Biomedical Equipment");
  });

  it("opens a card when its header is clicked", async () => {
    await render();
    await act(async () => toggle("Administration and Support Services").click());

    expect(toggle("Administration and Support Services").getAttribute("aria-expanded")).toBe("true");
    expect(container.textContent).toContain("Biomedical Equipment");
    // Five fields is more than the preview, and the rest are named by a button.
    expect(container.textContent).toContain("Show all 5 fields");
  });

  it("reveals the parent of a field the visitor searched for", async () => {
    await render();
    await type("biomedical");

    const admin = card("Administration and Support Services");
    expect(admin, "the parent card is shown").toBeTruthy();
    expect(toggle("Administration and Support Services").getAttribute("aria-expanded")).toBe("true");

    // The match is on screen, marked, and every sibling is there for context.
    expect(admin.textContent).toContain("Biomedical Equipment");
    expect(admin.textContent).toContain("Matched");
    expect(admin.textContent).toContain("Estate Management");
    // The other Programme Area does not match and is not shown.
    expect(container.textContent).not.toContain("Clinical Services");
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

    const clear = [...container.querySelectorAll("button")].find((node) => node.textContent === "Clear search");
    expect(clear).toBeTruthy();
    await act(async () => (clear as HTMLButtonElement).click());

    expect(container.textContent).toContain("Administration and Support Services");
    expect(toggle("Administration and Support Services").getAttribute("aria-expanded")).toBe("false");
  });

  it("lets a card be exactly as tall as its own contents", async () => {
    await render();
    await act(async () => toggle("Administration and Support Services").click());

    // Grid items stretch to the tallest item in the row by default, which drew a
    // tall empty card beside an expanded one — it looked as if both had opened.
    const list = container.querySelector("ul.grid") as HTMLElement;
    expect(list.className).toContain("items-start");
    expect(card("Clinical Services").className).not.toContain("h-full");
  });

  it("switches to the archived classifications", async () => {
    await render();
    const chip = [...container.querySelectorAll("button")].find((node) => node.textContent === "Archived");
    expect(chip).toBeTruthy();
    await act(async () => (chip as HTMLButtonElement).click());

    expect(container.textContent).toContain("No archived classifications");
  });
});
