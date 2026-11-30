import type { DistrictKind, FacilityOwnership, FacilityType } from "@/lib/labels";

/*
 * The geography tree as the pages read it: region → district → sub-district →
 * facility.
 *
 * These shapes and the three questions below used to live inside the admin
 * page, which meant the numbers a district card showed and the numbers the
 * region card showed were computed in two different places and could disagree.
 * They are plain data and plain functions, so they are testable without a
 * database and safe to hand to a client component.
 */

export interface GeographyFacility {
  id: string;
  name: string;
  type: FacilityType;
  ownership: FacilityOwnership;
  isActive: boolean;
  subDistrictId: string | null;
}

export interface GeographySubDistrict {
  id: string;
  name: string;
}

export interface GeographyDistrict {
  id: string;
  name: string;
  kind: DistrictKind;
  capital: string | null;
  subDistricts: GeographySubDistrict[];
  facilities: GeographyFacility[];
}

export interface GeographyRegion {
  id: string;
  code: string;
  name: string;
  districts: GeographyDistrict[];
}

export interface HierarchyCounts {
  districts: number;
  subDistricts: number;
  facilities: number;
}

type DistrictChildren = Pick<GeographyDistrict, "subDistricts" | "facilities">;

/**
 * One pass over the districts, so the region card, the compact statistics and
 * the directory all quote the same totals. A count is never typed by hand or
 * remembered from a screenshot: it is the length of the list the page draws.
 */
export function countHierarchy(districts: readonly DistrictChildren[]): HierarchyCounts {
  return districts.reduce<HierarchyCounts>(
    (totals, district) => ({
      districts: totals.districts + 1,
      subDistricts: totals.subDistricts + district.subDistricts.length,
      facilities: totals.facilities + district.facilities.length,
    }),
    { districts: 0, subDistricts: 0, facilities: 0 },
  );
}

/**
 * How many facilities sit in each sub-district, keyed by id.
 *
 * A facility without a sub-district is counted in the district total but not
 * here — the drawer shows it in the facility list with no sub-district, rather
 * than silently filing it under the first one.
 */
export function facilityCountsBySubDistrict(
  subDistricts: readonly GeographySubDistrict[],
  facilities: readonly Pick<GeographyFacility, "subDistrictId">[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const sub of subDistricts) counts[sub.id] = 0;
  for (const facility of facilities) {
    if (facility.subDistrictId && facility.subDistrictId in counts) {
      counts[facility.subDistrictId] += 1;
    }
  }
  return counts;
}

/**
 * The search inside a district drawer. It is deliberately narrow: the district
 * is already chosen, so it matches the facility's own name and the name of the
 * sub-district it sits in — the two things somebody types when they half
 * remember where a place is. An empty query returns everything, unchanged.
 */
export function searchFacilities(
  facilities: readonly GeographyFacility[],
  query: string,
  subDistrictNames: Readonly<Record<string, string>> = {},
): GeographyFacility[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...facilities];
  return facilities.filter((facility) => {
    const subDistrict = facility.subDistrictId ? (subDistrictNames[facility.subDistrictId] ?? "") : "";
    return facility.name.toLowerCase().includes(needle) || subDistrict.toLowerCase().includes(needle);
  });
}

/** "1 facility" / "48 facilities" — used on the cards and in the drawer. */
export function facilityCountLabel(count: number): string {
  return `${count} ${count === 1 ? "facility" : "facilities"}`;
}

/** "1 sub-district" / "10 sub-districts". */
export function subDistrictCountLabel(count: number): string {
  return `${count} ${count === 1 ? "sub-district" : "sub-districts"}`;
}
