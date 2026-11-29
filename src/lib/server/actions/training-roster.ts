"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/index";
import { trainingParticipants, trainingSessions } from "@/db/schema";
import { logAudit } from "@/lib/server/audit";
import { log } from "@/lib/server/logger";
import { canWorkOnTraining } from "@/lib/server/programme-scope";
import { checkCapability } from "@/lib/server/rbac";
import { field } from "@/lib/schemas/authoring";
import { isEligibleForRoster, isOnRoster, searchRosterCandidates, type RosterCandidate } from "@/lib/server/training-roster";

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
