import { describe, expect, it } from "vitest";
import {
  normalizeNoticeAudience,
  noticeAudienceSchema,
  validateAudienceForRole,
  type NoticeAudience,
} from "./notice-audience";

const DISTRICT_A = "11111111-1111-4111-8111-111111111111";
const DISTRICT_B = "22222222-2222-4222-8222-222222222222";
const FIELD_A = "33333333-3333-4333-8333-333333333333";
const USER_A = "44444444-4444-4444-8444-444444444444";

function parse(input: unknown): NoticeAudience {
  const result = noticeAudienceSchema.safeParse(input);
  if (!result.success) throw new Error(result.error.message);
  return result.data;
}

describe("notice audience contract", () => {
  it("requires a discriminated, strict group shape and rejects unsupported targeting keys", () => {
    expect(noticeAudienceSchema.safeParse({ groups: [{ type: "training", trainingIds: [FIELD_A] }] }).success).toBe(false);
    expect(noticeAudienceSchema.safeParse({ groups: [{ type: "geography", facilityIds: [FIELD_A] }] }).success).toBe(false);
    expect(noticeAudienceSchema.safeParse({ groups: [], global: true }).success).toBe(false);
  });

  it("normalizes repeated values so stable IDs are only selected once", () => {
    const audience = parse({
      groups: [
        { type: "individuals", userIds: [USER_A, USER_A] },
        { type: "programme", programmeFieldIds: [FIELD_A, FIELD_A] },
        { type: "geography", allRegion: false, districtIds: [DISTRICT_A, DISTRICT_A], grades: ["Nurse", "Nurse"], directorates: [] },
      ],
    });
    expect(normalizeNoticeAudience(audience).groups).toEqual([
      { type: "individuals", userIds: [USER_A] },
      { type: "programme", programmeFieldIds: [FIELD_A] },
      { type: "geography", allRegion: false, districtIds: [DISTRICT_A], grades: ["Nurse"], directorates: [] },
    ]);
  });

  it("requires an explicit region or district for system administrators", () => {
    const emptyGeography = parse({ groups: [{ type: "geography", allRegion: false, districtIds: [], grades: ["Nurse"], directorates: [] }] });
    const fullRegion = parse({ groups: [{ type: "geography", allRegion: true, districtIds: [], grades: ["Nurse"], directorates: [] }] });
    expect(validateAudienceForRole("SYSTEM_ADMIN", emptyGeography)).toContain("Choose the Upper West Region");
    expect(validateAudienceForRole("SYSTEM_ADMIN", fullRegion)).toBeNull();
  });

  it("rejects a request that combines full-region and selected-district scope", () => {
    const audience = parse({ groups: [{ type: "geography", allRegion: true, districtIds: [DISTRICT_A], grades: [], directorates: [] }] });
    expect(validateAudienceForRole("SYSTEM_ADMIN", audience)).toContain("not both");
  });

  it("keeps District HR within the implicit assigned district and rejects wider geography", () => {
    const ownDistrict = parse({ groups: [{ type: "geography", allRegion: false, districtIds: [], grades: [], directorates: [] }] });
    const multipleDistricts = parse({ groups: [{ type: "geography", allRegion: false, districtIds: [DISTRICT_A, DISTRICT_B], grades: [], directorates: [] }] });
    const allRegion = parse({ groups: [{ type: "geography", allRegion: true, districtIds: [], grades: [], directorates: [] }] });
    expect(validateAudienceForRole("DISTRICT_HR", ownDistrict)).toBeNull();
    expect(validateAudienceForRole("DISTRICT_HR", multipleDistricts)).toContain("only their assigned district");
    expect(validateAudienceForRole("DISTRICT_HR", allRegion)).toContain("Only a system administrator");
  });

  it("limits Facilitators to their Programme Fields and the rosters of trainings they ran", () => {
    const programme = parse({ groups: [{ type: "programme", programmeFieldIds: [FIELD_A] }] });
    const individual = parse({ groups: [{ type: "individuals", userIds: [USER_A] }] });
    const roster = parse({ groups: [{ type: "training", trainingSessionIds: [USER_A] }] });
    expect(validateAudienceForRole("FACILITATOR", programme)).toBeNull();
    expect(validateAudienceForRole("FACILITATOR", roster)).toBeNull();
    expect(validateAudienceForRole("FACILITATOR", individual)).toContain("Programme Fields");
    // A facilitator still cannot address a facility, a unit or the region.
    const place = parse({ groups: [{ type: "facility", facilityIds: [USER_A], subDistrictIds: [] }] });
    expect(validateAudienceForRole("FACILITATOR", place)).toContain("Programme Fields");
  });

  it("requires at least one valid group before any audience can be previewed", () => {
    expect(validateAudienceForRole("SYSTEM_ADMIN", { groups: [] })).toContain("Add at least one audience group");
  });
});
