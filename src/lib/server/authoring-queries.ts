import "server-only";
import { and, asc, count, eq, isNotNull, notExists, sql } from "drizzle-orm";
import { db } from "@/db/index";
import {
  programmeFields,
  materialVersions,
  materials,
  reviewAssignments,
  programmeAreas,
  trainingSessions,
  users,
} from "@/db/schema";
import { reviewsInScope, reviewScopeFor } from "@/lib/server/review-scope";
import type { Viewer } from "@/lib/viewer";


/**
 * The programme field a material is filed under — the scope key for every
 * authoring action. Authority is per area since ADR-0014, so this is both the
 * key and the answer.
 */
export async function areaIdForMaterial(materialId: string): Promise<string | null> {
  const [row] = await db
    .select({ areaId: materials.programmeAreaId })
    .from(materials)
    .where(eq(materials.id, materialId))
    .limit(1);
  return row?.areaId ?? null;
}

/**
 * A version nobody has decided yet.
 *
 * The review queue used to be emptied by publishing a version, and publish went
 * with the authoring workspace (ADR-0031). Without this predicate an approved
 * version would sit in the queue for ever, and the sidebar badge with it.
 */
function undecidedVersion() {
  return notExists(
    db
      .select({ one: sql`1` })
      .from(reviewAssignments)
      .where(
        and(
          eq(reviewAssignments.materialVersionId, materialVersions.id),
          isNotNull(reviewAssignments.decision),
        ),
      ),
  );
}

export interface ReviewQueueRow {
  materialId: string;
  materialTitle: string;
  versionId: string;
  version: number;
  fieldName: string;
  uploadedById: string;
  uploadedByName: string;
  uploadedAt: Date;
  changeNote: string | null;
  approvals: number;
  rejected: boolean;
}

/**
 * Versions waiting for a decision, limited to the programmeFields the viewer is
 * assigned to. Versions they uploaded are included but flagged by the UI —
 * the two-person rule is enforced again when they press a button.
 */
/**
 * How many versions are waiting for a decision — the sidebar badge. It uses the
 * same predicate as the queue itself, so the number always matches the page.
 */
/**
 * What is waiting for this person: material versions in review, plus the
 * trainings in Trainings that are waiting for a decision.
 *
 * The badge on the Review tab counts both, because both are the same job — a
 * unit head opening the tab expects one queue, not a materials list that quietly
 * omits half the work. Scope is read live (see review-scope.ts), so an
 * appointment that happens today picks up everything filed before it.
 */
export async function countReviewQueue(viewer: Viewer): Promise<number> {
  const scope = await reviewScopeFor(viewer);
  if (!scope.all && scope.empty) return 0;

  const [versions, trainings] = await Promise.all([
    db
      .select({ n: count() })
      .from(materialVersions)
      .innerJoin(materials, eq(materials.id, materialVersions.materialId))
      .innerJoin(programmeAreas, eq(programmeAreas.id, materials.programmeAreaId))
      .where(
        and(
          eq(materialVersions.state, "IN_REVIEW"),
          undecidedVersion(),
          reviewsInScope(scope, { field: programmeAreas.fieldId, area: materials.programmeAreaId }),
        ),
      ),
    db
      .select({ n: count() })
      .from(trainingSessions)
      .where(
        and(
          eq(trainingSessions.reviewState, "PENDING"),
          eq(trainingSessions.isArchived, false),
          reviewsInScope(scope, {
            field: trainingSessions.programmeFieldId,
            area: trainingSessions.programmeAreaId,
          }),
        ),
      ),
  ]);
  return (versions[0]?.n ?? 0) + (trainings[0]?.n ?? 0);
}

export interface PendingTrainingRow {
  id: string;
  title: string;
  fieldName: string | null;
  areaName: string | null;
  organisedOn: string;
  authorName: string;
  submittedAt: Date;
}

/**
 * Trainings waiting for this person's decision.
 *
 * No `reviewer_id`, no assignment table, no date window: the rule is "waiting,
 * and in a field or area I hold". A training filed two years before the unit
 * head was appointed appears here on their first visit, which is the behaviour
 * the trainings list used to lose.
 */
export async function listPendingTrainings(viewer: Viewer): Promise<PendingTrainingRow[]> {
  const scope = await reviewScopeFor(viewer);
  if (!scope.all && scope.empty) return [];

  return db
    .select({
      id: trainingSessions.id,
      title: trainingSessions.title,
      fieldName: programmeFields.name,
      areaName: programmeAreas.name,
      organisedOn: trainingSessions.organisedOn,
      authorName: users.fullName,
      submittedAt: trainingSessions.updatedAt,
    })
    .from(trainingSessions)
    .leftJoin(programmeFields, eq(programmeFields.id, trainingSessions.programmeFieldId))
    .leftJoin(programmeAreas, eq(programmeAreas.id, trainingSessions.programmeAreaId))
    .innerJoin(users, eq(users.id, trainingSessions.createdById))
    .where(
      and(
        eq(trainingSessions.reviewState, "PENDING"),
        eq(trainingSessions.isArchived, false),
        reviewsInScope(scope, {
          field: trainingSessions.programmeFieldId,
          area: trainingSessions.programmeAreaId,
        }),
      ),
    )
    .orderBy(asc(trainingSessions.updatedAt));
}

export async function listReviewQueue(viewer: Viewer): Promise<ReviewQueueRow[]> {
  const approvalTotals = db
    .select({
      materialVersionId: reviewAssignments.materialVersionId,
      approvals: sql<number>`count(*) filter (where ${reviewAssignments.decision} = 'APPROVED')::int`.as("approvals"),
      rejected: sql<boolean>`bool_or(${reviewAssignments.decision} = 'REJECTED')`.as("rejected"),
    })
    .from(reviewAssignments)
    .groupBy(reviewAssignments.materialVersionId)
    .as("review_totals");

  return db
    .select({
      materialId: materials.id,
      materialTitle: materials.title,
      versionId: materialVersions.id,
      version: materialVersions.version,
      fieldName: programmeFields.name,
      uploadedById: materialVersions.uploadedById,
      uploadedByName: users.fullName,
      uploadedAt: materialVersions.createdAt,
      changeNote: materialVersions.changeNote,
      approvals: sql<number>`coalesce(${approvalTotals.approvals}, 0)::int`,
      rejected: sql<boolean>`coalesce(${approvalTotals.rejected}, false)`,
    })
    .from(materialVersions)
    .innerJoin(materials, eq(materials.id, materialVersions.materialId))
    .innerJoin(programmeAreas, eq(programmeAreas.id, materials.programmeAreaId))
    .innerJoin(programmeFields, eq(programmeFields.id, programmeAreas.fieldId))
    .innerJoin(users, eq(users.id, materialVersions.uploadedById))
    .leftJoin(approvalTotals, eq(approvalTotals.materialVersionId, materialVersions.id))
    .where(
      and(
        eq(materialVersions.state, "IN_REVIEW"),
        undecidedVersion(),
        reviewsInScope(await reviewScopeFor(viewer), {
          field: programmeAreas.fieldId,
          area: materials.programmeAreaId,
        }),
      ),
    )
    .orderBy(asc(materialVersions.createdAt));
}
