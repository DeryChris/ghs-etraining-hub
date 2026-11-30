import "server-only";
import { unstable_cache } from "next/cache";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db/index";
import {
  areaFacilitators,
  districts,
  facilities,
  programmeAreas,
  programmeFields,
  regions,
  subDistricts,
  trainingResources,
  trainingSessions,
  users,
} from "@/db/schema";
import type { GeographyRegion } from "@/lib/geography";
import { isLiveRegion } from "@/lib/ghs-constants";

/*
 * Reference data for the administration surfaces and pickers. The stored
 * programme taxonomy is `programme_fields` → `programme_areas`, which maps to
 * the user-facing hierarchy Programme Areas → Programme Fields. Geography is
 * region → district → sub-district → facility.
 *
 * The programme taxonomy and the reference geography are small enough to read
 * together; pickers need the full chain to filter a select without another
 * round trip, so a page costs one query per table instead of one per box.
 */

/* ── Programme taxonomy ─────────────────────────────────────────────────── */

export interface AreaFacilitator {
  id: string;
  fullName: string;
  staffId: string;
}

export interface ProgrammeAreaRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  audience: {
    region: string | null;
    directorate: string | null;
    grade: string | null;
  };
  sortOrder: number;
  isArchived: boolean;
  trainingCount: number;
  /** Files attached to the trainings filed under this Programme Field. */
  fileCount: number;
  facilitators: AreaFacilitator[];
}

export interface ProgrammeFieldRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  sortOrder: number;
  isArchived: boolean;
  areas: ProgrammeAreaRow[];
  areaCount: number;
  /** Trainings filed on the area itself, with no Programme Field chosen. */
  directTrainingCount: number;
  /** Distinct trainings: those filed under its fields, plus the direct ones. */
  trainingCount: number;
}

const loadProgrammeTaxonomy = async (): Promise<ProgrammeFieldRow[]> => {
  const [fields, areas, usage, directUsage, assignments, fileCounts] = await Promise.all(
    [
      db
        .select()
        .from(programmeFields)
        .orderBy(asc(programmeFields.sortOrder), asc(programmeFields.name)),
      db
        .select()
        .from(programmeAreas)
        .orderBy(asc(programmeAreas.sortOrder), asc(programmeAreas.name)),
      db
        .select({
          areaId: trainingSessions.programmeAreaId,
          n: sql<number>`count(*)::int`,
        })
        .from(trainingSessions)
        .where(sql`${trainingSessions.programmeAreaId} is not null`)
        .groupBy(trainingSessions.programmeAreaId),
      /*
       * Trainings classified to the area with no field chosen. A record has one
       * area, so these are counted separately from the per-field totals and added
       * once — the area's figure is "everything under it", not "fields plus
       * everything under it".
       */
      db
        .select({
          fieldId: trainingSessions.programmeFieldId,
          n: sql<number>`count(*)::int`,
        })
        .from(trainingSessions)
        .where(
          and(
            sql`${trainingSessions.programmeFieldId} is not null`,
            sql`${trainingSessions.programmeAreaId} is null`,
          ),
        )
        .groupBy(trainingSessions.programmeFieldId),
      db
        .select({
          id: areaFacilitators.id,
          areaId: areaFacilitators.areaId,
          fullName: users.fullName,
          staffId: users.ghsStaffId,
        })
        .from(areaFacilitators)
        .innerJoin(users, eq(users.id, areaFacilitators.userId))
        .orderBy(asc(users.fullName)),
      db
        .select({
          areaId: trainingSessions.programmeAreaId,
          n: sql<number>`count(*)::int`,
        })
        .from(trainingResources)
        .innerJoin(trainingSessions, eq(trainingSessions.id, trainingResources.trainingId))
        .where(sql`${trainingSessions.programmeAreaId} is not null`)
        .groupBy(trainingSessions.programmeAreaId),
    ],
  );

  const perArea = new Map(usage.map((row) => [row.areaId, row.n]));
  const perAreaDirect = new Map(directUsage.map((row) => [row.fieldId ?? "", row.n]));
  const perAreaFiles = new Map(
    fileCounts.map((row) => [row.areaId, row.n]),
  );
  const facilitatorsByArea = new Map<string, AreaFacilitator[]>();
  for (const assignment of assignments) {
    const list = facilitatorsByArea.get(assignment.areaId) ?? [];
    list.push({
      id: assignment.id,
      fullName: assignment.fullName,
      staffId: assignment.staffId,
    });
    facilitatorsByArea.set(assignment.areaId, list);
  }

  return fields.map((field) => {
    const fieldAreas = areas
      .filter((area) => area.fieldId === field.id)
      .map((area) => ({
        id: area.id,
        code: area.code,
        name: area.name,
        description: area.description,
        audience: {
          region: area.audienceRegion,
          directorate: area.audienceDirectorate,
          grade: area.audienceGrade,
        },
        sortOrder: area.sortOrder,
        isArchived: area.isArchived,
        trainingCount: perArea.get(area.id) ?? 0,
        fileCount: perAreaFiles.get(area.id) ?? 0,
        facilitators: facilitatorsByArea.get(area.id) ?? [],
      }));
    const directTrainingCount = perAreaDirect.get(field.id) ?? 0;
    return {
      id: field.id,
      code: field.code,
      name: field.name,
      description: field.description,
      sortOrder: field.sortOrder,
      isArchived: field.isArchived,
      areas: fieldAreas,
      areaCount: fieldAreas.length,
      directTrainingCount,
      trainingCount:
        fieldAreas.reduce((total, area) => total + area.trainingCount, 0) +
        directTrainingCount,
    };
  });
};

export const listProgrammeTaxonomy = unstable_cache(
  loadProgrammeTaxonomy,
  ["programme-taxonomy"],
  { revalidate: 30, tags: ["taxonomy"] },
);

/** The people a programme field can be assigned to: active facilitators and admins. */
export async function listAssignableFacilitators(): Promise<
  { id: string; fullName: string; staffId: string }[]
> {
  return db
    .select({
      id: users.id,
      fullName: users.fullName,
      staffId: users.ghsStaffId,
    })
    .from(users)
    .where(
      and(
        eq(users.isActive, true),
        inArray(users.role, ["FACILITATOR", "SYSTEM_ADMIN"]),
      ),
    )
    .orderBy(asc(users.fullName));
}

export interface ProgrammeAreaOption {
  id: string;
  code: string;
  name: string;
}

export interface ProgrammeFieldOption {
  id: string;
  code: string;
  name: string;
  areas: ProgrammeAreaOption[];
}

/** Non-archived fields with their non-archived areas, for the training form. */
async function loadProgrammeFieldOptions(): Promise<ProgrammeFieldOption[]> {
  const [fields, areas] = await Promise.all([
    db
      .select({
        id: programmeFields.id,
        code: programmeFields.code,
        name: programmeFields.name,
      })
      .from(programmeFields)
      .where(eq(programmeFields.isArchived, false))
      .orderBy(asc(programmeFields.sortOrder), asc(programmeFields.name)),
    db
      .select({
        id: programmeAreas.id,
        code: programmeAreas.code,
        name: programmeAreas.name,
        fieldId: programmeAreas.fieldId,
      })
      .from(programmeAreas)
      .where(eq(programmeAreas.isArchived, false))
      .orderBy(asc(programmeAreas.sortOrder), asc(programmeAreas.name)),
  ]);

  return fields.map((field) => ({
    ...field,
    areas: areas
      .filter((area) => area.fieldId === field.id)
      .map((area) => ({ id: area.id, code: area.code, name: area.name })),
  }));
}

/**
 * Same reasoning as the filters on Trainings: fields and areas are
 * reference data nobody edits between two clicks, and the cache keeps them off
 * the pool for half a minute.
 */
export const listProgrammeFieldOptions = unstable_cache(loadProgrammeFieldOptions, ["programme-field-options"], {
  revalidate: 30,
  tags: ["taxonomy"],
});

/* ── Classification counters ────────────────────────────────────────────── */

export interface ClassificationOverview {
  /** Programme Areas, the stored `programme_fields` rows. */
  activeAreas: number;
  archivedAreas: number;
  /** Programme Fields, the stored `programme_areas` rows. */
  activeFields: number;
  archivedFields: number;
  /** Training register records on the books — the number of trainings created. */
  trainings: number;
  /** Of those, the ones that name a classification at either level. */
  classifiedTrainings: number;
  /** Of those, the ones filed on an area with no field — counted once, never twice. */
  directTrainings: number;
  areasWithTrainings: number;
}

/**
 * The four numbers at the top of the page, in one statement.
 *
 * "Archived" follows the same rule the directory does: a Programme Field is
 * archived when its own flag is set *or* when the Programme Area above it is, so
 * the two figures add up to the rows a person can find on the page instead of
 * disagreeing with it. Trainings are the records on the books (archived ones are
 * excluded, as everywhere else in the register); classified trainings are the
 * distinct records that name an area or field, counted once whichever it is.
 */
async function loadClassificationOverview(): Promise<ClassificationOverview> {
  const rows = await db.execute<Record<keyof ClassificationOverview, number>>(sql`
    select
      (select count(*)::int from programme_fields where not is_archived) as "activeAreas",
      (select count(*)::int from programme_fields where is_archived) as "archivedAreas",
      (select count(*)::int from programme_areas a
        join programme_fields f on f.id = a.field_id
        where not a.is_archived and not f.is_archived) as "activeFields",
      (select count(*)::int from programme_areas a
        join programme_fields f on f.id = a.field_id
        where a.is_archived or f.is_archived) as "archivedFields",
      (select count(*)::int from training_sessions where not is_archived) as "trainings",
      (select count(distinct id)::int from training_sessions
        where programme_field_id is not null or programme_area_id is not null) as "classifiedTrainings",
      (select count(*)::int from training_sessions
        where programme_field_id is not null and programme_area_id is null) as "directTrainings",
      (select count(distinct programme_field_id)::int from training_sessions
        where programme_field_id is not null) as "areasWithTrainings"
  `);
  const row = rows[0];
  return {
    activeAreas: row?.activeAreas ?? 0,
    archivedAreas: row?.archivedAreas ?? 0,
    activeFields: row?.activeFields ?? 0,
    archivedFields: row?.archivedFields ?? 0,
    trainings: row?.trainings ?? 0,
    classifiedTrainings: row?.classifiedTrainings ?? 0,
    directTrainings: row?.directTrainings ?? 0,
    areasWithTrainings: row?.areasWithTrainings ?? 0,
  };
}

/** Cleared by every taxonomy write, like the tree it summarises. */
export const getClassificationOverview = unstable_cache(
  loadClassificationOverview,
  ["classification-overview"],
  { revalidate: 30, tags: ["taxonomy"] },
);

/* ── Geography ──────────────────────────────────────────────────────────── */

/*
 * The tree's shape belongs to `@/lib/geography` — it is plain data, and the
 * client components that draw a district card and its drawer need it without
 * pulling a `server-only` module into the browser. Re-exported here so the two
 * administration pages keep one import.
 */
export type {
  GeographyDistrict,
  GeographyFacility,
  GeographyRegion,
  GeographySubDistrict,
} from "@/lib/geography";

/**
 * The whole reference geography, ordered for display. Regions with no districts
 * are included: the administration page exists to fill those in, and a learner
 * never sees this tree.
 */
async function loadGeography(): Promise<GeographyRegion[]> {
  const [regionRows, districtRows, subDistrictRows, facilityRows] =
    await Promise.all([
      db.select().from(regions).orderBy(asc(regions.name)),
      db.select().from(districts).orderBy(asc(districts.name)),
      db.select().from(subDistricts).orderBy(asc(subDistricts.name)),
      db.select().from(facilities).orderBy(asc(facilities.name)),
    ]);

  return regionRows.map((region) => ({
    id: region.id,
    code: region.code,
    name: region.name,
    districts: districtRows
      .filter((district) => district.regionId === region.id)
      .map((district) => ({
        id: district.id,
        name: district.name,
        kind: district.kind,
        capital: district.capital,
        subDistricts: subDistrictRows
          .filter((subDistrict) => subDistrict.districtId === district.id)
          .map((subDistrict) => ({
            id: subDistrict.id,
            name: subDistrict.name,
          })),
        facilities: facilityRows
          .filter((facility) => facility.districtId === district.id)
          .map((facility) => ({
            id: facility.id,
            name: facility.name,
            type: facility.type,
            ownership: facility.ownership,
            isActive: facility.isActive,
            subDistrictId: facility.subDistrictId,
          })),
      })),
  }));
}

export interface TaxonomyTotals {
  fields: number;
  areas: number;
  regions: number;
  districts: number;
  subDistricts: number;
  facilities: number;
}

export const listGeography = unstable_cache(loadGeography, ["geography-tree"], {
  revalidate: 30,
  tags: ["geography"],
});

/**
 * The geography the platform actually operates in.
 *
 * The database holds the national set of regions because it is shared reference
 * data — staff rows, trainings and facilities already point at it, and the seed
 * writes all of it. The administration page serves the Upper West Region, so it
 * reads this instead: the live region and everything under it, and nothing else.
 *
 * This is a *read* filter. It never deletes, renames or detaches a record, and
 * the half-minute cache is the same one the rest of the tree uses.
 */
export async function listLiveGeography(): Promise<GeographyRegion[]> {
  const all = await listGeography();
  return all.filter((region) => isLiveRegion(region.code, region.name));
}

/**
 * The same tree, cut down to one district.
 *
 * A district officer's page is their district and nothing above or beside it:
 * one region, one district, its sub-districts and its facilities. Filtering the
 * cached tree costs nothing extra, and keeping one loader means the shape the
 * page renders cannot drift between the two callers. A session with no district
 * gets an empty tree, which the page says out loud.
 *
 * Restricted to the live region as well: an officer's own district belongs to
 * Upper West, and a stale cross-region row must not appear on their page.
 */
export async function listLiveGeographyForDistrict(districtId: string | null): Promise<GeographyRegion[]> {
  if (!districtId) return [];
  const all = await listLiveGeography();
  return all
    .map((region) => ({ ...region, districts: region.districts.filter((district) => district.id === districtId) }))
    .filter((region) => region.districts.length > 0);
}

/**
 * One row of counters for the two administration pages.
 *
 * One statement, not six. Each count used to be its own round trip to Paris, and
 * on a two-connection pool six of them arriving together means three waves of
 * waiting for numbers that Postgres can produce in a single pass.
 */
async function loadReferenceTotals(): Promise<TaxonomyTotals> {
  const rows = await db.execute<Record<keyof TaxonomyTotals, number>>(sql`
    select
      (select count(*)::int from programme_fields) as "fields",
      (select count(*)::int from programme_areas) as "areas",
      (select count(*)::int from regions) as "regions",
      (select count(*)::int from districts) as "districts",
      (select count(*)::int from sub_districts) as "subDistricts",
      (select count(*)::int from facilities) as "facilities"
  `);
  const row = rows[0];
  return {
    fields: row?.fields ?? 0,
    areas: row?.areas ?? 0,
    regions: row?.regions ?? 0,
    districts: row?.districts ?? 0,
    subDistricts: row?.subDistricts ?? 0,
    facilities: row?.facilities ?? 0,
  };
}

/**
 * Counters and the geography tree are reference data — edited by an
 * administrator now and then, read by every visit to two tabs. Thirty seconds of
 * cache (cleared by `revalidateTag` on every geography or taxonomy write) keeps
 * them off the pool entirely for people moving between tabs.
 */
export const getReferenceTotals = unstable_cache(loadReferenceTotals, ["reference-totals"], {
  revalidate: 30,
  tags: ["geography", "taxonomy"],
});
