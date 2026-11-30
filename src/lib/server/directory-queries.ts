import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db/index";
import {
  areaFacilitators,
  districts,
  facilities,
  fieldFacilitators,
  regions,
  subDistricts,
  users,
} from "@/db/schema";
import { LIVE_REGION } from "@/lib/ghs-constants";
import type { Role, StaffRole } from "@/lib/rbac/capabilities";
import { districtUserFilter, type DistrictScope } from "@/lib/server/district-scope";
import { escapeLike } from "@/lib/server/query-utils";

/*
 * The staff directory: the record of who may sign in and what they may do.
 * Authority comes from these rows, so this is the surface an administrator uses
 * to add a person, change a role or close an account — and every one of those
 * actions is audited in actions/users.ts.
 */

export const DIRECTORY_PAGE_SIZE = 25;

export type DirectoryStatus = "active" | "inactive";
export const DIRECTORY_ROLES: readonly Role[] = ["SYSTEM_ADMIN", "DISTRICT_HR", "FACILITATOR", "LEARNER"];

export interface DirectoryRow {
  id: string;
  staffId: string;
  fullName: string;
  /** Null for the staff whose payroll record carries no work address. */
  email: string | null;
  role: Role;
  region: string | null;
  directorate: string | null;
  grade: string | null;
  /** The district as spelled on the staff sheet. `districtId` is the boundary. */
  district: string | null;
  facility: string | null;
  /** The resolved posting (migration 0028). Null when the sheet's spelling matched no facility. */
  districtId: string | null;
  subDistrictId: string | null;
  facilityId: string | null;
  facilityName: string | null;
  districtName: string | null;
  isActive: boolean;
  isUnitHead: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export type DirectoryGroup = "staff" | "facilitators" | "unit-heads" | "admins";

export interface DirectoryFilters {
  /** Which slice of the directory the caller may see at all. */
  district?: DistrictScope;
  query: string;
  /** A role choice, so `UNIT_HEAD` means "facilitators carrying the duty". */
  role: StaffRole | null;
  status: DirectoryStatus | null;
  /** The four management lenses the Users tab is split into. */
  group?: DirectoryGroup | null;
  /**
   * Narrows within the caller's scope; it can never widen it. The district scope
   * filter is still applied underneath, so a district officer passing somebody
   * else's district gets nothing rather than a glimpse.
   */
  districtId?: string | null;
  /** A resolved facility (users.facility_id). Staff with no resolution do not match. */
  facilityId?: string | null;
  /** Account activity, which is not the same thing as account status. */
  signIn?: DirectorySignIn | null;
}

export type DirectorySignIn = "never" | "signed-in";

export interface DirectoryPage {
  items: DirectoryRow[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
}

/**
 * The four choices are exclusive: choosing Facilitator shows the facilitators
 * who do not sign off, and Unit head shows the ones who do. Anything else makes
 * the counts on the page lie.
 */
function roleFilter(role: StaffRole | null): SQL | undefined {
  if (!role) return undefined;
  if (role === "UNIT_HEAD") return and(eq(users.role, "FACILITATOR"), eq(users.isUnitHead, true));
  if (role === "FACILITATOR") return and(eq(users.role, "FACILITATOR"), eq(users.isUnitHead, false));
  return eq(users.role, role);
}

function filters(input: DirectoryFilters): SQL | undefined {
  const term = input.query.trim();
  const pattern = `%${escapeLike(term)}%`;
  return and(
    input.district ? districtUserFilter(input.district) : undefined,
    term
      ? or(ilike(users.fullName, pattern), ilike(users.email, pattern), ilike(users.ghsStaffId, pattern))
      : undefined,
    roleFilter(input.role),
    input.status ? eq(users.isActive, input.status === "active") : undefined,
    input.districtId ? eq(users.districtId, input.districtId) : undefined,
    input.facilityId ? eq(users.facilityId, input.facilityId) : undefined,
    input.signIn === "never"
      ? isNull(users.lastLoginAt)
      : input.signIn === "signed-in"
        ? isNotNull(users.lastLoginAt)
        : undefined,
    input.group === "admins"
      ? eq(users.role, "SYSTEM_ADMIN")
      : /* Plain staff: the role with no programme duty attached. */
        input.group === "staff"
        ? eq(users.role, "LEARNER")
        : input.group === "facilitators"
        ? and(eq(users.role, "FACILITATOR"), eq(users.isUnitHead, false))
        : input.group === "unit-heads"
          ? and(eq(users.role, "FACILITATOR"), eq(users.isUnitHead, true))
          : undefined,
  );
}

export async function listDirectory(input: DirectoryFilters & { page?: number }): Promise<DirectoryPage> {
  const where = filters(input);

  const [countRow] = await db.select({ n: count() }).from(users).where(where);
  const total = countRow?.n ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / DIRECTORY_PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.trunc(input.page ?? 1)), pageCount);

  const rows = await db
    .select({
      id: users.id,
      staffId: users.ghsStaffId,
      fullName: users.fullName,
      email: users.email,
      role: users.role,
      region: users.region,
      directorate: users.directorate,
      grade: users.grade,
      district: users.district,
      facility: users.facility,
      districtId: users.districtId,
      /*
       * The three posting ids, so the details overlay can open on the person's
       * current place instead of an empty form. The sub-district was the missing
       * one: without it the editor could show a district and a facility but not
       * the row in between, and an account created before the establishment
       * selects existed could never be fully re-linked.
       */
      subDistrictId: users.subDistrictId,
      facilityId: users.facilityId,
      facilityName: facilities.name,
      districtName: districts.name,
      isActive: users.isActive,
      isUnitHead: users.isUnitHead,
      lastLoginAt: users.lastLoginAt,
      createdAt: users.createdAt,
    })
    .from(users)
    /* Left joins: an unresolved posting is a blank, never a missing person. */
    .leftJoin(facilities, eq(facilities.id, users.facilityId))
    .leftJoin(districts, eq(districts.id, users.districtId))
    .where(where)
    .orderBy(desc(users.isActive), users.fullName)
    .limit(DIRECTORY_PAGE_SIZE)
    .offset((page - 1) * DIRECTORY_PAGE_SIZE);

  return { items: rows, total, page, pageCount, pageSize: DIRECTORY_PAGE_SIZE };
}

export interface DirectoryFilterOptions {
  districts: { id: string; name: string }[];
  facilities: { id: string; name: string; districtName: string | null; districtId: string; subDistrictId: string | null }[];
  subDistricts: { id: string; name: string; districtId: string }[];
}

/**
 * The choices the filter panel offers, already trimmed to the caller's scope.
 *
 * Facilities come from the establishment list and are matched through the
 * resolved posting, so a facility that nobody has been linked to still filters
 * correctly to nobody — the panel says so rather than hiding the choice.
 */
export async function getDirectoryFilterOptions(scope?: DistrictScope): Promise<DirectoryFilterOptions> {
  const [districtRows, facilityRows, subDistrictRows] = await Promise.all([
    db
      .select({ id: districts.id, name: districts.name })
      .from(districts)
      .innerJoin(regions, eq(regions.id, districts.regionId))
      .where(
        and(
          eq(regions.code, LIVE_REGION.code),
          scope?.scoped && scope.districtId ? eq(districts.id, scope.districtId) : undefined,
        ),
      )
      .orderBy(asc(districts.name)),
    db
      .select({
        id: facilities.id,
        name: facilities.name,
        districtName: districts.name,
        districtId: facilities.districtId,
        subDistrictId: facilities.subDistrictId,
      })
      .from(facilities)
      .innerJoin(districts, eq(districts.id, facilities.districtId))
      .innerJoin(regions, eq(regions.id, districts.regionId))
      .where(
        and(
          eq(regions.code, LIVE_REGION.code),
          eq(facilities.isActive, true),
          scope?.scoped && scope.districtId ? eq(facilities.districtId, scope.districtId) : undefined,
        ),
      )
      .orderBy(asc(districts.name), asc(facilities.name))
      .limit(600),
    db
      .select({ id: subDistricts.id, name: subDistricts.name, districtId: subDistricts.districtId })
      .from(subDistricts)
      .innerJoin(districts, eq(districts.id, subDistricts.districtId))
      .innerJoin(regions, eq(regions.id, districts.regionId))
      .where(
        and(
          eq(regions.code, LIVE_REGION.code),
          scope?.scoped && scope.districtId ? eq(subDistricts.districtId, scope.districtId) : undefined,
        ),
      )
      .orderBy(asc(districts.name), asc(subDistricts.name)),
  ]);

  return { districts: districtRows, facilities: facilityRows, subDistricts: subDistrictRows };
}

export interface DirectorySummary {
  total: number;
  active: number;
  learners: number;
  /** Facilitators who do not sign off the review queue. */
  facilitators: number;
  /** Facilitators who do. Stored as a duty, offered as a role. */
  unitHeads: number;
  admins: number;
  neverSignedIn: number;
  activeAdmins: number;
  /** District HR officers. Counted only within the caller's district. */
  hrOfficers: number;
}

export async function getDirectorySummary(scope?: DistrictScope): Promise<DirectorySummary> {
  const [row] = await db
    .select({
      total: count(),
      active: sql<number>`count(*) filter (where ${users.isActive})::int`,
      learners: sql<number>`count(*) filter (where ${users.role} = 'LEARNER' and ${users.isActive})::int`,
      facilitators: sql<number>`count(*) filter (where ${users.role} = 'FACILITATOR' and not ${users.isUnitHead} and ${users.isActive})::int`,
      unitHeads: sql<number>`count(*) filter (where ${users.role} = 'FACILITATOR' and ${users.isUnitHead} and ${users.isActive})::int`,
      admins: sql<number>`count(*) filter (where ${users.role} = 'SYSTEM_ADMIN' and ${users.isActive})::int`,
      neverSignedIn: sql<number>`count(*) filter (where ${users.lastLoginAt} is null and ${users.isActive})::int`,
      activeAdmins: sql<number>`count(*) filter (where ${users.role} = 'SYSTEM_ADMIN' and ${users.isActive})::int`,
      hrOfficers: sql<number>`count(*) filter (where ${users.role} = 'DISTRICT_HR' and ${users.isActive})::int`,
    })
    .from(users)
    .where(scope ? districtUserFilter(scope) : undefined);

  return (
    row ?? {
      total: 0,
      active: 0,
      learners: 0,
      facilitators: 0,
      unitHeads: 0,
      admins: 0,
      neverSignedIn: 0,
      activeAdmins: 0,
      hrOfficers: 0,
    }
  );
}


/**
 * The Programme Areas and Programme Fields each person on the page already
 * holds. Legacy IDs are returned as `fieldIds` for parent areas and `areaIds`
 * for child fields.
 *
 * One query per table for the whole page rather than per row: the Users table
 * shows twelve people at a time and two queries beat twenty-four.
 */
export async function listAccessGrants(
  userIds: string[],
): Promise<Map<string, { fieldIds: string[]; areaIds: string[] }>> {
  const grants = new Map<string, { fieldIds: string[]; areaIds: string[] }>();
  for (const id of userIds) grants.set(id, { fieldIds: [], areaIds: [] });
  if (userIds.length === 0) return grants;

  const [fields, areas] = await Promise.all([
    db
      .select({ userId: fieldFacilitators.userId, fieldId: fieldFacilitators.fieldId })
      .from(fieldFacilitators)
      .where(inArray(fieldFacilitators.userId, userIds)),
    db
      .select({ userId: areaFacilitators.userId, areaId: areaFacilitators.areaId })
      .from(areaFacilitators)
      .where(inArray(areaFacilitators.userId, userIds)),
  ]);

  for (const row of fields) grants.get(row.userId)?.fieldIds.push(row.fieldId);
  for (const row of areas) grants.get(row.userId)?.areaIds.push(row.areaId);
  return grants;
}
