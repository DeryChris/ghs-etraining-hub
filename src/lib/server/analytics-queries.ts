import "server-only";
import { and, eq, gte, lte, sql, type SQL } from "drizzle-orm";
import { db } from "@/db/index";
import {
  auditLogs,
  districts,
  materialVersions,
  materialViews,
  materials,
  programmeAreas,
  programmeFields,
  trainingParticipants,
  trainingSessions,
  users,
} from "@/db/schema";
import type { AnalyticsRange } from "@/lib/analytics-range";
import type { ProgrammeGrants } from "@/lib/server/programme-scope";
import { scopeFor } from "@/lib/server/scope";
import { trainingVisibilityFilter } from "@/lib/server/training-queries";
import type { Viewer } from "@/lib/viewer";

/**
 * The figures behind the analytics sections.
 *
 * Four rules run through every query here:
 *
 *   1. **Scope is applied in SQL**, from the viewer, never afterwards in the page.
 *      A facilitator's totals are their programmes' totals; an administrator's are
 *      the service's.
 *   2. **The period is a parameter.** A number without its window is an argument
 *      waiting to happen, so every function takes the resolved range and counts
 *      the comparison window in the same request.
 *   3. **Nothing is inferred across measures.** Reported attendees are summed from
 *      their own column, named roster entries counted from their own table, opens
 *      from the daily ledger, downloads from the audit trail. They are returned
 *      side by side and never added together.
 *   4. **The legacy taxonomy names are read the right way round.** Stored
 *      `programme_fields` is the user-facing Programme *Area* (the parent);
 *      stored `programme_areas` is the user-facing Programme *Field* (the child).
 *      So a training's `programmeFieldId` is its **Area** and its
 *      `programmeAreaId` is its **Field** — the reverse of what the property
 *      names suggest.
 *
 * Aggregation happens in Postgres: the page receives tens of numbers, never rows.
 */

/**
 * A viewer plus the programme grants their role is held to.
 *
 * `grants` is `undefined` for administrators and members of staff (their limit is
 * publication, not assignment) and an explicit grant set for a facilitator. It is
 * never read from the cookie: the page loads it from the database on every
 * request, which is the same place `/trainings` gets it.
 */
export interface AnalyticsViewer extends Viewer {
  grants?: ProgrammeGrants | null;
}

export interface AnalyticsFilters {
  /** User-facing Programme Area — stored parent, `programme_fields`. */
  areaId?: string | null;
  /** User-facing Programme Field — stored child, `programme_areas`. */
  fieldId?: string | null;
  districtId?: string | null;
}

export interface PeriodFigures {
  /** Training records organised in the period. */
  records: number;
  held: number;
  planned: number;
  cancelled: number;
  /** Sum of reported attendee counts on held records — not unique people. */
  attendees: number;
  heldWithCount: number;
  heldWithoutCount: number;
  opens: number;
  downloads: number;
  uniqueReaders: number;
}

export interface SeriesPoint {
  key: string;
  label: string;
}

export interface OverviewAnalytics {
  current: PeriodFigures;
  previous: PeriodFigures | null;
  series: {
    points: SeriesPoint[];
    records: number[];
    held: number[];
    planned: number[];
    cancelled: number[];
    attendees: number[];
  };
  traffic: { points: SeriesPoint[]; opens: number[]; downloads: number[] };
  districts: { id: string; label: string; value: number }[];
  districtAttendance: { label: string; value: number }[];
  areas: { label: string; value: number }[];
  areaOpens: { label: string; value: number }[];
  heatmap: { columns: string[]; rows: { label: string; values: number[] }[] };
  fields: { id: string; label: string; parent: string; value: number }[];
  published: number;
  publishedWithoutOpens: number;
  /** Materials in the review queue right now, in scope. */
  inReview: number;
  /** Material versions published inside the period — throughput, not stock. */
  publishedThisPeriod: number;
  fieldsWithActivity: number;
  /** Active Programme Fields in scope, so "12 with activity" has a denominator. */
  totalFields: number;
  /** Held trainings in the period that carry a named roster. */
  heldWithRoster: number;
  /** Workforce figures. `null` for a facilitator: they cannot count the service. */
  activeStaff: number | null;
  staffSignedIn: number | null;
  districtsWithoutTraining: number | null;
  fieldsWithoutAnything: number | null;
}

/* -------------------------------------------------------------------------- */
/* Shared filters                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Trainings the viewer may see, organised inside the period, with the page filters.
 *
 * `organisedOn` is the date the training happened, and it is the date every
 * training figure is counted by: a record filed in March for a January session
 * belongs to January, because that is when the training took place.
 */
function trainingWhere(
  viewer: AnalyticsViewer,
  range: { from: string; to: string },
  filters: AnalyticsFilters,
): SQL | undefined {
  return and(
    trainingVisibilityFilter({
      userId: viewer.id,
      seeAll: viewer.role === "SYSTEM_ADMIN" || viewer.unitHead === true,
      grants: viewer.grants,
    }),
    eq(trainingSessions.isArchived, false),
    gte(trainingSessions.organisedOn, range.from),
    lte(trainingSessions.organisedOn, range.to),
    filters.areaId ? eq(trainingSessions.programmeFieldId, filters.areaId) : undefined,
    filters.fieldId ? eq(trainingSessions.programmeAreaId, filters.fieldId) : undefined,
    filters.districtId ? eq(trainingSessions.districtId, filters.districtId) : undefined,
  );
}

/** Materials in scope, with the page's programme filters. A file has no district. */
function materialScope(viewer: AnalyticsViewer, filters: AnalyticsFilters): SQL | undefined {
  return and(
    scopeFor(viewer),
    filters.areaId ? eq(programmeFields.id, filters.areaId) : undefined,
    filters.fieldId ? eq(programmeAreas.id, filters.fieldId) : undefined,
  );
}

async function trainingFigures(
  viewer: AnalyticsViewer,
  range: { from: string; to: string },
  filters: AnalyticsFilters,
): Promise<Omit<PeriodFigures, "opens" | "downloads" | "uniqueReaders">> {
  const [row] = await db
    .select({
      records: sql<number>`count(*)::int`,
      held: sql<number>`count(*) filter (where ${trainingSessions.status} = 'COMPLETED')::int`,
      planned: sql<number>`count(*) filter (where ${trainingSessions.status} = 'PLANNED')::int`,
      cancelled: sql<number>`count(*) filter (where ${trainingSessions.status} = 'CANCELLED')::int`,
      attendees: sql<number>`coalesce(sum(${trainingSessions.attendeeCount}) filter (where ${trainingSessions.status} = 'COMPLETED'), 0)::int`,
      heldWithCount: sql<number>`count(*) filter (where ${trainingSessions.status} = 'COMPLETED' and ${trainingSessions.attendeeCount} is not null)::int`,
      heldWithoutCount: sql<number>`count(*) filter (where ${trainingSessions.status} = 'COMPLETED' and ${trainingSessions.attendeeCount} is null)::int`,
    })
    .from(trainingSessions)
    .where(trainingWhere(viewer, range, filters));

  return {
    records: row?.records ?? 0,
    held: row?.held ?? 0,
    planned: row?.planned ?? 0,
    cancelled: row?.cancelled ?? 0,
    attendees: row?.attendees ?? 0,
    heldWithCount: row?.heldWithCount ?? 0,
    heldWithoutCount: row?.heldWithoutCount ?? 0,
  };
}

/** Opens and downloads for one window. */
async function trafficFigures(
  viewer: AnalyticsViewer,
  range: { from: string; to: string },
  filters: AnalyticsFilters,
): Promise<{ opens: number; downloads: number; uniqueReaders: number }> {
  const fromAt = new Date(`${range.from}T00:00:00Z`);
  const toAt = new Date(`${range.to}T23:59:59Z`);

  const [views] = await db
    .select({
      opens: sql<number>`count(*)::int`,
      readers: sql<number>`count(distinct ${materialViews.userId})::int`,
    })
    .from(materialViews)
    .innerJoin(materials, eq(materials.id, materialViews.materialId))
    .innerJoin(programmeAreas, eq(programmeAreas.id, materials.programmeAreaId))
    .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
    .where(and(materialScope(viewer, filters), gte(materialViews.viewedOn, range.from), lte(materialViews.viewedOn, range.to)));

  const [downloads] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(auditLogs)
    .innerJoin(materials, eq(materials.id, sql`${auditLogs.entityId}::uuid`))
    .innerJoin(programmeAreas, eq(programmeAreas.id, materials.programmeAreaId))
    .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
    .where(
      and(
        eq(auditLogs.action, "MATERIAL_FILE_ISSUED"),
        materialScope(viewer, filters),
        gte(auditLogs.createdAt, fromAt),
        lte(auditLogs.createdAt, toAt),
      ),
    );

  return { opens: views?.opens ?? 0, downloads: downloads?.n ?? 0, uniqueReaders: views?.readers ?? 0 };
}

/* -------------------------------------------------------------------------- */
/* Executive overview                                                          */
/* -------------------------------------------------------------------------- */

export async function getOverviewAnalytics(
  viewer: AnalyticsViewer,
  range: AnalyticsRange,
  filters: AnalyticsFilters,
): Promise<OverviewAnalytics> {
  const currentRange = { from: range.from, to: range.to };

  const [currentBase, previousBase, currentTraffic, previousTraffic] = await Promise.all([
    trainingFigures(viewer, currentRange, filters),
    range.comparison ? trainingFigures(viewer, range.comparison, filters) : Promise.resolve(null),
    trafficFigures(viewer, currentRange, filters),
    range.comparison ? trafficFigures(viewer, range.comparison, filters) : Promise.resolve(null),
  ]);

  const current: PeriodFigures = { ...currentBase, ...currentTraffic };
  const previous: PeriodFigures | null =
    previousBase && previousTraffic ? { ...previousBase, ...previousTraffic } : null;

  const [districtRows, fieldRows, series] = await Promise.all([
    db
      .select({ id: districts.id, label: districts.name, value: sql<number>`count(${trainingSessions.id})::int` })
      .from(trainingSessions)
      .innerJoin(districts, eq(districts.id, trainingSessions.districtId))
      .where(trainingWhere(viewer, currentRange, filters))
      .groupBy(districts.id, districts.name)
      .orderBy(sql`count(${trainingSessions.id}) desc`)
      .limit(8),
    db
      .select({
        id: programmeAreas.id,
        label: programmeAreas.name,
        parent: programmeFields.name,
        value: sql<number>`count(${trainingSessions.id})::int`,
      })
      .from(trainingSessions)
      .innerJoin(programmeAreas, eq(programmeAreas.id, trainingSessions.programmeAreaId))
      .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
      .where(trainingWhere(viewer, currentRange, filters))
      .groupBy(programmeAreas.id, programmeAreas.name, programmeFields.name)
      .orderBy(sql`count(${trainingSessions.id}) desc`)
      .limit(8),
    bucketedSeries(viewer, range, filters),
  ]);

  /*
   * The two ranked comparisons and the heatmap behind them. Areas are read at the
   * *parent* level (`programme_fields`) because that is the Programme Area the
   * reader recognises; the heatmap is the same training count cut a second way, by
   * district and bucket, so a busy month in one district is visible as a cell
   * rather than inferred from two separate charts.
   */
  const heatBucket =
    range.granularity === "week"
      ? sql<string>`to_char(date_trunc('week', ${trainingSessions.organisedOn}::timestamp), 'YYYY-MM-DD')`
      : sql<string>`to_char(date_trunc('month', ${trainingSessions.organisedOn}::timestamp), 'YYYY-MM')`;

  const [districtAttendance, areaRows, areaOpenRows, heatRows] = await Promise.all([
    db
      .select({
        label: districts.name,
        value: sql<number>`coalesce(sum(${trainingSessions.attendeeCount}), 0)::int`,
      })
      .from(trainingSessions)
      .innerJoin(districts, eq(districts.id, trainingSessions.districtId))
      .where(and(trainingWhere(viewer, currentRange, filters), eq(trainingSessions.status, "COMPLETED")))
      .groupBy(districts.name)
      .orderBy(sql`coalesce(sum(${trainingSessions.attendeeCount}), 0) desc`)
      .limit(6),
    db
      .select({ label: programmeFields.name, value: sql<number>`count(*)::int` })
      .from(trainingSessions)
      .innerJoin(programmeFields, eq(programmeFields.id, trainingSessions.programmeFieldId))
      .where(trainingWhere(viewer, currentRange, filters))
      .groupBy(programmeFields.name)
      .orderBy(sql`count(*) desc`)
      .limit(6),
    db
      .select({ label: programmeFields.name, value: sql<number>`count(*)::int` })
      .from(materialViews)
      .innerJoin(materials, eq(materials.id, materialViews.materialId))
      .innerJoin(programmeAreas, eq(programmeAreas.id, materials.programmeAreaId))
      .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
      .where(
        and(
          materialScope(viewer, filters),
          gte(materialViews.viewedOn, range.from),
          lte(materialViews.viewedOn, range.to),
        ),
      )
      .groupBy(programmeFields.name)
      .orderBy(sql`count(*) desc`)
      .limit(6),
    db
      .select({ district: districts.name, bucket: heatBucket, n: sql<number>`count(*)::int` })
      .from(trainingSessions)
      .innerJoin(districts, eq(districts.id, trainingSessions.districtId))
      .where(trainingWhere(viewer, currentRange, filters))
      .groupBy(districts.name, heatBucket),
  ]);

  const heatTotals = new Map<string, number>();
  for (const row of heatRows) heatTotals.set(row.district, (heatTotals.get(row.district) ?? 0) + row.n);
  const heatDistricts = [...heatTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([label]) => label);
  const heatLookup = new Map(heatRows.map((row) => [`${row.district}|${row.bucket}`, row.n]));
  const heatmap = {
    columns: series.trainings.points.map((point) => point.label),
    rows: heatDistricts.map((label) => ({
      label,
      values: series.trainings.points.map((point) => heatLookup.get(`${label}|${point.key}`) ?? 0),
    })),
  };

  const [libraryRows, unopenedRows, activityRows, fieldTotalRows, rosterRows] = await Promise.all([
    db
      .select({
        published: sql<number>`count(*) filter (where ${materials.isPublished} and ${materials.state} = 'PUBLISHED')::int`,
      })
      .from(materials)
      .innerJoin(programmeAreas, eq(programmeAreas.id, materials.programmeAreaId))
      .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
      .where(materialScope(viewer, filters)),
    /*
     * Published materials nobody opened in the period. `not exists` rather than a
     * left join: a material with no ledger row at all must still be counted, which
     * an inner join loses and a left join then has to be careful about.
     */
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(materials)
      .innerJoin(programmeAreas, eq(programmeAreas.id, materials.programmeAreaId))
      .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
      .where(
        and(
          materialScope(viewer, filters),
          eq(materials.isPublished, true),
          eq(materials.state, "PUBLISHED"),
          sql`not exists (
            select 1 from material_views mv
            where mv.material_id = ${materials.id}
              and mv.viewed_on >= ${range.from}::date
              and mv.viewed_on <= ${range.to}::date
          )`,
        ),
      ),
    db
      .select({ fieldsWithActivity: sql<number>`count(distinct ${trainingSessions.programmeAreaId})::int` })
      .from(trainingSessions)
      .where(trainingWhere(viewer, currentRange, filters)),
    /*
     * The denominator for "Fields with activity", and the roster count, are read
     * here rather than derived in the page: a ratio the server cannot stand behind
     * is a ratio that should not be drawn.
     */
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(programmeAreas)
      .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
      .where(
        and(
          scopeFor(viewer),
          eq(programmeAreas.isArchived, false),
          eq(programmeFields.isArchived, false),
          filters.areaId ? eq(programmeAreas.fieldId, filters.areaId) : undefined,
        ),
      ),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(trainingSessions)
      .where(
        and(
          trainingWhere(viewer, currentRange, filters),
          eq(trainingSessions.status, "COMPLETED"),
          sql`exists (select 1 from training_participants p where p.training_id = ${trainingSessions.id})`,
        ),
      ),
  ]);

  const [libraryRow] = libraryRows;
  const [unopened] = unopenedRows;
  const [activity] = activityRows;
  const [fieldTotalRow] = fieldTotalRows;
  const [rosterRow] = rosterRows;

  const [[reviewRow], [publishedRow]] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(materials)
      .innerJoin(programmeAreas, eq(programmeAreas.id, materials.programmeAreaId))
      .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
      .where(and(materialScope(viewer, filters), eq(materials.state, "IN_REVIEW"))),
    /*
     * Versions published inside the window. Joined through the material to reach
     * the Programme Area, and counted by `published_at` — the only timestamp the
     * workflow actually records for publication.
     */
    db
      .select({ n: sql<number>`count(distinct ${materialVersions.materialId})::int` })
      .from(materialVersions)
      .innerJoin(materials, eq(materials.id, materialVersions.materialId))
      .innerJoin(programmeAreas, eq(programmeAreas.id, materials.programmeAreaId))
      .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
      .where(
        and(
          materialScope(viewer, filters),
          eq(materials.isPublished, true),
          gte(materialVersions.publishedAt, new Date(`${range.from}T00:00:00Z`)),
          lte(materialVersions.publishedAt, new Date(`${range.to}T23:59:59Z`)),
        ),
      ),
  ]);

  /*
   * Coverage gaps are only meaningful for somebody who can see the whole service:
   * a facilitator's "districts with no training" would describe districts they were
   * never allowed to count. So they are null — not zero — for everyone else.
   */
  let districtsWithoutTraining: number | null = null;
  let fieldsWithoutAnything: number | null = null;
  let activeStaff: number | null = null;
  let staffSignedIn: number | null = null;

  if (viewer.role === "SYSTEM_ADMIN") {
    const [[districtTotal], [districtCovered], [staff], [signedIn], fieldCoverage] = await Promise.all([
      db.select({ n: sql<number>`count(*)::int` }).from(districts),
      /*
       * Counted separately from the ranked table, which is deliberately limited to
       * the top eight: measuring coverage from that list would claim that every
       * district outside the chart had no training.
       */
      db
        .select({ n: sql<number>`count(distinct ${trainingSessions.districtId})::int` })
        .from(trainingSessions)
        .where(and(trainingWhere(viewer, currentRange, filters), sql`${trainingSessions.districtId} is not null`)),
      /*
       * Accounts, not people at their desks. "Active" is the account state the
       * directory already uses; it says nothing about whether anybody signs in.
       */
      db.select({ n: sql<number>`count(*)::int` }).from(users).where(eq(users.isActive, true)),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(users)
        .where(
          and(
            eq(users.isActive, true),
            gte(users.lastLoginAt, new Date(`${range.from}T00:00:00Z`)),
            lte(users.lastLoginAt, new Date(`${range.to}T23:59:59Z`)),
          ),
        ),
      db
        .select({
          id: programmeAreas.id,
          hasTraining: sql<boolean>`count(${trainingSessions.id}) > 0`,
          hasMaterial: sql<boolean>`exists (
            select 1 from materials m
            where m.programme_area_id = ${programmeAreas.id}
              and m.is_published = true
              and m.state = 'PUBLISHED'
          )`,
        })
        .from(programmeAreas)
        .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
        .leftJoin(
          trainingSessions,
          and(eq(trainingSessions.programmeAreaId, programmeAreas.id), eq(trainingSessions.isArchived, false)),
        )
        .where(and(eq(programmeAreas.isArchived, false), eq(programmeFields.isArchived, false)))
        .groupBy(programmeAreas.id),
    ]);

    districtsWithoutTraining = Math.max(0, (districtTotal?.n ?? 0) - (districtCovered?.n ?? 0));
    fieldsWithoutAnything = fieldCoverage.filter((row) => !row.hasTraining && !row.hasMaterial).length;
    activeStaff = staff?.n ?? 0;
    staffSignedIn = signedIn?.n ?? 0;
  }

  return {
    current,
    previous,
    series: series.trainings,
    traffic: series.traffic,
    districts: districtRows,
    districtAttendance,
    areas: areaRows,
    areaOpens: areaOpenRows,
    heatmap,
    fields: fieldRows,
    published: libraryRow?.published ?? 0,
    publishedWithoutOpens: unopened?.n ?? 0,
    inReview: reviewRow?.n ?? 0,
    publishedThisPeriod: publishedRow?.n ?? 0,
    fieldsWithActivity: activity?.fieldsWithActivity ?? 0,
    totalFields: fieldTotalRow?.n ?? 0,
    heldWithRoster: rosterRow?.n ?? 0,
    activeStaff,
    staffSignedIn,
    districtsWithoutTraining,
    fieldsWithoutAnything,
  };
}

/** One grouped pass for the trend charts, bucketed by the range's own granularity. */
async function bucketedSeries(viewer: AnalyticsViewer, range: AnalyticsRange, filters: AnalyticsFilters) {
  const unit = range.granularity;
  const trainingBucket =
    unit === "week"
      ? sql<string>`to_char(date_trunc('week', ${trainingSessions.organisedOn}::timestamp), 'YYYY-MM-DD')`
      : sql<string>`to_char(date_trunc('month', ${trainingSessions.organisedOn}::timestamp), 'YYYY-MM')`;
  const viewBucket =
    unit === "week"
      ? sql<string>`to_char(date_trunc('week', ${materialViews.viewedOn}::timestamp), 'YYYY-MM-DD')`
      : sql<string>`to_char(date_trunc('month', ${materialViews.viewedOn}::timestamp), 'YYYY-MM')`;
  const downloadBucket =
    unit === "week"
      ? sql<string>`to_char(date_trunc('week', ${auditLogs.createdAt} at time zone 'Africa/Accra'), 'YYYY-MM-DD')`
      : sql<string>`to_char(date_trunc('month', ${auditLogs.createdAt} at time zone 'Africa/Accra'), 'YYYY-MM')`;

  const [trainingRows, viewRows, downloadRows] = await Promise.all([
    db
      .select({
        bucket: trainingBucket,
        records: sql<number>`count(*)::int`,
        held: sql<number>`count(*) filter (where ${trainingSessions.status} = 'COMPLETED')::int`,
        planned: sql<number>`count(*) filter (where ${trainingSessions.status} = 'PLANNED')::int`,
        cancelled: sql<number>`count(*) filter (where ${trainingSessions.status} = 'CANCELLED')::int`,
        attendees: sql<number>`coalesce(sum(${trainingSessions.attendeeCount}) filter (where ${trainingSessions.status} = 'COMPLETED'), 0)::int`,
      })
      .from(trainingSessions)
      .where(trainingWhere(viewer, range, filters))
      .groupBy(trainingBucket),
    db
      .select({ bucket: viewBucket, n: sql<number>`count(*)::int` })
      .from(materialViews)
      .innerJoin(materials, eq(materials.id, materialViews.materialId))
      .innerJoin(programmeAreas, eq(programmeAreas.id, materials.programmeAreaId))
      .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
      .where(and(materialScope(viewer, filters), gte(materialViews.viewedOn, range.from), lte(materialViews.viewedOn, range.to)))
      .groupBy(viewBucket),
    db
      .select({ bucket: downloadBucket, n: sql<number>`count(*)::int` })
      .from(auditLogs)
      .innerJoin(materials, eq(materials.id, sql`${auditLogs.entityId}::uuid`))
      .innerJoin(programmeAreas, eq(programmeAreas.id, materials.programmeAreaId))
      .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
      .where(
        and(
          eq(auditLogs.action, "MATERIAL_FILE_ISSUED"),
          materialScope(viewer, filters),
          gte(auditLogs.createdAt, new Date(`${range.from}T00:00:00Z`)),
          lte(auditLogs.createdAt, new Date(`${range.to}T23:59:59Z`)),
        ),
      )
      .groupBy(downloadBucket),
  ]);

  const points = seriesPoints(range);
  const byBucket = new Map(trainingRows.map((row) => [row.bucket, row]));
  const viewsByBucket = new Map(viewRows.map((row) => [row.bucket, row.n]));
  const downloadsByBucket = new Map(downloadRows.map((row) => [row.bucket, row.n]));

  return {
    trainings: {
      points,
      records: points.map((point) => byBucket.get(point.key)?.records ?? 0),
      attendees: points.map((point) => byBucket.get(point.key)?.attendees ?? 0),
      held: points.map((point) => byBucket.get(point.key)?.held ?? 0),
      planned: points.map((point) => byBucket.get(point.key)?.planned ?? 0),
      cancelled: points.map((point) => byBucket.get(point.key)?.cancelled ?? 0),
    },
    traffic: {
      points,
      opens: points.map((point) => viewsByBucket.get(point.key) ?? 0),
      downloads: points.map((point) => downloadsByBucket.get(point.key) ?? 0),
    },
  };
}

/** The buckets the range covers, in order, so a quiet week is a zero rather than a gap. */
export function seriesPoints(range: AnalyticsRange): SeriesPoint[] {
  const points: SeriesPoint[] = [];
  const start = new Date(`${range.from}T00:00:00Z`);
  const end = new Date(`${range.to}T00:00:00Z`);

  if (range.granularity === "month") {
    const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
    while (cursor <= end) {
      points.push({
        key: cursor.toISOString().slice(0, 7),
        label: cursor.toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }),
      });
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    return points;
  }

  const cursor = new Date(start);
  while (cursor <= end) {
    points.push({
      key: cursor.toISOString().slice(0, 10),
      label: cursor.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
    });
    cursor.setUTCDate(cursor.getUTCDate() + 7);
  }
  return points;
}

/* -------------------------------------------------------------------------- */
/* Attendance                                                                  */
/* -------------------------------------------------------------------------- */

export interface AttendanceAnalytics {
  attendees: number;
  held: number;
  heldWithCount: number;
  heldWithoutCount: number;
  average: number | null;
  rosterEntries: number;
  rosterPeople: number;
  bothRecorded: number;
  countOnly: number;
  rosterOnly: number;
  neither: number;
  byField: { label: string; parent: string; value: number }[];
  byDistrict: { label: string; value: number }[];
  facilities: number;
}

export async function getAttendanceAnalytics(
  viewer: AnalyticsViewer,
  range: AnalyticsRange,
  filters: AnalyticsFilters,
): Promise<AttendanceAnalytics> {
  const where = trainingWhere(viewer, range, filters);

  const [row] = await db
    .select({
      attendees: sql<number>`coalesce(sum(${trainingSessions.attendeeCount}) filter (where ${trainingSessions.status} = 'COMPLETED'), 0)::int`,
      held: sql<number>`count(*) filter (where ${trainingSessions.status} = 'COMPLETED')::int`,
      heldWithCount: sql<number>`count(*) filter (where ${trainingSessions.status} = 'COMPLETED' and ${trainingSessions.attendeeCount} is not null)::int`,
      heldWithoutCount: sql<number>`count(*) filter (where ${trainingSessions.status} = 'COMPLETED' and ${trainingSessions.attendeeCount} is null)::int`,
      facilities: sql<number>`count(distinct ${trainingSessions.facilityId})::int`,
      withRoster: sql<number>`count(*) filter (where exists (select 1 from training_participants p where p.training_id = ${trainingSessions.id}))::int`,
      withBoth: sql<number>`count(*) filter (where ${trainingSessions.attendeeCount} is not null and exists (select 1 from training_participants p where p.training_id = ${trainingSessions.id}))::int`,
      countOnly: sql<number>`count(*) filter (where ${trainingSessions.attendeeCount} is not null and not exists (select 1 from training_participants p where p.training_id = ${trainingSessions.id}))::int`,
    })
    .from(trainingSessions)
    .where(where);

  const [roster] = await db
    .select({
      entries: sql<number>`count(*)::int`,
      people: sql<number>`count(distinct ${trainingParticipants.userId})::int`,
    })
    .from(trainingParticipants)
    .innerJoin(trainingSessions, eq(trainingSessions.id, trainingParticipants.trainingId))
    .where(where);

  const [byField, byDistrict] = await Promise.all([
    db
      .select({
        label: programmeAreas.name,
        parent: programmeFields.name,
        value: sql<number>`coalesce(sum(${trainingSessions.attendeeCount}), 0)::int`,
      })
      .from(trainingSessions)
      .innerJoin(programmeAreas, eq(programmeAreas.id, trainingSessions.programmeAreaId))
      .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
      .where(and(where, eq(trainingSessions.status, "COMPLETED")))
      .groupBy(programmeAreas.name, programmeFields.name)
      .orderBy(sql`coalesce(sum(${trainingSessions.attendeeCount}), 0) desc`)
      .limit(8),
    db
      .select({
        label: districts.name,
        value: sql<number>`coalesce(sum(${trainingSessions.attendeeCount}), 0)::int`,
      })
      .from(trainingSessions)
      .innerJoin(districts, eq(districts.id, trainingSessions.districtId))
      .where(and(where, eq(trainingSessions.status, "COMPLETED")))
      .groupBy(districts.name)
      .orderBy(sql`coalesce(sum(${trainingSessions.attendeeCount}), 0) desc`)
      .limit(8),
  ]);

  const held = row?.held ?? 0;
  const attendees = row?.attendees ?? 0;
  const heldWithCount = row?.heldWithCount ?? 0;
  const withRoster = row?.withRoster ?? 0;
  const withBoth = row?.withBoth ?? 0;
  const countOnly = row?.countOnly ?? 0;

  return {
    attendees,
    held,
    heldWithCount,
    heldWithoutCount: row?.heldWithoutCount ?? 0,
    average: heldWithCount > 0 ? Math.round(attendees / heldWithCount) : null,
    rosterEntries: roster?.entries ?? 0,
    rosterPeople: roster?.people ?? 0,
    bothRecorded: withBoth,
    countOnly,
    rosterOnly: Math.max(0, withRoster - withBoth),
    neither: Math.max(0, held - withRoster - countOnly),
    byField,
    byDistrict,
    facilities: row?.facilities ?? 0,
  };
}

/* -------------------------------------------------------------------------- */
/* Training performance                                                        */
/* -------------------------------------------------------------------------- */

export interface TrainingPerformance {
  records: number;
  newlyFiled: number;
  held: number;
  planned: number;
  cancelled: number;
  awaitingReview: number;
  /** Calendar days end-to-end on held records with both dates — not instructional days. */
  totalDays: number;
  longestDays: number;
  averageDays: number | null;
  quality: {
    missingDescription: number;
    missingAttendees: number;
    missingFacility: number;
    missingClassification: number;
    reversedDates: number;
  };
}

export async function getTrainingPerformance(
  viewer: AnalyticsViewer,
  range: AnalyticsRange,
  filters: AnalyticsFilters,
): Promise<TrainingPerformance> {
  const where = trainingWhere(viewer, range, filters);
  const visibility = trainingVisibilityFilter({
    userId: viewer.id,
    seeAll: viewer.role === "SYSTEM_ADMIN" || viewer.unitHead === true,
    grants: viewer.grants,
  });

  const [[row], [filed]] = await Promise.all([
    db
      .select({
        records: sql<number>`count(*)::int`,
        held: sql<number>`count(*) filter (where ${trainingSessions.status} = 'COMPLETED')::int`,
        planned: sql<number>`count(*) filter (where ${trainingSessions.status} = 'PLANNED')::int`,
        cancelled: sql<number>`count(*) filter (where ${trainingSessions.status} = 'CANCELLED')::int`,
        awaitingReview: sql<number>`count(*) filter (where ${trainingSessions.reviewState} = 'PENDING')::int`,
        totalDays: sql<number>`coalesce(sum((${trainingSessions.endsOn}::date - ${trainingSessions.organisedOn}::date) + 1) filter (where ${trainingSessions.status} = 'COMPLETED' and ${trainingSessions.endsOn} is not null and ${trainingSessions.endsOn} >= ${trainingSessions.organisedOn}), 0)::int`,
        longestDays: sql<number>`coalesce(max((${trainingSessions.endsOn}::date - ${trainingSessions.organisedOn}::date) + 1) filter (where ${trainingSessions.status} = 'COMPLETED' and ${trainingSessions.endsOn} is not null and ${trainingSessions.endsOn} >= ${trainingSessions.organisedOn}), 0)::int`,
        dated: sql<number>`count(*) filter (where ${trainingSessions.status} = 'COMPLETED' and ${trainingSessions.endsOn} is not null and ${trainingSessions.endsOn} >= ${trainingSessions.organisedOn})::int`,
        missingDescription: sql<number>`count(*) filter (where ${trainingSessions.notes} is null or btrim(${trainingSessions.notes}) = '')::int`,
        missingAttendees: sql<number>`count(*) filter (where ${trainingSessions.status} = 'COMPLETED' and ${trainingSessions.attendeeCount} is null)::int`,
        missingFacility: sql<number>`count(*) filter (where ${trainingSessions.facilityId} is null and ${trainingSessions.venue} is null)::int`,
        missingClassification: sql<number>`count(*) filter (where ${trainingSessions.programmeAreaId} is null and ${trainingSessions.programmeFieldId} is null)::int`,
        reversedDates: sql<number>`count(*) filter (where ${trainingSessions.endsOn} is not null and ${trainingSessions.endsOn} < ${trainingSessions.organisedOn})::int`,
      })
      .from(trainingSessions)
      .where(where),
    /*
     * Filed in the period, whenever it was held. A record written in March about a
     * January session is March's paperwork and January's training; counting it by
     * `organisedOn` would hide a backlog of late filing.
     */
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(trainingSessions)
      .where(
        and(
          visibility,
          eq(trainingSessions.isArchived, false),
          gte(trainingSessions.createdAt, new Date(`${range.from}T00:00:00Z`)),
          lte(trainingSessions.createdAt, new Date(`${range.to}T23:59:59Z`)),
          filters.areaId ? eq(trainingSessions.programmeFieldId, filters.areaId) : undefined,
          filters.fieldId ? eq(trainingSessions.programmeAreaId, filters.fieldId) : undefined,
          filters.districtId ? eq(trainingSessions.districtId, filters.districtId) : undefined,
        ),
      ),
  ]);

  const totalDays = row?.totalDays ?? 0;
  const dated = row?.dated ?? 0;

  return {
    records: row?.records ?? 0,
    newlyFiled: filed?.n ?? 0,
    held: row?.held ?? 0,
    planned: row?.planned ?? 0,
    cancelled: row?.cancelled ?? 0,
    awaitingReview: row?.awaitingReview ?? 0,
    totalDays,
    longestDays: row?.longestDays ?? 0,
    averageDays: dated > 0 ? Math.round((totalDays / dated) * 10) / 10 : null,
    quality: {
      missingDescription: row?.missingDescription ?? 0,
      missingAttendees: row?.missingAttendees ?? 0,
      missingFacility: row?.missingFacility ?? 0,
      missingClassification: row?.missingClassification ?? 0,
      reversedDates: row?.reversedDates ?? 0,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Filter options                                                              */
/* -------------------------------------------------------------------------- */

export interface FilterOptions {
  areas: { id: string; name: string }[];
  /** Programme Fields, each carrying the Area it belongs to. */
  fields: { id: string; name: string; parentId: string }[];
  districts: { id: string; name: string }[];
}

export async function getAnalyticsFilterOptions(): Promise<FilterOptions> {
  const [areas, fields, districtRows] = await Promise.all([
    db
      .select({ id: programmeFields.id, name: programmeFields.name })
      .from(programmeFields)
      .where(eq(programmeFields.isArchived, false))
      .orderBy(programmeFields.name),
    db
      .select({ id: programmeAreas.id, name: programmeAreas.name, parentId: programmeAreas.fieldId })
      .from(programmeAreas)
      .where(eq(programmeAreas.isArchived, false))
      .orderBy(programmeAreas.name),
    db.select({ id: districts.id, name: districts.name }).from(districts).orderBy(districts.name),
  ]);

  return { areas, fields, districts: districtRows };
}

/* -------------------------------------------------------------------------- */
/* Library reads by Programme Field                                            */
/* -------------------------------------------------------------------------- */

/**
 * Opens per child Programme Field, in the period, for the viewer's scope.
 *
 * Deliberately opens only: this is the "which material is being reached for"
 * question, and mixing downloads into the same bar would make the bar mean two
 * different actions.
 */
export async function getFieldReads(
  viewer: AnalyticsViewer,
  range: AnalyticsRange,
  filters: AnalyticsFilters,
): Promise<{ id: string; label: string; parent: string; value: number }[]> {
  return db
    .select({
      id: programmeAreas.id,
      label: programmeAreas.name,
      parent: programmeFields.name,
      value: sql<number>`count(*)::int`,
    })
    .from(materialViews)
    .innerJoin(materials, eq(materials.id, materialViews.materialId))
    .innerJoin(programmeAreas, eq(programmeAreas.id, materials.programmeAreaId))
    .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
    .where(
      and(
        materialScope(viewer, filters),
        gte(materialViews.viewedOn, range.from),
        lte(materialViews.viewedOn, range.to),
      ),
    )
    .groupBy(programmeAreas.id, programmeAreas.name, programmeFields.name)
    .orderBy(sql`count(*) desc`)
    .limit(8);
}
