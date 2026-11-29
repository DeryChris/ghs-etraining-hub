import { z } from "zod";
import type { Role } from "@/lib/rbac/capabilities";

const uuidList = z.array(z.string().uuid()).max(500).default([]);
const labelList = z
  .array(z.string().trim().min(1).max(100))
  .max(100)
  .default([]);

/**
 * Only relationships backed by the live directory are represented here.
 * `users.districtId`, `users.grade` and `users.directorate` are queryable fields.
 * Staff facility and sub-district columns are free text, not foreign keys, so
 * they deliberately are not targeting keys in this contract.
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
  return group.userIds.length > 0;
}

/** Role boundaries derived from current capabilities and verified relationships. */
export function audienceGroupAllowedForRole(
  role: Role,
  group: NoticeAudienceGroup,
): boolean {
  if (role === "SYSTEM_ADMIN") return true;
  if (role === "DISTRICT_HR") return group.type === "geography" || group.type === "individuals";
  if (role === "FACILITATOR") return group.type === "programme";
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
        return "Facilitators may target only Programme Fields assigned to them.";
      if (role === "DISTRICT_HR")
        return "District administrators may target only their own district or people within it.";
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
