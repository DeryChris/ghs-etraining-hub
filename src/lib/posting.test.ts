import { describe, expect, it } from "vitest";
import { facilitiesFor, postingEditDecision, subDistrictsFor, validatePostingSelection } from "./posting";

const districts = [
  { id: "d-wa", name: "Wa Municipal" },
  { id: "d-lawra", name: "Lawra" },
];
const subDistricts = [
  { id: "s-wa", districtId: "d-wa", name: "Wa Central" },
  { id: "s-lawra", districtId: "d-lawra", name: "Lawra Town" },
];
const facilities = [
  { id: "f-hosp", districtId: "d-wa", subDistrictId: "s-wa", name: "Wa Regional Hospital" },
  { id: "f-chps", districtId: "d-wa", subDistrictId: null, name: "Wa East CHPS" },
  { id: "f-lawra", districtId: "d-lawra", subDistrictId: "s-lawra", name: "Lawra Health Centre" },
];

const lists = { districts, subDistricts, facilities };

describe("posting choices", () => {
  it("offers nothing until a district is chosen", () => {
    expect(subDistrictsFor(null, subDistricts)).toEqual([]);
    expect(facilitiesFor(null, null, facilities)).toEqual([]);
  });

  it("narrows sub-districts and facilities to the district", () => {
    expect(subDistrictsFor("d-wa", subDistricts).map((row) => row.name)).toEqual(["Wa Central"]);
    expect(facilitiesFor("d-wa", null, facilities).map((row) => row.name)).toEqual([
      "Wa Regional Hospital",
      "Wa East CHPS",
    ]);
  });

  it("narrows facilities to the sub-district once one is chosen", () => {
    expect(facilitiesFor("d-wa", "s-wa", facilities).map((row) => row.name)).toEqual(["Wa Regional Hospital"]);
  });
});

describe("validatePostingSelection", () => {
  it("accepts a posting that is recorded and coherent", () => {
    expect(
      validatePostingSelection({ districtId: "d-wa", subDistrictId: "s-wa", facilityId: "f-hosp" }, lists),
    ).toBeNull();
    // A facility without a sub-district is not a contradiction.
    expect(validatePostingSelection({ districtId: "d-wa", subDistrictId: null, facilityId: "f-chps" }, lists)).toBeNull();
  });

  it("accepts no posting at all — many payroll rows carry no work address", () => {
    expect(validatePostingSelection({ districtId: null, subDistrictId: null, facilityId: null }, lists)).toBeNull();
  });

  it("refuses a sub-district or facility with no district to hang it on", () => {
    expect(validatePostingSelection({ districtId: null, subDistrictId: "s-wa", facilityId: null }, lists)).toContain(
      "Choose the district first",
    );
    expect(validatePostingSelection({ districtId: null, subDistrictId: null, facilityId: "f-hosp" }, lists)).toContain(
      "Choose the district first",
    );
  });

  it("refuses parts that do not belong together", () => {
    expect(validatePostingSelection({ districtId: "d-wa", subDistrictId: "s-lawra", facilityId: null }, lists)).toContain(
      "different district",
    );
    expect(validatePostingSelection({ districtId: "d-wa", subDistrictId: null, facilityId: "f-lawra" }, lists)).toContain(
      "different district",
    );
    expect(
      validatePostingSelection({ districtId: "d-wa", subDistrictId: "s-wa", facilityId: "f-chps" }, lists),
    ).toContain("not inside the sub-district");
  });

  it("refuses records that are not in the establishment list at all", () => {
    expect(validatePostingSelection({ districtId: "d-nowhere", subDistrictId: null, facilityId: null }, lists)).toContain(
      "not part of the Upper West",
    );
    expect(validatePostingSelection({ districtId: "d-wa", subDistrictId: "s-ghost", facilityId: null }, lists)).toContain(
      "not in the establishment list",
    );
  });
});

describe("editing a posting", () => {
  const none = { districtId: null, subDistrictId: null, facilityId: null };

  it("writes a posting that has just been chosen", () => {
    expect(postingEditDecision(none, { districtId: "d-wa", subDistrictId: null, facilityId: null })).toEqual({
      write: true,
      clearsLinkedPosting: false,
    });
  });

  it("rewrites a posting that was already linked", () => {
    expect(
      postingEditDecision(
        { districtId: "d-wa", subDistrictId: "s-wa", facilityId: "f-hosp" },
        { districtId: "d-wa", subDistrictId: "s-wa", facilityId: "f-chps" },
      ),
    ).toEqual({ write: true, clearsLinkedPosting: false });
  });

  it("clears a linked posting that the form emptied", () => {
    expect(postingEditDecision({ districtId: "d-wa", subDistrictId: null, facilityId: "f-hosp" }, none)).toEqual({
      write: true,
      clearsLinkedPosting: true,
    });
  });

  it("leaves the payroll sheet's unlinked text alone when no posting is chosen", () => {
    expect(postingEditDecision(none, none)).toEqual({ write: false, clearsLinkedPosting: false });
  });
});
