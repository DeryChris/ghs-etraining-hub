import "server-only";
import { and, eq, exists, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db/index";
import { areaFacilitators, fieldFacilitators, programmeAreas } from "@/db/schema";
import { isStaffRole, type Viewer } from "@/lib/viewer";

/**
 * Row scope for any query that reads across programmes.
 *
 * An administrator is unscoped. A facilitator is limited to the grants they hold,
 * read from the database on every call and never from the request: a parent
 * `programme_fields` row (on screen, a whole Programme Area) or one child
 * `programme_areas` row (a Programme Field). A staff member gets `false` — these
 * queries back staff surfaces; staff reads use `visibility.ts`.
 *
 * The predicate refers to `programme_areas.id`, so a query using it must join
 * that table. It bounds material authoring, not the Trainings register, which
 * uses the rules in `training-queries.ts`.
 */
export function scopeFor(viewer: Viewer): SQL | undefined {
  if (!isStaffRole(viewer.role)) return sql`false`;
  if (viewer.role === "SYSTEM_ADMIN") return undefined;
  return or(
    exists(
      db
        .select({ one: sql`1` })
        .from(areaFacilitators)
        .where(and(eq(areaFacilitators.areaId, programmeAreas.id), eq(areaFacilitators.userId, viewer.id))),
    ),
    exists(
      db
        .select({ one: sql`1` })
        .from(fieldFacilitators)
        .where(and(eq(fieldFacilitators.fieldId, programmeAreas.fieldId), eq(fieldFacilitators.userId, viewer.id))),
    ),
  );
}

/** Whether a facilitator may act on this specific Programme Field. */
export function scopeForArea(viewer: Viewer, areaId: string): SQL | undefined {
  if (viewer.role === "SYSTEM_ADMIN") return undefined;
  if (!isStaffRole(viewer.role)) return sql`false`;
  return or(
    exists(
      db
        .select({ one: sql`1` })
        .from(areaFacilitators)
        .where(and(eq(areaFacilitators.areaId, areaId), eq(areaFacilitators.userId, viewer.id))),
    ),
    exists(
      db
        .select({ one: sql`1` })
        .from(fieldFacilitators)
        .innerJoin(programmeAreas, eq(programmeAreas.fieldId, fieldFacilitators.fieldId))
        .where(and(eq(programmeAreas.id, areaId), eq(fieldFacilitators.userId, viewer.id))),
    ),
  );
}
