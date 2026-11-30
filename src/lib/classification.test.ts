import { describe, expect, it } from "vitest";
import {
  buildClassificationView,
  classificationSummary,
  fieldState,
  isSelectable,
  type ClassificationArea,
} from "./classification";

function field(name: string, code: string, overrides: Partial<ClassificationArea["fields"][number]> = {}) {
  return {
    id: `id-${code}`,
    code,
    name,
    description: null,
    isArchived: false,
    trainingCount: 0,
    fileCount: 0,
    people: [],
    ...overrides,
  };
}

const admin = (overrides: Partial<ClassificationArea> = {}): ClassificationArea => {
  const fields = overrides.fields ?? [
    field("Biomedical Equipment", "PF-ADM-01", { trainingCount: 2 }),
    field("Estate Management", "PF-ADM-02"),
    field("Health Administration", "PF-ADM-03"),
    field("Transport Management", "PF-ADM-04"),
  ];
  return {
    id: "area-admin",
    code: "PF-ADM",
    name: "Administration and Support Services",
    description: null,
    isArchived: false,
    directTrainingCount: 0,
    trainingCount: fields.reduce((total, row) => total + row.trainingCount, 0),
    ...overrides,
    fields,
  };
};

const clinical = (): ClassificationArea =>
  admin({
    id: "area-clin",
    code: "PF-CLN",
    name: "Clinical Services",
    fields: [field("Midwifery", "PF-CLN-01"), field("Nursing", "PF-CLN-02")],
  });

const areas = (): ClassificationArea[] => [admin(), clinical()];

describe("archived state of a pair", () => {
  it("derives an active child's state from its parent", () => {
    expect(fieldState({ isArchived: false }, false)).toBe("active");
    expect(fieldState({ isArchived: false }, true)).toBe("archived-with-area");
  });

  it("keeps a field's own archive flag independent of the parent", () => {
    expect(fieldState({ isArchived: true }, false)).toBe("archived");
    expect(fieldState({ isArchived: true }, true)).toBe("archived");
  });

  it("offers only a field that is active on its own and inside an active area", () => {
    expect(isSelectable({ isArchived: false }, false)).toBe(true);
    expect(isSelectable({ isArchived: false }, true)).toBe(false);
    expect(isSelectable({ isArchived: true }, false)).toBe(false);
  });
});

describe("search across the hierarchy", () => {
  it("reveals the parent area when a field name is typed", () => {
    const view = buildClassificationView(areas(), { query: "biomedical" });

    expect(view.entries).toHaveLength(1);
    expect(view.entries[0].area.name).toBe("Administration and Support Services");
    expect(view.entries[0].open).toBe(true);
    expect(view.entries[0].matchedFieldIds).toEqual(["id-PF-ADM-01"]);
  });

  it("shows every field of the matched parent, not only the match", () => {
    const view = buildClassificationView(areas(), { query: "biomedical" });
    expect(view.entries[0].fields.map((row) => row.name)).toEqual([
      "Biomedical Equipment",
      "Estate Management",
      "Health Administration",
      "Transport Management",
    ]);
  });

  it("matches an area by name without highlighting any field", () => {
    const view = buildClassificationView(areas(), { query: "clinical" });
    expect(view.entries).toHaveLength(1);
    expect(view.entries[0].areaMatched).toBe(true);
    expect(view.entries[0].matchedFieldIds).toEqual([]);
  });

  it("matches codes at both levels", () => {
    expect(buildClassificationView(areas(), { query: "pf-cln" }).entries[0].area.code).toBe("PF-CLN");
    expect(buildClassificationView(areas(), { query: "pf-adm-04" }).entries[0].matchedFieldIds).toEqual([
      "id-PF-ADM-04",
    ]);
  });

  it("ignores case, padding and repeated spaces", () => {
    expect(buildClassificationView(areas(), { query: "  TRANSPORT   MANAGEMENT " }).entries).toHaveLength(1);
    expect(buildClassificationView(areas(), { query: "midwifery" }).entries[0].area.id).toBe("area-clin");
  });

  it("returns nothing rather than everything when nothing matches", () => {
    const view = buildClassificationView(areas(), { query: "radiography" });
    expect(view.entries).toEqual([]);
    expect(view.fieldCount).toBe(0);
  });

  it("keeps the compact preview when there is no search", () => {
    const long = admin({
      fields: Array.from({ length: 7 }, (_, index) => field(`Field ${index + 1}`, `PF-ADM-0${index + 1}`)),
    });
    const view = buildClassificationView([long], {});

    expect(view.entries[0].fields).toHaveLength(4);
    expect(view.entries[0].hiddenFieldCount).toBe(3);
    expect(view.entries[0].open).toBe(false);
  });

  it("shows a match that sits past the preview without being searched for it", () => {
    const long = admin({
      fields: Array.from({ length: 7 }, (_, index) => field(`Field ${index + 1}`, `PF-ADM-0${index + 1}`)),
    });
    const view = buildClassificationView([long], { query: "field 7" });

    expect(view.entries[0].fields).toHaveLength(7);
    expect(view.entries[0].matchedFieldIds).toEqual(["id-PF-ADM-07"]);
    expect(view.entries[0].hiddenFieldCount).toBe(0);
  });
});

describe("showing everything a card holds", () => {
  it("returns every field of a card the visitor expanded", () => {
    const long = admin({
      fields: Array.from({ length: 7 }, (_, index) => field(`Field ${index + 1}`, `PF-ADM-0${index + 1}`)),
    });
    const view = buildClassificationView([long], { expandAreaIds: [long.id] });

    expect(view.entries[0].fields).toHaveLength(7);
    expect(view.entries[0].hiddenFieldCount).toBe(0);
    expect(view.entries[0].open).toBe(false);
  });
});

describe("filters", () => {
  it("lists only areas with fields, and only areas without", () => {
    const empty = admin({ id: "area-empty", code: "PF-EMP", name: "Empty Area", fields: [] });

    expect(buildClassificationView([...areas(), empty], { filter: "with-fields" }).entries).toHaveLength(2);
    const without = buildClassificationView([...areas(), empty], { filter: "without-fields" }).entries;
    expect(without.map((entry) => entry.area.name)).toEqual(["Empty Area"]);
  });

  it("lists areas that have trainings", () => {
    const view = buildClassificationView(areas(), { filter: "with-trainings" });
    expect(view.entries.map((entry) => entry.area.id)).toEqual(["area-admin"]);
  });

  it("hides archived areas from the active filters", () => {
    const retired = admin({ id: "area-old", code: "PF-OLD", name: "Retired Services", isArchived: true });
    expect(buildClassificationView([...areas(), retired], { filter: "all" }).entries).toHaveLength(2);
  });

  it("applies a filter and a search together", () => {
    expect(buildClassificationView(areas(), { filter: "with-trainings", query: "midwifery" }).entries).toEqual([]);
  });
});

describe("archived view", () => {
  const archivedField = field("Estate Management", "PF-ADM-02", { isArchived: true });
  const retired = admin({
    id: "area-old",
    code: "PF-OLD",
    name: "Retired Services",
    isArchived: true,
    fields: [field("Old Field", "PF-OLD-01"), field("Older Field", "PF-OLD-02", { isArchived: true })],
  });
  const live = admin({
    fields: [field("Biomedical Equipment", "PF-ADM-01"), archivedField],
  });

  it("shows archived fields under their still-active parent", () => {
    const view = buildClassificationView([live, retired], { filter: "archived" });
    const entry = view.entries.find((row) => row.area.id === "area-admin");

    expect(entry?.fields.map((row) => row.name)).toEqual(["Estate Management"]);
    expect(view.archived).toBe(true);
  });

  it("shows an archived area with the fields it would bring back", () => {
    const view = buildClassificationView([live, retired], { filter: "archived" });
    const entry = view.entries.find((row) => row.area.id === "area-old");

    // "Old Field" has no flag of its own: it is archived because its area is.
    expect(entry?.fields.map((row) => row.name)).toEqual(["Old Field", "Older Field"]);
  });

  it("leaves the active directory alone", () => {
    const view = buildClassificationView([live, retired], { filter: "all" });
    expect(view.entries).toHaveLength(1);
    expect(view.entries[0].fields.map((row) => row.name)).toEqual(["Biomedical Equipment"]);
  });

  it("searches inside the archived view too", () => {
    const view = buildClassificationView([live, retired], { filter: "archived", query: "older" });
    expect(view.entries).toHaveLength(1);
    expect(view.entries[0].matchedFieldIds).toEqual(["id-PF-OLD-02"]);
  });
});

describe("the summary sentence", () => {
  it("describes the whole tree when nothing narrows it", () => {
    expect(classificationSummary(buildClassificationView(areas(), {}), 2)).toBe("2 areas · 6 fields");
  });

  it("says how much of the tree is showing when something does", () => {
    expect(classificationSummary(buildClassificationView(areas(), { query: "midwifery" }), 2)).toBe(
      "1 of 2 areas · 2 fields shown",
    );
  });

  it("counts the fields a collapsed card is holding back", () => {
    const long = admin({
      fields: Array.from({ length: 7 }, (_, index) => field(`Field ${index + 1}`, `PF-ADM-0${index + 1}`)),
    });
    // Four rows are drawn; seven exist, and the sentence above the directory says so.
    expect(classificationSummary(buildClassificationView([long], {}), 1)).toBe("1 area · 7 fields");
  });

  it("has an empty archived sentence", () => {
    expect(classificationSummary(buildClassificationView(areas(), { filter: "archived" }), 2)).toBe("Nothing archived");
  });
});
