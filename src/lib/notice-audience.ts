import { z } from "zod";
import type { Role } from "@/lib/rbac/capabilities";

const uuidList = z.array(z.string().uuid()).max(500).default([]);
const labelList = z
  .array(z.string().trim().min(1).max(100))
  .max(100)
  .default([]);

/**
 * Every relationship a notice can be addressed by, and only those that are
 * stored as relationships.
 *
 * `users.districtId`, `users.grade` and `users.directorate` were the first three.
 * Migration 0028 added two more: a person's facility and sub-district resolved
 * against the establishment list (`users.facilityId`, `users.subDistrictId`), and
 * the roster behind a training's head count (`training_participants`).
 *
 * Free text is never a targeting key. "Wa Regional Hospital" typed two ways is
 * two facilities to a string comparison and one facility to a foreign key, and a
 * notice that reaches half a hospital is worse than one that refuses to send.
 */
export const noticeAudienceGroupSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("geography"),
      /** Explicitly selects the live Upper West region; empty values never imply it. */
      allRegion: z.boolean().default(false),
      districtIds: uuidList,
      grades: labelList,
      directorates: labelList,
    })
    .strict(),
  z
    .object({
      type: z.literal("programme"),
      /** IDs of user-facing Programme Fields (stored in programme_areas). */
      programmeFieldIds: uuidList,
    })
    .strict(),
  z
    .object({
      type: z.literal("individuals"),
      userIds: uuidList,
    })
    .strict(),
  /**
   * A place: named facilities and/or whole sub-districts. Staff are matched by
   * their resolved posting, so the audience is the establishment list's answer,
   * not the spelling on the sheet.
   */
  z
    .object({
      type: z.literal("facility"),
      facilityIds: uuidList,
      subDistrictIds: uuidList,
    })
    .strict(),
  /**
   * An authorised unit: a directorate or service unit from the establishment
   * list, addressed as a unit rather than as a building. Resolved through the
   * same posting link, restricted to those two facility types.
   */
  z
    .object({
      type: z.literal("unit"),
      facilityIds: uuidList,
    })
    .strict(),
  /**
   * The people on a training's roster. A training with no roster recorded
   * resolves to nobody, and the composer says so before publication.
   */
  z
    .object({
      type: z.literal("training"),
      trainingSessionIds: uuidList,
    })
    .strict(),
]);

export const noticeAudienceSchema = z
  .object({ groups: z.array(noticeAudienceGroupSchema).max(10).default([]) })
  .strict();

export type NoticeAudienceGroup = z.infer<typeof noticeAudienceGroupSchema>;
export type NoticeAudience = z.infer<typeof noticeAudienceSchema>;
export type NoticeAudienceKind = NoticeAudienceGroup["type"];

export function normalizeNoticeAudience(input: NoticeAudience): NoticeAudience {
  return {
    groups: input.groups.map((group) => {
      if (group.type === "geography") {
        return {
          ...group,
          districtIds: [...new Set(group.districtIds)],
          grades: [...new Set(group.grades)],
          directorates: [...new Set(group.directorates)],
        };
      }
      if (group.type === "programme") {
        return { ...group, programmeFieldIds: [...new Set(group.programmeFieldIds)] };
      }
      if (group.type === "facility") {
        return {
          ...group,
          facilityIds: [...new Set(group.facilityIds)],
          subDistrictIds: [...new Set(group.subDistrictIds)],
        };
      }
      if (group.type === "unit") {
        return { ...group, facilityIds: [...new Set(group.facilityIds)] };
      }
      if (group.type === "training") {
        return { ...group, trainingSessionIds: [...new Set(group.trainingSessionIds)] };
      }
      return { ...group, userIds: [...new Set(group.userIds)] };
    }),
  };
}

export function audienceGroupHasCriteria(group: NoticeAudienceGroup): boolean {
  if (group.type === "geography") {
    return (
      group.allRegion ||
      group.districtIds.length > 0 ||
      group.grades.length > 0 ||
      group.directorates.length > 0
    );
  }
  if (group.type === "programme") return group.programmeFieldIds.length > 0;
  if (group.type === "facility") return group.facilityIds.length > 0 || group.subDistrictIds.length > 0;
  if (group.type === "unit") return group.facilityIds.length > 0;
  if (group.type === "training") return group.trainingSessionIds.length > 0;
  return group.userIds.length > 0;
}

/** Role boundaries derived from current capabilities and verified relationships. */
export function audienceGroupAllowedForRole(
  role: Role,
  group: NoticeAudienceGroup,
): boolean {
  if (role === "SYSTEM_ADMIN") return true;
  if (role === "DISTRICT_HR")
    return (
      group.type === "geography" ||
      group.type === "individuals" ||
      group.type === "facility" ||
      group.type === "unit" ||
      group.type === "training"
    );
  /* A facilitator may reach the people they trained, and the cohorts they teach. */
  if (role === "FACILITATOR") return group.type === "programme" || group.type === "training";
  return false;
}

export function validateAudienceForRole(
  role: Role,
  audience: NoticeAudience,
): string | null {
  if (audience.groups.length === 0)
    return "Add at least one audience group before previewing or publishing.";

  for (const group of audience.groups) {
    if (!audienceGroupAllowedForRole(role, group)) {
      if (role === "FACILITATOR")
        return "Facilitators may target their Programme Fields and the people on the roster of a training they ran.";
      if (role === "DISTRICT_HR")
        return "District administrators may target only places, units and trainings inside their own district.";
      return "Your role cannot use that audience type.";
    }

    if (group.type === "geography") {
      if (role === "DISTRICT_HR") {
        if (group.allRegion) return "Only a system administrator may address the full Upper West Region.";
        if (group.districtIds.length > 1)
          return "District administrators may target only their assigned district.";
        // No district ID is an explicit, server-scoped request for the HR officer's district.
      } else {
        if (group.allRegion && group.districtIds.length > 0)
          return "Choose the whole region or selected districts, not both.";
        if (!group.allRegion && group.districtIds.length === 0)
          return "Choose the Upper West Region or at least one district.";
      }
    }

    if (!audienceGroupHasCriteria(group) && role !== "DISTRICT_HR") {
      return "Choose at least one audience condition for every group.";
    }
  }

  return null;
}
