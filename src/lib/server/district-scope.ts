import "server-only";
import { and, eq, sql, type SQL } from "drizzle-orm";
import { db } from "@/db/index";
import { districts, users } from "@/db/schema";
import { isDistrictScoped } from "@/lib/rbac/capabilities";
import type { Session } from "@/lib/server/session";

/**
 * The boundary around a district HR officer.
 *
 * Everything they do to a person, facility, notice or complaint is checked here,
 * against the database on each call — the district they hold can change between
 * two requests. Two cases are refused rather than guessed at: an officer with no
 * district (a `district_id IS NULL` filter would match every unplaced account),
 * and any filter built on the free-text `users.district` instead of the
 * `district_id` foreign key.
 */
export interface DistrictScope {
  /** True when this session's authority is limited to one district. */
  scoped: boolean;
  /** The district row, or null — which for a scoped actor means "cannot act". */
  districtId: string | null;
}

export function districtScopeOf(session: Pick<Session, "role" | "districtId">): DistrictScope {
  const scoped = isDistrictScoped(session.role);
  return { scoped, districtId: session.districtId ?? null };
}

/** The refusal every scoped action returns when the caller has no district. */
export const NO_DISTRICT_MESSAGE =
  "Your account is not attached to a district yet. An administrator has to set it before you can act.";

/**
 * A predicate over `users` for lists: everything, for an administrator; their
 * district, for a district HR; nothing, for anyone scoped without a district.
 */
export function districtUserFilter(scope: DistrictScope): SQL | undefined {
  if (!scope.scoped) return undefined;
  if (!scope.districtId) return sql`false`;
  return eq(users.districtId, scope.districtId);
}

/** Is this row inside the caller's district? Administrators are never limited. */
export async function isUserInScope(
  session: Pick<Session, "role" | "districtId">,
  userId: string,
): Promise<boolean> {
  const scope = districtScopeOf(session);
  if (!scope.scoped) return true;
  if (!scope.districtId) return false;

  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.districtId, scope.districtId)))
    .limit(1);
  return Boolean(row);
}

/** The district row itself, for a heading ("Wa Municipal"), or null. */
export async function districtName(districtId: string | null): Promise<string | null> {
  if (!districtId) return null;
  const [row] = await db
    .select({ name: districts.name })
    .from(districts)
    .where(eq(districts.id, districtId))
    .limit(1);
  return row?.name ?? null;
}
