/**
 * Where a person is posted, as choices from the establishment list.
 *
 * A staff record carries a district, a sub-district and a facility as ids plus
 * their names for display. Choosing them from the list keeps the relationships
 * true and lets a notice or a filter address "everyone at Wa Regional Hospital".
 * This module is the pure half — narrowing lists, checking a selection is
 * coherent; the action re-checks it against the rows it reads.
 */
export interface PostingDistrict {
  id: string;
  name: string;
}

export interface PostingSubDistrict {
  id: string;
  districtId: string;
  name: string;
}

export interface PostingFacility {
  id: string;
  districtId: string;
  subDistrictId: string | null;
  name: string;
}

export interface PostingSelection {
  districtId: string | null;
  subDistrictId: string | null;
  facilityId: string | null;
}

/** Sub-districts of one district, or none until a district is chosen. */
export function subDistrictsFor(districtId: string | null, all: readonly PostingSubDistrict[]): PostingSubDistrict[] {
  if (!districtId) return [];
  return all.filter((row) => row.districtId === districtId);
}

/**
 * Facilities to offer for the current selection.
 *
 * With a sub-district chosen, only facilities inside it are offered — a health
 * centre cannot be in two sub-districts, and offering the whole district invites
 * a contradiction. Without one, every facility in the district is offered.
 */
export function facilitiesFor(
  districtId: string | null,
  subDistrictId: string | null,
  all: readonly PostingFacility[],
): PostingFacility[] {
  if (!districtId) return [];
  return all.filter(
    (row) => row.districtId === districtId && (!subDistrictId || row.subDistrictId === subDistrictId),
  );
}

/**
 * Is this posting coherent?
 *
 * Returns the sentence to show the person filling the form, or null when the
 * selection is fine. Blank is fine: a person may be recorded without a posting,
 * which is honest — many payroll rows carry no work address at all.
 */
export function validatePostingSelection(
  selection: PostingSelection,
  lists: { districts: readonly PostingDistrict[]; subDistricts: readonly PostingSubDistrict[]; facilities: readonly PostingFacility[] },
): string | null {
  const { districtId, subDistrictId, facilityId } = selection;
  if (!districtId) {
    if (subDistrictId || facilityId) return "Choose the district first — a sub-district or facility belongs to one.";
    return null;
  }

  if (!lists.districts.some((row) => row.id === districtId)) return "That district is not part of the Upper West service area.";

  const subDistrict = subDistrictId ? lists.subDistricts.find((row) => row.id === subDistrictId) : undefined;
  if (subDistrictId && !subDistrict) return "That sub-district is not in the establishment list.";
  if (subDistrict && subDistrict.districtId !== districtId) return "That sub-district belongs to a different district.";

  const facility = facilityId ? lists.facilities.find((row) => row.id === facilityId) : undefined;
  if (facilityId && !facility) return "That facility is not in the establishment list.";
  if (facility) {
    if (facility.districtId !== districtId) return "That facility is in a different district.";
    if (subDistrictId && facility.subDistrictId !== subDistrictId)
      return "That facility is not inside the sub-district you chose.";
  }

  return null;
}

/**
 * When an edit should rewrite the posting columns at all.
 *
 * Older accounts carry the payroll sheet's free text with no id behind it, and
 * saving a telephone number must not delete the only clue to where they work: a
 * posting chosen now (or a linked one emptied) is written; nothing chosen and
 * nothing linked leaves the columns alone.
 */
export function postingEditDecision(
  current: PostingSelection,
  next: PostingSelection,
): { write: boolean; clearsLinkedPosting: boolean } {
  const hadLinks = Boolean(current.districtId || current.subDistrictId || current.facilityId);
  const hasLinks = Boolean(next.districtId || next.subDistrictId || next.facilityId);
  if (hasLinks) return { write: true, clearsLinkedPosting: false };
  if (hadLinks) return { write: true, clearsLinkedPosting: true };
  return { write: false, clearsLinkedPosting: false };
}
