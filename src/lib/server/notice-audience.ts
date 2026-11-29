import "server-only";
import { unstable_cache } from "next/cache";
import { and, asc, desc, eq, exists, ilike, inArray, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { db, type Db } from "@/db/index";
import {
  areaFacilitators,
  districts,
  facilities,
  fieldFacilitators,
  programmeAreas,
  programmeFields,
  regions,
  subDistricts,
  trainingParticipants,
  trainingSessions,
  users,
} from "@/db/schema";
import { LIVE_REGION } from "@/lib/ghs-constants";
import {
  normalizeNoticeAudience,
  validateAudienceForRole,
  type NoticeAudience,
  type NoticeAudienceGroup,
} from "@/lib/notice-audience";
import { can, type Role } from "@/lib/rbac/capabilities";
import type { Session } from "@/lib/server/session";
import { NO_DISTRICT_MESSAGE } from "@/lib/server/district-scope";

/** Readers can be the root connection or the transaction used for publication. */
type NoticeReader = Pick<Db, "select">;

export interface NoticeDistrictOption {
  id: string;
  name: string;
}

export interface NoticeProgrammeFieldOption {
  id: string;
  name: string;
  programmeAreaId: string;
  programmeAreaName: string;
  audienceRegion: string | null;
  audienceDirectorate: string | null;
  audienceGrade: string | null;
}

export interface NoticeFacilityOption {
  id: string;
  name: string;
  type: string;
  subDistrictId: string | null;
  subDistrictName: string | null;
  districtName: string;
}

export interface NoticeTrainingOption {
  id: string;
  title: string;
  organisedOn: string;
  /** How many people are on the roster. Zero means the training reaches nobody yet. */
  participantCount: number;
}

export interface NoticeComposerOptions {
  regionName: string;
  districts: NoticeDistrictOption[];
  grades: string[];
  directorates: string[];
  programmeFields: NoticeProgrammeFieldOption[];
  /** Facilities staff are posted to, and the sub-districts that contain them. */
  facilities: NoticeFacilityOption[];
  subDistricts: NoticeDistrictOption[];
  /** Directorates and service units, addressed as units rather than buildings. */
  units: NoticeFacilityOption[];
  /** Trainings whose roster can be addressed; the count is the roster size. */
  trainings: NoticeTrainingOption[];
  canPickIndividuals: boolean;
  limitations: string[];
}

export interface AudienceBreakdownItem {
  label: string;
  count: number;
}

export interface AudienceRecipientPreview {
  id: string;
  fullName: string;
  staffId: string;
  districtName: string | null;
  grade: string | null;
}

export interface NoticeRecipientSnapshot {
  userId: string;
  districtId: string | null;
  districtName: string | null;
  grade: string | null;
  directorate: string | null;
}

export interface NoticeAudienceResolution {
  ok: true;
  audience: NoticeAudience;
  recipientIds: string[];
  recipientSnapshots: NoticeRecipientSnapshot[];
  recipientCount: number;
  audienceSummary: string;
  districts: AudienceBreakdownItem[];
  categories: AudienceBreakdownItem[];
  recipients: AudienceRecipientPreview[] | null;
  recipientsTruncated: boolean;
  canViewRecipientNames: boolean;
}

export type NoticeAudienceResolutionResult =
  | NoticeAudienceResolution
  | { ok: false; message: string };

export interface NoticeAudiencePreview {
  recipientCount: number;
  audienceSummary: string;
  districts: AudienceBreakdownItem[];
  categories: AudienceBreakdownItem[];
  recipients: AudienceRecipientPreview[] | null;
  recipientsTruncated: boolean;
  canViewRecipientNames: boolean;
}

const MAX_RECIPIENT_DETAILS = 200;

/**
 * The establishment-list types that are addressed as a unit rather than a site:
 * a district health directorate, a regional service unit. Everything else is a
 * place people are posted to.
 */
const UNIT_FACILITY_TYPES = ["DIRECTORATE", "SERVICE_UNIT"] as const;

function isUnitType(type: string): boolean {
  return (UNIT_FACILITY_TYPES as readonly string[]).includes(type);
}

function liveRegionUsers(reader: NoticeReader): SQL {
  const linkedDistrict = reader
    .select({ one: sql`1` })
    .from(districts)
    .innerJoin(regions, eq(regions.id, districts.regionId))
    .where(and(eq(districts.id, users.districtId), eq(regions.code, LIVE_REGION.code)));

  // Only the FK-backed district-to-region relationship establishes notice scope.
  // Free-text region, district, sub-district, and facility values are not targeting evidence.
  return exists(linkedDistrict);
}

async function districtForSender(
  reader: NoticeReader,
  session: Session,
): Promise<{ id: string; name: string } | null> {
  if (session.role !== "DISTRICT_HR" || !session.districtId) return null;
  const [district] = await reader
    .select({ id: districts.id, name: districts.name })
    .from(districts)
    .innerJoin(regions, eq(regions.id, districts.regionId))
    .where(and(eq(districts.id, session.districtId), eq(regions.code, LIVE_REGION.code)))
    .limit(1);
  return district ?? null;
}

function currentScope(
  reader: NoticeReader,
  session: Session,
  districtId: string | null,
): SQL {
  if (session.role === "DISTRICT_HR" && !districtId) return sql`false`;
  return and(
    eq(users.isActive, true),
    liveRegionUsers(reader),
    session.role === "DISTRICT_HR" ? (districtId ? eq(users.districtId, districtId) : sql`false`) : undefined,
  ) ?? sql`false`;
}

async function validDirectoryValues(
  reader: NoticeReader,
  session: Session,
  districtId: string | null,
  field: "grade" | "directorate",
): Promise<Set<string>> {
  const column = field === "grade" ? users.grade : users.directorate;
  const rows = await reader
    .select({ value: column })
    .from(users)
    .where(and(currentScope(reader, session, districtId), isNotNull(column), sql`btrim(${column}) <> ''`))
    .groupBy(column)
    .orderBy(asc(column));
  return new Set(rows.map((row) => row.value?.trim()).filter((value): value is string => Boolean(value)));
}

async function resolveProgrammeFields(
  reader: NoticeReader,
  session: Session,
  ids: string[],
): Promise<{ rows: NoticeProgrammeFieldOption[]; message: string | null }> {
  if (ids.length === 0) return { rows: [], message: null };
  const rows = await reader
    .select({
      id: programmeAreas.id,
      name: programmeAreas.name,
      programmeAreaId: programmeFields.id,
      programmeAreaName: programmeFields.name,
      audienceRegion: programmeAreas.audienceRegion,
      audienceDirectorate: programmeAreas.audienceDirectorate,
      audienceGrade: programmeAreas.audienceGrade,
    })
    .from(programmeAreas)
    .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
    .where(
      and(
        inArray(programmeAreas.id, ids),
        eq(programmeAreas.isArchived, false),
        eq(programmeFields.isArchived, false),
      ),
    );

  if (rows.length !== ids.length)
    return { rows: [], message: "One or more Programme Fields are no longer available." };

  const normalizedRows = rows.map((row) => ({
    ...row,
    audienceRegion: row.audienceRegion?.trim() || null,
    audienceDirectorate: row.audienceDirectorate?.trim() || null,
    audienceGrade: row.audienceGrade?.trim() || null,
  }));
  const audienceRegions = [...new Set(normalizedRows.flatMap((row) => row.audienceRegion ? [row.audienceRegion] : []))];
  if (audienceRegions.length > 0) {
    const verifiedRegions = await reader
      .select({ name: regions.name, code: regions.code })
      .from(regions)
      .where(or(inArray(regions.name, audienceRegions), inArray(regions.code, audienceRegions)));
    const regionByLabel = new Map<string, (typeof verifiedRegions)[number]>();
    for (const region of verifiedRegions) {
      regionByLabel.set(region.name, region);
      regionByLabel.set(region.code, region);
    }
    if (audienceRegions.some((region) => !regionByLabel.has(region)))
      return { rows: [], message: "A selected Programme Field uses an unverified region scope. Ask an administrator to review it." };
    if (audienceRegions.some((region) => regionByLabel.get(region)?.code !== LIVE_REGION.code))
      return { rows: [], message: "A selected Programme Field is scoped outside the Upper West service area." };
  }

  if (session.role === "FACILITATOR") {
    const [childGrants, parentGrants] = await Promise.all([
      reader
        .select({ id: areaFacilitators.areaId })
        .from(areaFacilitators)
        .where(and(eq(areaFacilitators.userId, session.sub), inArray(areaFacilitators.areaId, ids))),
      reader
        .select({ id: fieldFacilitators.fieldId })
        .from(fieldFacilitators)
        .where(and(eq(fieldFacilitators.userId, session.sub), inArray(fieldFacilitators.fieldId, rows.map((row) => row.programmeAreaId)))),
    ]);
    const grantedChildren = new Set(childGrants.map((grant) => grant.id));
    const grantedParents = new Set(parentGrants.map((grant) => grant.id));
    if (rows.some((row) => !grantedChildren.has(row.id) && !grantedParents.has(row.programmeAreaId))) {
      return { rows: [], message: "One or more Programme Fields are outside your current assignments." };
    }
  }

  return { rows: normalizedRows, message: null };
}

function groupPredicates(
  reader: NoticeReader,
  session: Session,
  districtId: string | null,
  audience: NoticeAudience,
  programmeById: ReadonlyMap<string, NoticeProgrammeFieldOption>,
): SQL[] {
  const predicates: SQL[] = [];
  for (const group of audience.groups) {
    if (group.type === "geography") {
      const predicate = and(
        session.role === "DISTRICT_HR"
          ? (districtId ? eq(users.districtId, districtId) : sql`false`)
          : group.allRegion
            ? undefined
            : inArray(users.districtId, group.districtIds),
        group.grades.length ? inArray(sql<string>`btrim(${users.grade})`, group.grades) : undefined,
        group.directorates.length ? inArray(sql<string>`btrim(${users.directorate})`, group.directorates) : undefined,
      );
      predicates.push(predicate ?? sql`true`);
      continue;
    }

    if (group.type === "individuals") {
      predicates.push(inArray(users.id, group.userIds));
      continue;
    }

    if (group.type === "facility") {
      const facilityPredicate = group.facilityIds.length ? inArray(users.facilityId, group.facilityIds) : undefined;
      const subDistrictPredicate = group.subDistrictIds.length
        ? inArray(users.subDistrictId, group.subDistrictIds)
        : undefined;
      const predicate = or(facilityPredicate, subDistrictPredicate);
      if (predicate) predicates.push(predicate);
      continue;
    }

    if (group.type === "unit") {
      predicates.push(inArray(users.facilityId, group.facilityIds));
      continue;
    }

    if (group.type === "training") {
      /* The roster, not the head count: a training with no recorded attendance reaches nobody. */
      const roster = reader
        .select({ one: sql`1` })
        .from(trainingParticipants)
        .where(
          and(
            eq(trainingParticipants.userId, users.id),
            inArray(trainingParticipants.trainingId, group.trainingSessionIds),
          ),
        );
      predicates.push(exists(roster));
      continue;
    }

    const fieldPredicates = group.programmeFieldIds.flatMap((id) => {
      const field = programmeById.get(id);
      if (!field) return [];
      const regionPredicate = field.audienceRegion
        ? or(eq(regions.name, field.audienceRegion), eq(regions.code, field.audienceRegion)) ?? sql`false`
        : undefined;
      const predicate = and(
        regionPredicate,
        field.audienceDirectorate ? eq(sql<string>`btrim(${users.directorate})`, field.audienceDirectorate) : undefined,
        field.audienceGrade ? eq(sql<string>`btrim(${users.grade})`, field.audienceGrade) : undefined,
      );
      return [predicate ?? sql`true`];
    });
    if (fieldPredicates.length) predicates.push(or(...fieldPredicates) ?? sql`false`);
  }
  return predicates;
}

export interface AudienceLabels {
  facilities: ReadonlyMap<string, string>;
  subDistricts: ReadonlyMap<string, string>;
  trainings: ReadonlyMap<string, string>;
}

function describeGroup(
  group: NoticeAudienceGroup,
  session: Session,
  district: { id: string; name: string } | null,
  districtsById: ReadonlyMap<string, string>,
  programmeById: ReadonlyMap<string, NoticeProgrammeFieldOption>,
  labels: AudienceLabels,
): string {
  if (group.type === "geography") {
    const geography =
      session.role === "DISTRICT_HR"
        ? district?.name ?? "your district"
        : group.allRegion
          ? LIVE_REGION.name + " Region"
          : group.districtIds.map((id) => districtsById.get(id) ?? "selected district").join(", ");
    const categories = [
      group.grades.length ? `staff categories: ${group.grades.join(", ")}` : null,
      group.directorates.length ? `directorates: ${group.directorates.join(", ")}` : null,
    ].filter((value): value is string => value !== null);
    return categories.length ? `${geography} · ${categories.join(" · ")}` : `${geography} · all eligible staff`;
  }

  if (group.type === "individuals") return `${group.userIds.length} selected staff member${group.userIds.length === 1 ? "" : "s"}`;

  const named = (ids: string[], map: ReadonlyMap<string, string>, fallback: string) =>
    (ids.map((id) => map.get(id) ?? fallback).join(", ") || fallback);

  if (group.type === "facility") {
    const parts = [
      group.facilityIds.length ? `facilities: ${named(group.facilityIds, labels.facilities, "selected facility")}` : null,
      group.subDistrictIds.length
        ? `sub-districts: ${named(group.subDistrictIds, labels.subDistricts, "selected sub-district")}`
        : null,
    ].filter((value): value is string => value !== null);
    return parts.length ? parts.join(" · ") : "Facilities";
  }

  if (group.type === "unit") return `units: ${named(group.facilityIds, labels.facilities, "selected unit")}`;

  if (group.type === "training")
    return `training participants: ${named(group.trainingSessionIds, labels.trainings, "selected training")}`;

  const selected = group.programmeFieldIds.map((id) => programmeById.get(id)).filter((row): row is NoticeProgrammeFieldOption => Boolean(row));
  if (!selected.length) return "Programme Fields";
  return selected
    .map((field) => {
      const inherited = [
        field.audienceRegion ? `region ${field.audienceRegion}` : null,
        field.audienceDirectorate ? `directorate ${field.audienceDirectorate}` : null,
        field.audienceGrade ? `grade ${field.audienceGrade}` : null,
      ].filter((value): value is string => value !== null);
      return `${field.programmeAreaName} → ${field.name}${inherited.length ? ` (includes ${inherited.join(", ")})` : " (no extra cohort restrictions)"}`;
    })
    .join("; ");
}

function countBreakdown(rows: Array<{ districtName: string | null; grade: string | null }>) {
  const districtCounts = new Map<string, number>();
  const gradeCounts = new Map<string, number>();
  for (const row of rows) {
    const district = row.districtName?.trim() || "District not recorded";
    const grade = row.grade?.trim() || "Category not recorded";
    districtCounts.set(district, (districtCounts.get(district) ?? 0) + 1);
    gradeCounts.set(grade, (gradeCounts.get(grade) ?? 0) + 1);
  }
  const toItems = (counts: Map<string, number>) =>
    [...counts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  return { districts: toItems(districtCounts), categories: toItems(gradeCounts) };
}

/**
 * Server-side audience resolution. Every request re-checks role scope, current
 * grants, directory values, active status, the Upper West boundary and stable
 * user IDs. The returned IDs are server-only data used for atomic publication.
 */
export async function resolveNoticeAudience(
  session: Session,
  rawAudience: NoticeAudience,
  includeRecipientDetails = false,
  reader: NoticeReader = db,
): Promise<NoticeAudienceResolutionResult> {
  const [sender] = await reader
    .select({ role: users.role, districtId: users.districtId, isActive: users.isActive })
    .from(users)
    .where(eq(users.id, session.sub))
    .limit(1);
  if (!sender || !sender.isActive)
    return { ok: false, message: "Your account is no longer active. Sign in again before creating a notice." };
  if (sender.role !== session.role || sender.districtId !== (session.districtId ?? null))
    return { ok: false, message: "Your role or district scope changed. Refresh the page and review your audience again." };

  const audience = normalizeNoticeAudience(rawAudience);
  const roleError = validateAudienceForRole(session.role, audience);
  if (roleError) return { ok: false, message: roleError };

  let district: { id: string; name: string } | null = null;
  if (session.role === "DISTRICT_HR") {
    district = await districtForSender(reader, session);
    if (!district) return { ok: false, message: NO_DISTRICT_MESSAGE };
  }

  const selectedDistrictIds = [...new Set(
    audience.groups.flatMap((group) => (group.type === "geography" ? group.districtIds : [])),
  )];
  if (session.role === "DISTRICT_HR" && selectedDistrictIds.some((id) => id !== district?.id)) {
    return { ok: false, message: "You may target only your assigned district." };
  }
  if (selectedDistrictIds.length > 0) {
    const rows = await reader
      .select({ id: districts.id, name: districts.name })
      .from(districts)
      .innerJoin(regions, eq(regions.id, districts.regionId))
      .where(and(inArray(districts.id, selectedDistrictIds), eq(regions.code, LIVE_REGION.code)));
    if (rows.length !== selectedDistrictIds.length)
      return { ok: false, message: "One or more selected districts are outside the live Upper West service area." };
  }

  const selectedGrades = [...new Set(
    audience.groups.flatMap((group) => (group.type === "geography" ? group.grades : [])),
  )];
  if (selectedGrades.length) {
    const available = await validDirectoryValues(reader, session, district?.id ?? null, "grade");
    if (selectedGrades.some((grade) => !available.has(grade)))
      return { ok: false, message: "A selected staff category is no longer present in the eligible directory." };
  }

  const selectedDirectorates = [...new Set(
    audience.groups.flatMap((group) => (group.type === "geography" ? group.directorates : [])),
  )];
  if (selectedDirectorates.length) {
    const available = await validDirectoryValues(reader, session, district?.id ?? null, "directorate");
    if (selectedDirectorates.some((directorate) => !available.has(directorate)))
      return { ok: false, message: "A selected directorate is no longer present in the eligible directory." };
  }

  const selectedProgrammeFieldIds = [...new Set(
    audience.groups.flatMap((group) => (group.type === "programme" ? group.programmeFieldIds : [])),
  )];
  const programmeResult = await resolveProgrammeFields(reader, session, selectedProgrammeFieldIds);
  if (programmeResult.message) return { ok: false, message: programmeResult.message };
  const programmeById = new Map(programmeResult.rows.map((row) => [row.id, row]));

  const selectedIndividualIds = [...new Set(
    audience.groups.flatMap((group) => (group.type === "individuals" ? group.userIds : [])),
  )];
  if (selectedIndividualIds.length) {
    const selectedUsers = await reader
      .select({ id: users.id })
      .from(users)
      .where(and(currentScope(reader, session, district?.id ?? null), inArray(users.id, selectedIndividualIds)));
    if (selectedUsers.length !== selectedIndividualIds.length)
      return { ok: false, message: "One or more selected people are no longer eligible or are outside your sending scope." };
  }

  const labelFacilities = new Map<string, string>();
  const labelSubDistricts = new Map<string, string>();
  const labelTrainings = new Map<string, string>();

  /* Places and units: must exist, must be in the live region, and must be the right kind. */
  const placeIds = [...new Set(
    audience.groups.flatMap((group) =>
      group.type === "facility" ? group.facilityIds : group.type === "unit" ? group.facilityIds : [],
    ),
  )];
  if (placeIds.length) {
    const placeRows = await reader
      .select({ id: facilities.id, name: facilities.name, type: facilities.type, districtId: facilities.districtId })
      .from(facilities)
      .innerJoin(districts, eq(districts.id, facilities.districtId))
      .innerJoin(regions, eq(regions.id, districts.regionId))
      .where(and(inArray(facilities.id, placeIds), eq(regions.code, LIVE_REGION.code)));
    if (placeRows.length !== placeIds.length)
      return { ok: false, message: "One or more selected facilities or units are outside the live Upper West service area." };
    const unitIds = audience.groups.flatMap((group) => (group.type === "unit" ? group.facilityIds : []));
    if (unitIds.some((id) => !isUnitType(placeRows.find((row) => row.id === id)?.type ?? "")))
      return { ok: false, message: "An authorised unit must be a directorate or a service unit from the establishment list." };
    if (session.role === "DISTRICT_HR" && placeRows.some((row) => row.districtId !== district?.id))
      return { ok: false, message: "You may target only facilities and units inside your assigned district." };
    for (const row of placeRows) labelFacilities.set(row.id, row.name);
  }

  const subDistrictIds = [...new Set(
    audience.groups.flatMap((group) => (group.type === "facility" ? group.subDistrictIds : [])),
  )];
  if (subDistrictIds.length) {
    const rows = await reader
      .select({ id: subDistricts.id, name: subDistricts.name, districtId: subDistricts.districtId })
      .from(subDistricts)
      .innerJoin(districts, eq(districts.id, subDistricts.districtId))
      .innerJoin(regions, eq(regions.id, districts.regionId))
      .where(and(inArray(subDistricts.id, subDistrictIds), eq(regions.code, LIVE_REGION.code)));
    if (rows.length !== subDistrictIds.length)
      return { ok: false, message: "One or more selected sub-districts are outside the live Upper West service area." };
    if (session.role === "DISTRICT_HR" && rows.some((row) => row.districtId !== district?.id))
      return { ok: false, message: "You may target only sub-districts inside your assigned district." };
    for (const row of rows) labelSubDistricts.set(row.id, row.name);
  }

  const trainingIds = [...new Set(
    audience.groups.flatMap((group) => (group.type === "training" ? group.trainingSessionIds : [])),
  )];
  if (trainingIds.length) {
    const rows = await reader
      .select({
        id: trainingSessions.id,
        title: trainingSessions.title,
        districtId: trainingSessions.districtId,
        createdById: trainingSessions.createdById,
        facilitatorId: trainingSessions.facilitatorId,
      })
      .from(trainingSessions)
      .where(inArray(trainingSessions.id, trainingIds));
    if (rows.length !== trainingIds.length)
      return { ok: false, message: "One or more selected trainings no longer exist." };
    if (session.role === "DISTRICT_HR" && rows.some((row) => row.districtId !== district?.id))
      return { ok: false, message: "You may target only trainings held in your assigned district." };
    if (session.role === "FACILITATOR" && rows.some((row) => row.createdById !== session.sub && row.facilitatorId !== session.sub))
      return { ok: false, message: "Facilitators may target only trainings they facilitated." };
    for (const row of rows) labelTrainings.set(row.id, row.title);
  }

  const predicates = groupPredicates(reader, session, district?.id ?? null, audience, programmeById);
  if (!predicates.length) return { ok: false, message: "Choose at least one valid audience group." };

  const rows = await reader
    .select({
      id: users.id,
      fullName: users.fullName,
      staffId: users.ghsStaffId,
      districtId: users.districtId,
      districtName: districts.name,
      grade: users.grade,
      directorate: users.directorate,
    })
    .from(users)
    .innerJoin(districts, eq(districts.id, users.districtId))
    .innerJoin(regions, eq(regions.id, districts.regionId))
    .where(and(currentScope(reader, session, district?.id ?? null), or(...predicates)))
    .orderBy(asc(users.fullName));

  const rowsById = new Map(rows.map((row) => [row.id, row]));
  const recipientIds = [...rowsById.keys()];
  const recipientSnapshots: NoticeRecipientSnapshot[] = [...rowsById.values()].map((row) => ({
    userId: row.id,
    districtId: row.districtId,
    districtName: row.districtName,
    grade: row.grade,
    directorate: row.directorate,
  }));
  const districtOptions = selectedDistrictIds.length
    ? await reader
        .select({ id: districts.id, name: districts.name })
        .from(districts)
        .where(inArray(districts.id, selectedDistrictIds))
    : [];
  const districtsById = new Map(districtOptions.map((row) => [row.id, row.name]));
  const audienceSummary = audience.groups
    .map(
      (group, index) =>
        `Group ${index + 1}: ${describeGroup(group, session, district, districtsById, programmeById, {
          facilities: labelFacilities,
          subDistricts: labelSubDistricts,
          trainings: labelTrainings,
        })}`,
    )
    .join(" OR ");
  const breakdown = countBreakdown(rows);
  const canViewRecipientNames = can(session.role, "user.read_pii");
  const recipients = includeRecipientDetails && canViewRecipientNames
    ? rows.slice(0, MAX_RECIPIENT_DETAILS).map((row) => ({
        id: row.id,
        fullName: row.fullName,
        staffId: row.staffId,
        districtName: row.districtName,
        grade: row.grade,
      }))
    : null;

  return {
    ok: true,
    audience,
    recipientIds,
    recipientSnapshots,
    recipientCount: recipientIds.length,
    audienceSummary,
    districts: breakdown.districts,
    categories: breakdown.categories,
    recipients,
    recipientsTruncated: includeRecipientDetails && canViewRecipientNames && rows.length > MAX_RECIPIENT_DETAILS,
    canViewRecipientNames,
  };
}

/** Directory-derived choices for the composer; never expose another region. */
/**
 * The reference half of the composer: districts, grades and directorates.
 *
 * These are reference data — they change when somebody is posted or a district
 * is added, not between two renders — so they are cached rather than fetched on
 * every visit. The notices screen is a dozen round trips away from its deadline
 * on a cold Neon connection, and three of them were here. Geography and taxonomy
 * actions already revalidate these tags.
 */
const loadComposerReference = unstable_cache(
  async (role: Role, districtId: string | null) => {
    const districtRows =
      role === "SYSTEM_ADMIN"
        ? await db
            .select({ id: districts.id, name: districts.name })
            .from(districts)
            .innerJoin(regions, eq(regions.id, districts.regionId))
            .where(eq(regions.code, LIVE_REGION.code))
            .orderBy(asc(districts.name))
        : [];

    const scoped = role === "DISTRICT_HR" ? districtId : null;
    const geographyScope = role === "SYSTEM_ADMIN" || role === "DISTRICT_HR";
    const scopeSession = { role, districtId } as Session;
    const [grades, directorates] = await Promise.all([
      geographyScope ? validDirectoryValues(db, scopeSession, scoped, "grade") : Promise.resolve(new Set<string>()),
      geographyScope ? validDirectoryValues(db, scopeSession, scoped, "directorate") : Promise.resolve(new Set<string>()),
    ]);
    /*
     * Places: the establishments staff are actually posted to. Cached with the
     * rest of the reference data — a new CHPS compound is rare, and the composer
     * cannot afford a scan of 435 facilities on every visit.
     */
    const placeRows = await db
      .select({
        id: facilities.id,
        name: facilities.name,
        type: facilities.type,
        subDistrictId: facilities.subDistrictId,
        subDistrictName: subDistricts.name,
        districtName: districts.name,
      })
      .from(facilities)
      .innerJoin(districts, eq(districts.id, facilities.districtId))
      .innerJoin(regions, eq(regions.id, districts.regionId))
      .leftJoin(subDistricts, eq(subDistricts.id, facilities.subDistrictId))
      .where(
        and(
          eq(facilities.isActive, true),
          eq(regions.code, LIVE_REGION.code),
          role === "DISTRICT_HR" ? (districtId ? eq(facilities.districtId, districtId) : sql`false`) : undefined,
        ),
      )
      .orderBy(asc(districts.name), asc(subDistricts.name), asc(facilities.name));

    const subDistrictRows =
      role === "DISTRICT_HR" && !districtId
        ? []
        : await db
            .select({ id: subDistricts.id, name: subDistricts.name })
            .from(subDistricts)
            .innerJoin(districts, eq(districts.id, subDistricts.districtId))
            .innerJoin(regions, eq(regions.id, districts.regionId))
            .where(
              and(
                eq(regions.code, LIVE_REGION.code),
                role === "DISTRICT_HR" && districtId ? eq(subDistricts.districtId, districtId) : undefined,
              ),
            )
            .orderBy(asc(subDistricts.name));

    return {
      districtRows,
      grades: [...grades],
      directorates: [...directorates],
      placeRows,
      subDistrictRows,
    };
  },
  ["notice-composer-reference"],
  { revalidate: 120, tags: ["taxonomy", "geography"] },
);

export async function getNoticeComposerOptions(session: Session): Promise<NoticeComposerOptions> {
  const scopedDistrict =
    session.role === "DISTRICT_HR" ? await districtForSender(db, session) : null;

  const [reference, programmeRows] = await Promise.all([
    session.role === "DISTRICT_HR" && !scopedDistrict
      ? Promise.resolve({
          districtRows: [] as { id: string; name: string }[],
          grades: [] as string[],
          directorates: [] as string[],
          placeRows: [] as NoticeFacilityOption[],
          subDistrictRows: [] as { id: string; name: string }[],
        })
      : loadComposerReference(session.role, scopedDistrict?.id ?? null),
    (async (): Promise<NoticeProgrammeFieldOption[]> => {
          if (session.role !== "FACILITATOR" && session.role !== "SYSTEM_ADMIN") {
            return [] as NoticeProgrammeFieldOption[];
          }
          const activeFieldFilter = and(eq(programmeAreas.isArchived, false), eq(programmeFields.isArchived, false));
          let grantFilter: SQL | undefined;
          if (session.role === "FACILITATOR") {
            const childAssignments = db
              .select({ one: sql`1` })
              .from(areaFacilitators)
              .where(and(eq(areaFacilitators.areaId, programmeAreas.id), eq(areaFacilitators.userId, session.sub)));
            const parentAssignments = db
              .select({ one: sql`1` })
              .from(fieldFacilitators)
              .where(and(eq(fieldFacilitators.fieldId, programmeAreas.fieldId), eq(fieldFacilitators.userId, session.sub)));
            grantFilter = or(exists(childAssignments), exists(parentAssignments));
          }
          return db
            .select({
              id: programmeAreas.id,
              name: programmeAreas.name,
              programmeAreaId: programmeFields.id,
              programmeAreaName: programmeFields.name,
              audienceRegion: programmeAreas.audienceRegion,
              audienceDirectorate: programmeAreas.audienceDirectorate,
              audienceGrade: programmeAreas.audienceGrade,
            })
            .from(programmeAreas)
            .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
            .where(and(activeFieldFilter, grantFilter))
            .orderBy(asc(programmeFields.name), asc(programmeAreas.name));
        })(),
  ] as const);

  /*
   * Trainings with a roster. Not cached: attendance is recorded during a session
   * and the composer must not offer a roster that was entered a minute ago.
   */
  const trainingRows = await db
    .select({
      id: trainingSessions.id,
      title: trainingSessions.title,
      organisedOn: trainingSessions.organisedOn,
      participantCount: sql<number>`count(${trainingParticipants.id})::int`,
    })
    .from(trainingSessions)
    .leftJoin(trainingParticipants, eq(trainingParticipants.trainingId, trainingSessions.id))
    .where(
      and(
        eq(trainingSessions.isArchived, false),
        session.role === "FACILITATOR"
          ? or(eq(trainingSessions.createdById, session.sub), eq(trainingSessions.facilitatorId, session.sub))
          : undefined,
        session.role === "DISTRICT_HR" && scopedDistrict
          ? eq(trainingSessions.districtId, scopedDistrict.id)
          : undefined,
      ),
    )
    .groupBy(trainingSessions.id, trainingSessions.title, trainingSessions.organisedOn)
    .orderBy(desc(trainingSessions.organisedOn))
    .limit(200);

  const districtRows = session.role === "DISTRICT_HR" && scopedDistrict ? [scopedDistrict] : reference.districtRows;
  const placeRows = reference.placeRows;

  const limitations = [
    "Facility and sub-district targeting is not available because staff directory locations are free-text rather than verified geography links.",
    "Training participant targeting is not available because training attendance is stored as a count, not participant records.",
    session.role === "FACILITATOR"
      ? "Recipient names are hidden for facilitator accounts; programme-group counts remain available."
      : "Only active staff in the Upper West service area are eligible recipients.",
  ];

  return {
    regionName: LIVE_REGION.name,
    districts: districtRows,
    grades: reference.grades,
    directorates: reference.directorates,
    facilities: placeRows.filter((row) => !isUnitType(row.type)),
    units: placeRows.filter((row) => isUnitType(row.type)),
    subDistricts: reference.subDistrictRows,
    trainings: trainingRows.map((row) => ({
      id: row.id,
      title: row.title,
      organisedOn: String(row.organisedOn),
      participantCount: row.participantCount,
    })),
    programmeFields: programmeRows.filter((field) =>
      !field.audienceRegion ||
      field.audienceRegion.trim() === LIVE_REGION.name ||
      field.audienceRegion.trim() === LIVE_REGION.code,
    ),
    canPickIndividuals: can(session.role, "user.read_pii"),
    limitations,
  };
}

/** Search permitted individual targets without returning contact details. */
export async function searchNoticeRecipients(
  session: Session,
  search: string,
): Promise<Array<{ id: string; fullName: string; staffId: string; districtName: string | null; grade: string | null }>> {
  if (!can(session.role, "user.read_pii")) return [];
  const term = search.trim();
  if (term.length < 2) return [];
  const district = session.role === "DISTRICT_HR" ? await districtForSender(db, session) : null;
  if (session.role === "DISTRICT_HR" && !district) return [];
  const pattern = `%${term.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
  return db
    .select({
      id: users.id,
      fullName: users.fullName,
      staffId: users.ghsStaffId,
      districtName: districts.name,
      grade: users.grade,
    })
    .from(users)
    .leftJoin(districts, eq(districts.id, users.districtId))
    .where(
      and(
        currentScope(db, session, district?.id ?? null),
        or(ilike(users.fullName, pattern), ilike(users.ghsStaffId, pattern), ilike(districts.name, pattern)),
      ),
    )
    .orderBy(asc(users.fullName))
    .limit(20);
}

/** Load selected identities when a previously saved individual audience is resumed. */
export async function getSelectedNoticeRecipients(
  session: Session,
  ids: string[],
): Promise<{ ok: true; items: AudienceRecipientPreview[] } | { ok: false; message: string }> {
  if (!can(session.role, "user.read_pii"))
    return { ok: false, message: "Your role cannot inspect individual recipient details." };
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length === 0) return { ok: true, items: [] };
  if (uniqueIds.length > 500) return { ok: false, message: "Too many individual recipients were selected." };
  const district = session.role === "DISTRICT_HR" ? await districtForSender(db, session) : null;
  if (session.role === "DISTRICT_HR" && !district) return { ok: false, message: NO_DISTRICT_MESSAGE };
  const rows = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      staffId: users.ghsStaffId,
      districtName: districts.name,
      grade: users.grade,
    })
    .from(users)
    .leftJoin(districts, eq(districts.id, users.districtId))
    .where(and(currentScope(db, session, district?.id ?? null), inArray(users.id, uniqueIds)))
    .orderBy(asc(users.fullName));
  if (rows.length !== uniqueIds.length)
    return { ok: false, message: "One or more saved recipients are no longer eligible. Remove or replace them before publishing." };
  return { ok: true, items: rows };
}
