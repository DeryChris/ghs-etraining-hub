"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db/index";
import { regions, trainingParticipants, trainingSessions, users } from "@/db/schema";
import { logAudit } from "@/lib/server/audit";
import { log } from "@/lib/server/logger";
import { canWorkOnTraining } from "@/lib/server/programme-scope";
import { checkCapability } from "@/lib/server/rbac";
import { field } from "@/lib/schemas/authoring";
import { isEligibleForRoster, isOnRoster, searchRosterCandidates, type RosterCandidate } from "@/lib/server/training-roster";
import { describeParsedStaffIds, parseStaffIdList } from "@/lib/roster-import";
import { LIVE_REGION } from "@/lib/ghs-constants";

/*
 * Recording who attended a training.
 *
 * The roster is what makes "everyone who attended X" an addressable audience, so
 * both writes re-check the same two things: the person may change this training
 * (administrator, or a facilitator whose programme grants cover it), and the
 * staff member being added is an active member of staff in the live region.
 * A district officer runs accounts, not attendance records, and is refused.
 */

export interface RosterActionState {
  ok: boolean;
  message: string | null;
}

export interface RosterSearchResult {
  ok: boolean;
  items: RosterCandidate[];
  message: string | null;
}

const ROSTER_MESSAGE = "Only the facilitator who ran this training, or an administrator, can change the attendance roster.";

export async function addTrainingParticipantAction(
  _previous: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const trainingId = field(formData, "trainingId");
  const userId = field(formData, "userId");
  if (!trainingId || !userId) return { ok: false, message: "Choose a member of staff to add." };

  const guard = await checkCapability("training.manage");
  if (!guard.ok) return { ok: false, message: guard.message };
  if (!(await canWorkOnTraining(guard.session, trainingId))) return { ok: false, message: ROSTER_MESSAGE };

  const [training] = await db
    .select({ id: trainingSessions.id, reviewState: trainingSessions.reviewState })
    .from(trainingSessions)
    .where(eq(trainingSessions.id, trainingId))
    .limit(1);
  if (!training) return { ok: false, message: "That training no longer exists." };

  if (!(await isEligibleForRoster(userId)))
    return { ok: false, message: "That person is not an active member of staff in the Upper West service area." };

  if (await isOnRoster(trainingId, userId)) return { ok: true, message: "Already on this roster." };

  try {
    await db.insert(trainingParticipants).values({ trainingId, userId, recordedById: guard.session.sub });
  } catch (error) {
    /* The unique index is the arbiter if two officers add the same person at once. */
    log.error({ event: "training.roster_add_failed", trainingId, userId, err: String(error) });
    return { ok: false, message: "The attendance record was not saved. Reload the roster and try again." };
  }

  await logAudit({
    actor: {
      sub: guard.session.sub,
      role: guard.session.role,
      name: guard.session.name,
      staffId: guard.session.staffId,
    },
    action: "TRAINING_PARTICIPANT_ADDED",
    entity: "training",
    entityId: trainingId,
    metadata: { userId },
  });

  revalidatePath(`/trainings/${trainingId}`);
  return { ok: true, message: "Added to the attendance roster." };
}

/**
 * Add a whole register at once: a pasted column of employee numbers, or the
 * checkboxes in the search results.
 *
 * The paste is parsed before anything is looked up, so rubbish in the column
 * never becomes a lookup. What comes back is an account of the paste rather than
 * a bare "saved": how many were added, how many were already there, and the
 * numbers that are not on the active Upper West directory — because a register
 * with three names missing is a register somebody has to fix today.
 */
export async function bulkAddTrainingParticipantsAction(
  _previous: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const trainingId = field(formData, "trainingId");
  if (!trainingId) return { ok: false, message: "That training could not be found." };

  const guard = await checkCapability("training.manage");
  if (!guard.ok) return { ok: false, message: guard.message };
  if (!(await canWorkOnTraining(guard.session, trainingId))) return { ok: false, message: ROSTER_MESSAGE };

  const pasted = parseStaffIdList(String(formData.get("staffIds") ?? ""));
  const ticked = String(formData.get("userIds") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0);

  if (pasted.ids.length === 0 && ticked.length === 0) {
    return { ok: false, message: "Paste at least one employee number, or tick somebody in the list." };
  }

  const [training] = await db
    .select({ id: trainingSessions.id })
    .from(trainingSessions)
    .where(eq(trainingSessions.id, trainingId))
    .limit(1);
  if (!training) return { ok: false, message: "That training no longer exists." };

  const matched = await db
    .select({ id: users.id, staffId: users.ghsStaffId })
    .from(users)
    .innerJoin(regions, eq(regions.name, users.region))
    .where(
      and(
        eq(users.isActive, true),
        eq(regions.code, LIVE_REGION.code),
        pasted.ids.length > 0
          ? inArray(users.ghsStaffId, pasted.ids)
          : inArray(users.id, ticked),
      ),
    );

  if (matched.length === 0) {
    const note = describeParsedStaffIds(pasted);
    return {
      ok: false,
      message: `None of those employee numbers is an active member of staff in the Upper West service area.${note ? ` (${note})` : ""}`,
    };
  }

  const alreadyOnRoster = await db
    .select({ userId: trainingParticipants.userId })
    .from(trainingParticipants)
    .where(eq(trainingParticipants.trainingId, trainingId));
  const onRoster = new Set(alreadyOnRoster.map((row) => row.userId));
  const fresh = matched.filter((row) => !onRoster.has(row.id));

  if (fresh.length > 0) {
    try {
      await db
        .insert(trainingParticipants)
        .values(fresh.map((row) => ({ trainingId, userId: row.id, recordedById: guard.session.sub })))
        /* Two officers adding the same person at the same moment is not an error. */
        .onConflictDoNothing();
    } catch (error) {
      log.error({ event: "training.roster_bulk_add_failed", trainingId, err: String(error) });
      return { ok: false, message: "Those attendance records were not saved. Reload the roster and try again." };
    }

    await logAudit({
      actor: {
        sub: guard.session.sub,
        role: guard.session.role,
        name: guard.session.name,
        staffId: guard.session.staffId,
      },
      action: "TRAINING_PARTICIPANTS_ADDED",
      entity: "training",
      entityId: trainingId,
      metadata: { count: fresh.length, pasted: pasted.ids.length, ticked: ticked.length },
    });
    revalidatePath(`/trainings/${trainingId}`);
  }

  const matchedIds = new Set(matched.map((row) => row.staffId));
  const unknown = pasted.ids.filter((id) => !matchedIds.has(id));
  const parts = [
    fresh.length > 0 ? `${fresh.length} added to the roster` : "Nobody new was added",
    matched.length - fresh.length > 0 ? `${matched.length - fresh.length} already on it` : null,
    unknown.length > 0 ? `${unknown.length} not found (${unknown.slice(0, 4).join(", ")}${unknown.length > 4 ? "…" : ""})` : null,
    describeParsedStaffIds(pasted),
  ].filter((part): part is string => Boolean(part));

  return { ok: true, message: `${parts.join(" · ")}.` };
}

export async function removeTrainingParticipantAction(formData: FormData): Promise<void> {
  const trainingId = field(formData, "trainingId");
  const userId = field(formData, "userId");
  if (!trainingId || !userId) redirect("/trainings?error=That+attendance+record+could+not+be+found");

  const guard = await checkCapability("training.manage");
  if (!guard.ok) redirect(`/trainings/${trainingId}?error=${encodeURIComponent(guard.message)}`);
  if (!(await canWorkOnTraining(guard.session, trainingId)))
    redirect(`/trainings/${trainingId}?error=${encodeURIComponent(ROSTER_MESSAGE)}`);

  await db
    .delete(trainingParticipants)
    .where(and(eq(trainingParticipants.trainingId, trainingId), eq(trainingParticipants.userId, userId)));

  await logAudit({
    actor: {
      sub: guard.session.sub,
      role: guard.session.role,
      name: guard.session.name,
      staffId: guard.session.staffId,
    },
    action: "TRAINING_PARTICIPANT_REMOVED",
    entity: "training",
    entityId: trainingId,
    metadata: { userId },
  });

  revalidatePath(`/trainings/${trainingId}`);
  redirect(`/trainings/${trainingId}#attendance`);
}

/** Remove several people at once, from the ticked rows in the roster. */
export async function removeTrainingParticipantsAction(formData: FormData): Promise<void> {
  const trainingId = field(formData, "trainingId");
  const userIds = String(formData.get("userIds") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  if (!trainingId || userIds.length === 0) redirect("/trainings?error=Nothing+was+selected");

  const guard = await checkCapability("training.manage");
  if (!guard.ok) redirect(`/trainings/${trainingId}?error=${encodeURIComponent(guard.message)}`);
  if (!(await canWorkOnTraining(guard.session, trainingId)))
    redirect(`/trainings/${trainingId}?error=${encodeURIComponent(ROSTER_MESSAGE)}`);

  await db
    .delete(trainingParticipants)
    .where(and(eq(trainingParticipants.trainingId, trainingId), inArray(trainingParticipants.userId, userIds)));

  await logAudit({
    actor: {
      sub: guard.session.sub,
      role: guard.session.role,
      name: guard.session.name,
      staffId: guard.session.staffId,
    },
    action: "TRAINING_PARTICIPANTS_REMOVED",
    entity: "training",
    entityId: trainingId,
    metadata: { count: userIds.length },
  });

  revalidatePath(`/trainings/${trainingId}`);
  redirect(`/trainings/${trainingId}#attendance`);
}

/**
 * Search for somebody to add.
 *
 * Returns a name, employee number and posting — enough to tell two people with
 * the same name apart, and nothing that is not already on the staff directory.
 */
export async function searchRosterCandidatesAction(
  trainingId: string,
  query: string,
): Promise<RosterSearchResult> {
  const guard = await checkCapability("training.manage");
  if (!guard.ok) return { ok: false, items: [], message: guard.message };
  if (!(await canWorkOnTraining(guard.session, trainingId)))
    return { ok: false, items: [], message: ROSTER_MESSAGE };

  const items = await searchRosterCandidates(query.slice(0, 80), trainingId);
  return { ok: true, items, message: null };
}
