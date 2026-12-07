import { describe, expect, it } from "vitest";
import {
  countHierarchy,
  facilityCountLabel,
  facilityCountsBySubDistrict,
  searchFacilities,
  subDistrictCountLabel,
  type GeographyDistrict,
  type GeographyFacility,
} from "./geography";

const facility = (over: Partial<GeographyFacility> & { id: string; name: string }): GeographyFacility => ({
  type: "HEALTH_CENTRE",
  ownership: "GHS",
  isActive: true,
  subDistrictId: null,
  ...over,
});

const wa: GeographyDistrict = {
  id: "d-wa",
  name: "Wa Municipal",
  kind: "MUNICIPAL",
  capital: "Wa",
  subDistricts: [
    { id: "s-wa-central", name: "Wa Central" },
    { id: "s-wa-east", name: "Wa East" },
  ],
  facilities: [
    facility({ id: "f-hosp", name: "Wa Regional Hospital", subDistrictId: "s-wa-central", type: "REGIONAL_HOSPITAL" }),
    facility({ id: "f-chps", name: "Busa CHPS", subDistrictId: "s-wa-east", type: "CHPS_COMPOUND" }),
    facility({ id: "f-store", name: "Regional Medical Store", subDistrictId: null, isActive: false }),
  ],
};

const lawra: GeographyDistrict = {
  id: "d-lawra",
  name: "Lawra",
  kind: "DISTRICT",
  capital: null,
  subDistricts: [{ id: "s-lawra-town", name: "Lawra Town" }],
  facilities: [facility({ id: "f-lawra", name: "Lawra Health Centre", subDistrictId: "s-lawra-town" })],
};

describe("geography overview", () => {
  it("counts the hierarchy from the lists the page draws", () => {
    expect(countHierarchy([wa, lawra])).toEqual({ districts: 2, subDistricts: 3, facilities: 4 });
  });

  it("counts nothing for no districts", () => {
    expect(countHierarchy([])).toEqual({ districts: 0, subDistricts: 0, facilities: 0 });
  });

  it("counts facilities per sub-district and leaves unplaced ones out of the sub-district rows", () => {
    expect(facilityCountsBySubDistrict(wa.subDistricts, wa.facilities)).toEqual({
      "s-wa-central": 1,
      "s-wa-east": 1,
    });
  });

  it("ignores a facility pointing at a sub-district outside the district", () => {
    const stray = facility({ id: "f-stray", name: "Stray", subDistrictId: "s-nowhere" });
    expect(facilityCountsBySubDistrict(wa.subDistricts, [...wa.facilities, stray])).toEqual({
      "s-wa-central": 1,
      "s-wa-east": 1,
    });
  });

  it("searches the district's facilities by name", () => {
    expect(searchFacilities(wa.facilities, "hospital").map((row) => row.id)).toEqual(["f-hosp"]);
  });

  it("searches by sub-district name, ignoring case and surrounding spaces", () => {
    const names = { "s-wa-central": "Wa Central", "s-wa-east": "Wa East" };
    expect(searchFacilities(wa.facilities, "  wa east ", names).map((row) => row.id)).toEqual(["f-chps"]);
  });

  it("returns everything for an empty query", () => {
    expect(searchFacilities(wa.facilities, "   ")).toHaveLength(3);
  });

  it("returns nothing when the district has nothing matching", () => {
    expect(searchFacilities(lawra.facilities, "hospital")).toEqual([]);
  });

  it("says the count the way a person would", () => {
    expect(facilityCountLabel(1)).toBe("1 facility");
    expect(facilityCountLabel(48)).toBe("48 facilities");
    expect(subDistrictCountLabel(1)).toBe("1 sub-district");
    expect(subDistrictCountLabel(10)).toBe("10 sub-districts");
  });
});
