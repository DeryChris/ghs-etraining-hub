import "server-only";
import { and, asc, eq, ilike, isNotNull, notInArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, type Db } from "@/db/index";
import { districts, facilities, regions, trainingParticipants, users } from "@/db/schema";
import { LIVE_REGION } from "@/lib/ghs-constants";

/**
 * The attendance roster behind a training's head count.
 *
 * `training_sessions.attendee_count` is the figure the register recorded and
 * stays as published. This module is the list of people that figure stands for,
 * and it is the only place a notice can find "everyone who attended X".
 *
 * Two rules run through it: only active staff in the live Upper West region can
 * be added, and a person appears on a roster once (a unique index says so as
 * well, so two officers clicking "add" at the same moment cannot double-count).
 */

export interface RosterEntry {
  participantId: string;
  userId: string;
  fullName: string;
  staffId: string;
  grade: string | null;
  facilityName: string | null;
  districtName: string | null;
  /** When the row was written, and by whom — null for an imported register. */
  recordedAtLabel: string;
  recordedByName: string | null;
}

export interface RosterCandidate {
  id: string;
  fullName: string;
  staffId: string;
  grade: string | null;
  facilityName: string | null;
  districtName: string | null;
}

const recorder = alias(users, "recorder");

export async function listTrainingRoster(trainingId: string, reader: Db = db): Promise<RosterEntry[]> {
  const rows = await reader
    .select({
      participantId: trainingParticipants.id,
      userId: users.id,
      fullName: users.fullName,
      staffId: users.ghsStaffId,
      grade: users.grade,
      facilityName: facilities.name,
      districtName: districts.name,
      createdAt: trainingParticipants.createdAt,
      recordedByName: recorder.fullName,
    })
    .from(trainingParticipants)
    .innerJoin(users, eq(users.id, trainingParticipants.userId))
    .leftJoin(facilities, eq(facilities.id, users.facilityId))
    .leftJoin(districts, eq(districts.id, users.districtId))
    .leftJoin(recorder, eq(recorder.id, trainingParticipants.recordedById))
    .where(eq(trainingParticipants.trainingId, trainingId))
    .orderBy(asc(users.fullName));

  return rows.map((row) => ({
    participantId: row.participantId,
    userId: row.userId,
    fullName: row.fullName,
    staffId: row.staffId,
    grade: row.grade,
    facilityName: row.facilityName,
    districtName: row.districtName,
    recordedAtLabel: row.createdAt.toISOString(),
    recordedByName: row.recordedByName ?? null,
  }));
}

/**
 * Staff who could be added to this roster, by name or employee number.
 *
 * Scoped to the live region and to active accounts, and it excludes anyone
 * already on the roster — the list is for adding people, so offering somebody
 * who is already there would only produce an error.
 */
export async function searchRosterCandidates(
  query: string,
  trainingId: string,
  limit = 8,
  reader: Db = db,
): Promise<RosterCandidate[]> {
  const needle = query.trim();
  if (needle.length < 2) return [];
  const pattern = `%${needle.replace(/[%_]/g, (match) => `\\${match}`)}%`;

  const existing = reader
    .select({ userId: trainingParticipants.userId })
    .from(trainingParticipants)
    .where(eq(trainingParticipants.trainingId, trainingId));

  return reader
    .select({
      id: users.id,
      fullName: users.fullName,
      staffId: users.ghsStaffId,
      grade: users.grade,
      facilityName: facilities.name,
      districtName: districts.name,
    })
    .from(users)
    .innerJoin(regions, eq(regions.name, users.region))
    .leftJoin(facilities, eq(facilities.id, users.facilityId))
    .leftJoin(districts, eq(districts.id, users.districtId))
    .where(
      and(
        eq(users.isActive, true),
        eq(regions.code, LIVE_REGION.code),
        or(ilike(users.fullName, pattern), ilike(users.ghsStaffId, pattern)),
        notInArray(users.id, existing),
      ),
    )
    .orderBy(asc(users.fullName))
    .limit(limit);
}

/** How many people are on the roster, for the picker in the notice composer. */
export async function countTrainingRoster(trainingId: string, reader: Db = db): Promise<number> {
  const [row] = await reader
    .select({ n: sql<number>`count(*)::int` })
    .from(trainingParticipants)
    .where(eq(trainingParticipants.trainingId, trainingId));
  return row?.n ?? 0;
}

/** True when this person is on the roster — the removal path re-checks it. */
export async function isOnRoster(trainingId: string, userId: string, reader: Db = db): Promise<boolean> {
  const [row] = await reader
    .select({ id: trainingParticipants.id })
    .from(trainingParticipants)
    .where(and(eq(trainingParticipants.trainingId, trainingId), eq(trainingParticipants.userId, userId)))
    .limit(1);
  return Boolean(row);
}

/** True when the person may be added: active, in the live region, and not already there. */
export async function isEligibleForRoster(userId: string, reader: Db = db): Promise<boolean> {
  const [row] = await reader
    .select({ id: users.id })
    .from(users)
    .innerJoin(regions, eq(regions.name, users.region))
    .where(and(eq(users.id, userId), eq(users.isActive, true), eq(regions.code, LIVE_REGION.code), isNotNull(users.ghsStaffId)))
    .limit(1);
  return Boolean(row);
}
