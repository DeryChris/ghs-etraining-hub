import { describe, expect, it } from "vitest";
import {
  describeParsedStaffIds,
  parseStaffIdList,
  previewStaffIdImport,
  ROSTER_PASTE_LIMIT,
} from "./roster-import";

describe("parseStaffIdList", () => {
  it("takes a spreadsheet column whichever way it was pasted", () => {
    expect(parseStaffIdList("100234\n100235\n100236").ids).toEqual(["100234", "100235", "100236"]);
    expect(parseStaffIdList("100234, 100235;100236\t100237").ids).toEqual([
      "100234",
      "100235",
      "100236",
      "100237",
    ]);
  });

  it("drops the apostrophe Excel leaves on a number stored as text", () => {
    expect(parseStaffIdList("'100234\n'100235").ids).toEqual(["100234", "100235"]);
  });

  it("folds repeats and keeps the first spelling", () => {
    const parsed = parseStaffIdList("100234\n100234\n100234");
    expect(parsed.ids).toEqual(["100234"]);
    expect(parsed.duplicates).toBe(2);
  });

  it("rejects anything that is not an employee number instead of guessing", () => {
    const parsed = parseStaffIdList("Ama Mensah\n100234\nGHS-100235\n12");
    expect(parsed.ids).toEqual(["100234"]);
    expect(parsed.rejected).toEqual(["Ama", "Mensah", "GHS-100235", "12"]);
  });

  it("accepts the separator form of an employee number", () => {
    expect(parseStaffIdList("100/234\n100-235").ids).toEqual(["100/234", "100-235"]);
  });

  it("stops at the limit rather than sending an accidental dump", () => {
    const many = Array.from({ length: ROSTER_PASTE_LIMIT + 5 }, (_, index) => String(100000 + index)).join("\n");
    const parsed = parseStaffIdList(many);
    expect(parsed.ids).toHaveLength(ROSTER_PASTE_LIMIT);
    expect(parsed.truncated).toBe(true);
  });

  it("says nothing when the paste was clean", () => {
    expect(describeParsedStaffIds(parseStaffIdList("100234\n100235"))).toBeNull();
    expect(describeParsedStaffIds(parseStaffIdList("100234\n100234") )).toContain("1 repeated");
  });
});

describe("previewStaffIdImport", () => {
  it("separates what would be added from what is already recorded", () => {
    const preview = previewStaffIdImport(parseStaffIdList("100234\n100235\n100236"), ["100234", "100999"]);
    expect(preview.fresh).toEqual(["100235", "100236"]);
    expect(preview.alreadyOnRoster).toEqual(["100234"]);
  });

  it("matches employee numbers regardless of case and reports what it dropped", () => {
    const preview = previewStaffIdImport(parseStaffIdList("100/234\nAma Mensah\n100/234"), ["100/234"]);
    expect(preview.fresh).toEqual([]);
    expect(preview.alreadyOnRoster).toEqual(["100/234"]);
    expect(preview.rejected).toEqual(["Ama", "Mensah"]);
    expect(preview.duplicates).toBe(1);
  });

  it("adds everybody when the roster is empty", () => {
    const preview = previewStaffIdImport(parseStaffIdList("100234,100235"), []);
    expect(preview.fresh).toEqual(["100234", "100235"]);
    expect(preview.alreadyOnRoster).toEqual([]);
  });
});
