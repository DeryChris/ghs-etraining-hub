"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/index";
import {
  areaFacilitators,
  districts,
  facilities,
  fieldFacilitators,
  regions,
  sessions,
  subDistricts,
  users,
} from "@/db/schema";
import { field } from "@/lib/schemas/authoring";
import { logAudit } from "@/lib/server/audit";
import { log } from "@/lib/server/logger";
import { checkCapability } from "@/lib/server/rbac";
import { districtName, districtScopeOf, NO_DISTRICT_MESSAGE } from "@/lib/server/district-scope";
import { canAssignRole, isDistrictScoped } from "@/lib/rbac/capabilities";
import { countWaitingFor } from "@/lib/server/review-scope";
import { notifyAccount } from "@/lib/server/notify";
import { LIVE_REGION } from "@/lib/ghs-constants";
import { canonicalStaffId, isValidStaffId, sameStaffId } from "@/lib/staff-id";
import { staffIdMatches } from "@/lib/server/staff-id-sql";
import { roleForStaffRole, staffRoleOf, STAFF_ROLE_VALUES } from "@/lib/rbac/capabilities";
import { postingEditDecision } from "@/lib/posting";
import { createPasswordResetToken, hashPassword } from "@/lib/server/auth";
import type { Session } from "@/lib/server/session";
import { randomBytes } from "node:crypto";

/*
 * Directory administration. Every action re-checks the capability on the server
 * and writes an audit entry in the same transaction as the change, because the
 * role on a row is what grants authority — editing it silently would be the most
 * damaging thing this application could do.
 *
 * Two invariants are enforced here rather than in the UI:
 *   · an administrator cannot change their own role or close their own account;
 *   · the last active administrator can never be demoted or deactivated.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface UserActionState {
  ok: boolean;
  message: string | null;
}

const REGIONS = [
  "Ahafo",
  "Ashanti",
  "Bono",
  "Bono East",
  "Central",
  "Eastern",
  "Greater Accra",
  "North East",
  "Northern",
  "Oti",
  "Savannah",
  "Upper East",
  "Upper West",
  "Volta",
  "Western",
  "Western North",
] as const;

const ROLE_VALUES = STAFF_ROLE_VALUES;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : null));

const createInput = z
  .object({
    /*
     * The payroll list prints employee numbers as plain digits (2681763), so the
     * field takes them that way. A prefixed GHS-000123 is still accepted and
     * reduced to its digits, because directories built before this change hold
     * the prefixed spelling and people copy whatever is on the paper in front of
     * them.
     */
    staffId: z
      .string()
      .trim()
      .refine(isValidStaffId, "Use the employee number as printed on the payroll list, e.g. 2681763.")
      .transform(canonicalStaffId),
    fullName: z.string().trim().min(3, "Enter the full name as it appears on the staff record.").max(120),
    email: z.string().trim().toLowerCase().email("Enter a work e-mail address.").max(200),
    role: z.enum(ROLE_VALUES),
    region: z.enum(REGIONS).optional().or(z.literal("").transform(() => undefined)),
    directorate: optionalText(120),
    grade: optionalText(80),
    facility: optionalText(160),
    phone: optionalText(40),
    /** Chosen from the establishment list; resolved and checked before the row is written. */
    districtId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
    subDistrictId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
    facilityId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  })
  .strict();

function trimmedOrNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Turn the three chosen ids into the rows they name, or say why they cannot be.
 *
 * Runs inside the action rather than the form, because a select is a suggestion
 * and a posted id is not proof: every row is read back, the region is checked and
 * the parts are checked against each other. The names written onto the staff
 * record come from these rows, so the free-text columns and the foreign keys can
 * never disagree.
 */
async function resolvePosting(input: {
  districtId: string | null;
  subDistrictId: string | null;
  facilityId: string | null;
  facilityName: string | null;
}): Promise<
  | { ok: true; districtId: string | null; districtName: string | null; subDistrictId: string | null; subDistrictName: string | null; facilityId: string | null; facilityName: string | null }
  | { ok: false; message: string }
> {
  if (!input.districtId && !input.subDistrictId && !input.facilityId) {
    /* No posting recorded: honest, and most payroll rows look like this. */
    return {
      ok: true,
      districtId: null,
      districtName: null,
      subDistrictId: null,
      subDistrictName: null,
      facilityId: null,
      facilityName: input.facilityName,
    };
  }

  if (!input.districtId) return { ok: false, message: "Choose the district first — a sub-district or facility belongs to one." };

  const [district] = await db
    .select({ id: districts.id, name: districts.name })
    .from(districts)
    .innerJoin(regions, eq(regions.id, districts.regionId))
    .where(and(eq(districts.id, input.districtId), eq(regions.code, LIVE_REGION.code)))
    .limit(1);
  if (!district) return { ok: false, message: "That district is not part of the Upper West service area." };

  let subDistrict: { id: string; name: string; districtId: string } | null = null;
  if (input.subDistrictId) {
    const [row] = await db
      .select({ id: subDistricts.id, name: subDistricts.name, districtId: subDistricts.districtId })
      .from(subDistricts)
      .where(eq(subDistricts.id, input.subDistrictId))
      .limit(1);
    if (!row) return { ok: false, message: "That sub-district is not in the establishment list." };
    if (row.districtId !== district.id) return { ok: false, message: "That sub-district belongs to a different district." };
    subDistrict = row;
  }

  let facility: { id: string; name: string; districtId: string; subDistrictId: string | null } | null = null;
  if (input.facilityId) {
    const [row] = await db
      .select({
        id: facilities.id,
        name: facilities.name,
        districtId: facilities.districtId,
        subDistrictId: facilities.subDistrictId,
      })
      .from(facilities)
      .where(eq(facilities.id, input.facilityId))
      .limit(1);
    if (!row) return { ok: false, message: "That facility is not in the establishment list." };
    if (row.districtId !== district.id) return { ok: false, message: "That facility is in a different district." };
    if (subDistrict && row.subDistrictId !== subDistrict.id)
      return { ok: false, message: "That facility is not inside the sub-district you chose." };
    facility = row;
  }

  return {
    ok: true,
    districtId: district.id,
    districtName: district.name,
    subDistrictId: subDistrict?.id ?? null,
    subDistrictName: subDistrict?.name ?? null,
    facilityId: facility?.id ?? null,
    facilityName: facility?.name ?? input.facilityName,
  };
}

/**
 * "There are N things waiting for you."
 *
 * Run after an appointment — a new unit head, a Programme Area/Field grant or a
 * role change — because a live queue is only useful if the person knows to look. Silent
 * when nothing is waiting: an empty notification is noise.
 */
async function announceWaiting(userId: string, actorId: string): Promise<void> {
  try {
    const [target] = await db
      .select({ role: users.role, isUnitHead: users.isUnitHead, fullName: users.fullName })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!target) return;

    const waiting = await countWaitingFor({
      id: userId,
      role: target.role,
      region: null,
      directorate: null,
      grade: null,
      unitHead: target.isUnitHead,
    });
    const total = waiting.trainings + waiting.materials;
    if (total === 0) return;

    await notifyAccount({
      userId,
      title: "The review queue is yours now",
      body: `${total} item${total === 1 ? " is" : "s are"} in your assigned programme scope and waiting for a decision — ${waiting.trainings} training${waiting.trainings === 1 ? "" : "s"} and ${waiting.materials} material${waiting.materials === 1 ? "" : "s"}.`,
      actorId,
      priority: "HIGH",
    });
  } catch (error) {
    log.warn({ event: "user.announce_waiting_failed", userId, error: String(error) });
  }
}

function roleChangeMessage(fullName: string, role: (typeof ROLE_VALUES)[number]): string {
  switch (role) {
    case "SYSTEM_ADMIN":
      return `${fullName} is now a system administrator.`;
    case "UNIT_HEAD":
      return `${fullName} is now a unit head: the review queue is on their dashboard.`;
    default:
      return `${fullName} is now a ${role.toLowerCase()}.`;
  }
}

const roleInput = z.object({ userId: z.string().uuid(), role: z.enum(ROLE_VALUES) }).strict();
const targetInput = z.object({ userId: z.string().uuid() }).strict();

function auditActor(session: { sub: string; role: string; name: string; staffId: string }) {
  return { sub: session.sub, role: session.role, name: session.name, staffId: session.staffId };
}

async function activeAdminCount(excludingId?: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(users)
    .where(
      and(
        eq(users.role, "SYSTEM_ADMIN"),
        eq(users.isActive, true),
        excludingId ? ne(users.id, excludingId) : undefined,
      ),
    );
  return row?.n ?? 0;
}


/**
 * The district boundary, applied to every action that names a person.
 *
 * Returns a refusal in the form the actions return, or null when the action may
 * proceed. Administrators pass straight through. A district HR may only touch
 * people inside their own district, and never an administrator's account: their
 * authority is over the establishment, not over the people who hold authority.
 *
 * Read from the database rather than the form: the caller supplies a user id, and
 * the district that id belongs to is not the caller's to assert.
 */
async function refusalForTarget(session: Session, targetId: string): Promise<string | null> {
  const scope = districtScopeOf(session);
  if (!scope.scoped) return null;
  if (!scope.districtId) return NO_DISTRICT_MESSAGE;

  const [target] = await db
    .select({ role: users.role, districtId: users.districtId })
    .from(users)
    .where(eq(users.id, targetId))
    .limit(1);
  if (!target) return "That person is no longer in the directory.";
  if (target.districtId !== scope.districtId) {
    return "That person is not in your district, so you cannot change their account.";
  }
  if (target.role === "SYSTEM_ADMIN" || target.role === "DISTRICT_HR") {
    return "Only a system administrator can change an administrator's account.";
  }
  return null;
}

export async function createUserAction(_previous: UserActionState, formData: FormData): Promise<UserActionState> {
  const parsed = createInput.safeParse({
    staffId: field(formData, "staffId"),
    fullName: field(formData, "fullName"),
    email: field(formData, "email"),
    role: field(formData, "role") ?? "LEARNER",
    region: field(formData, "region") ?? "",
    directorate: field(formData, "directorate"),
    grade: field(formData, "grade"),
    facility: field(formData, "facility"),
    phone: field(formData, "phone"),
    /*
     * The posting is chosen from the establishment list, so these are template
     * rows rather than typed names. They are validated below against the rows the
     * server reads; the free-text `facility` above stays for older callers and is
     * only used when no facility was chosen.
     */
    districtId: field(formData, "districtId"),
    subDistrictId: field(formData, "subDistrictId"),
    facilityId: field(formData, "facilityId"),
  });
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  }

  const guard = await checkCapability("user.create");
  if (!guard.ok) return { ok: false, message: guard.message };
  const { session } = guard;
  const input = parsed.data;

  if (!canAssignRole(session.role, input.role)) {
    return {
      ok: false,
      message: "You may create staff, facilitators and unit heads. Administrators are created by a system administrator.",
    };
  }

  /*
   * A district HR creates people for their own district, so the district is not a
   * field they fill in — it is the boundary they act inside. Taking it from the
   * form would let a typo (or a crafted request) file a new account in somebody
   * else's district, where they could then not be managed by anyone local.
   */
  const scope = districtScopeOf(session);
  if (scope.scoped && !scope.districtId) return { ok: false, message: NO_DISTRICT_MESSAGE };
  const forcedDistrictId = scope.scoped ? scope.districtId : null;
  const forcedDistrictName = scope.scoped ? await districtName(forcedDistrictId) : null;

  const duty = roleForStaffRole(input.role);

  /*
   * The posting: district, sub-district and facility, as rows.
   *
   * A district officer files people inside their own district, so the district is
   * theirs whatever the form said. For an administrator the choice is checked
   * against the live region, and the three parts are checked against each other —
   * a sub-district in another district, or a facility outside the chosen
   * sub-district, is a contradiction the browser is not allowed to settle.
   */
  const posting = await resolvePosting({
    districtId: forcedDistrictId ?? trimmedOrNull(input.districtId),
    subDistrictId: trimmedOrNull(input.subDistrictId),
    facilityId: trimmedOrNull(input.facilityId),
    facilityName: trimmedOrNull(input.facility),
  });
  if (!posting.ok) return { ok: false, message: posting.message };

  const [existing] = await db
    .select({ id: users.id, email: users.email, staffId: users.ghsStaffId })
    .from(users)
    .where(
      sql`lower(${users.email}) = ${input.email} or ${staffIdMatches(input.staffId)}`,
    )
    .limit(1);
  if (existing) {
    return {
      ok: false,
      message:
        existing.staffId && sameStaffId(existing.staffId, input.staffId)
          ? `Employee number ${input.staffId} is already in the directory.`
          : `${input.email} is already in the directory.`,
    };
  }

  try {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(users)
        .values({
          ghsStaffId: input.staffId,
          email: input.email,
          fullName: input.fullName,
          role: duty.role,
          isUnitHead: duty.unitHead,
          region: input.region ?? null,
          directorate: input.directorate,
          grade: input.grade,
          facility: posting.facilityName ?? input.facility,
          facilityId: posting.facilityId ?? undefined,
          subDistrict: posting.subDistrictName ?? undefined,
          subDistrictId: posting.subDistrictId ?? undefined,
          district: posting.districtName ?? forcedDistrictName ?? undefined,
          districtId: posting.districtId ?? forcedDistrictId ?? undefined,
          phone: input.phone,
          passwordHash: null, // No password set — must be set via reset link
        })
        .returning({ id: users.id });

      await logAudit(
        {
          actor: auditActor(session),
          action: "USER_CREATED",
          entity: "user",
          entityId: row.id,
          metadata: {
            staffId: input.staffId,
            role: duty.role,
            unitHead: duty.unitHead,
            region: input.region ?? null,
            districtId: posting.districtId,
            subDistrictId: posting.subDistrictId,
            facilityId: posting.facilityId,
          },
        },
        tx,
      );
    });
  } catch (error) {
    log.error({ event: "user.create_failed", err: String(error) });
    return { ok: false, message: "The directory record was not created. Try again in a moment." };
  }

  // No Supabase Auth — the person is in the directory but cannot sign in
  // until an administrator sends them a password reset link.
  revalidatePath("/users");
  log.info({ event: "user.created", actor: session.sub, role: duty.role, unitHead: duty.unitHead });

  return {
    ok: true,
    message: `${input.fullName} is in the directory. Send them a password reset link so they can sign in.`,
  };
}

export async function changeUserRoleAction(_previous: UserActionState, formData: FormData): Promise<UserActionState> {
  const parsed = roleInput.safeParse({ userId: field(formData, "userId"), role: field(formData, "role") });
  if (!parsed.success) return { ok: false, message: "Choose a role." };

  const guard = await checkCapability("user.assign_role");
  if (!guard.ok) return { ok: false, message: guard.message };
  const { session } = guard;

  if (parsed.data.userId === session.sub) {
    return { ok: false, message: "You cannot change your own role. Ask another administrator." };
  }

  if (!canAssignRole(session.role, parsed.data.role)) {
    return {
      ok: false,
      message: isDistrictScoped(session.role)
        ? "You may give staff, facilitator or unit head. Creating an administrator, or another District HR, is a system administrator's decision."
        : "Your role does not allow this action.",
    };
  }

  const districtRefusal = await refusalForTarget(session, parsed.data.userId);
  if (districtRefusal) return { ok: false, message: districtRefusal };

  const [target] = await db
    .select({ id: users.id, fullName: users.fullName, role: users.role, isUnitHead: users.isUnitHead })
    .from(users)
    .where(eq(users.id, parsed.data.userId))
    .limit(1);
  if (!target) return { ok: false, message: "That person is no longer in the directory." };

  const current = staffRoleOf({ role: target.role, unitHead: target.isUnitHead });
  if (current === parsed.data.role) return { ok: false, message: `${target.fullName} already has that role.` };
  const next = roleForStaffRole(parsed.data.role);

  if (target.role === "SYSTEM_ADMIN" && (await activeAdminCount(target.id)) === 0) {
    return { ok: false, message: "This is the last active administrator. Give someone else the role first." };
  }

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ role: next.role, isUnitHead: next.unitHead, updatedAt: new Date() })
        .where(eq(users.id, target.id));
      await logAudit(
        {
          actor: auditActor(session),
          action: "USER_ROLE_CHANGED",
          entity: "user",
          entityId: target.id,
          metadata: { from: current, to: parsed.data.role, role: next.role, unitHead: next.unitHead },
        },
        tx,
      );
    });
  } catch (error) {
    log.error({ event: "user.role_change_failed", err: String(error) });
    return { ok: false, message: "The role was not changed. Try again." };
  }

  revalidatePath("/users");
  revalidatePath("/insights");
  revalidatePath("/review");
  log.info({ event: "user.role_changed", actor: session.sub, target: target.id, to: parsed.data.role });

  /*
   * Promotion is retroactive on purpose: the queue is read live, so somebody
   * becoming a unit head sees everything already waiting in their fields. The
   * only thing a live query cannot do is tell them, so this does.
   */
  if (next.unitHead) await announceWaiting(target.id, session.sub);

  return { ok: true, message: roleChangeMessage(target.fullName, parsed.data.role) };
}

export async function setUserActiveAction(_previous: UserActionState, formData: FormData): Promise<UserActionState> {
  const parsed = targetInput.extend({ active: z.enum(["true", "false"]) }).safeParse({
    userId: field(formData, "userId"),
    active: field(formData, "active"),
  });
  if (!parsed.success) return { ok: false, message: "Nothing to change." };

  const activate = parsed.data.active === "true";
  const guard = await checkCapability(activate ? "user.reactivate" : "user.deactivate");
  if (!guard.ok) return { ok: false, message: guard.message };
  const { session } = guard;

  if (parsed.data.userId === session.sub) {
    return { ok: false, message: "You cannot close your own account." };
  }

  const districtRefusal = await refusalForTarget(session, parsed.data.userId);
  if (districtRefusal) return { ok: false, message: districtRefusal };

  const [target] = await db
    .select({ id: users.id, fullName: users.fullName, role: users.role, isActive: users.isActive })
    .from(users)
    .where(eq(users.id, parsed.data.userId))
    .limit(1);
  if (!target) return { ok: false, message: "That person is no longer in the directory." };
  if (target.isActive === activate) {
    return { ok: false, message: `${target.fullName} is already ${activate ? "active" : "deactivated"}.` };
  }
  if (!activate && target.role === "SYSTEM_ADMIN" && (await activeAdminCount(target.id)) === 0) {
    return { ok: false, message: "This is the last active administrator. Make someone else an administrator first." };
  }

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ isActive: activate, deactivatedAt: activate ? null : new Date(), updatedAt: new Date() })
        .where(eq(users.id, target.id));
      await logAudit(
        {
          actor: auditActor(session),
          action: activate ? "USER_REACTIVATED" : "USER_DEACTIVATED",
          entity: "user",
          entityId: target.id,
          metadata: { role: target.role },
        },
        tx,
      );
    });
  } catch (error) {
    log.error({ event: "user.active_change_failed", err: String(error) });
    return { ok: false, message: "The account was not changed. Try again." };
  }

  revalidatePath("/users");
  revalidatePath("/insights");
  return {
    ok: true,
    message: activate
      ? `${target.fullName} can sign in again. Their record and audit history are unchanged.`
      : `${target.fullName} is deactivated. Their record stays in the audit trail; nothing is deleted.`,
  };
}

/** Re-sends the "set your password" link. It never reveals a password. */
export async function sendPasswordResetAction(_previous: UserActionState, formData: FormData): Promise<UserActionState> {
  const parsed = targetInput.safeParse({ userId: field(formData, "userId") });
  if (!parsed.success) return { ok: false, message: "Choose a person." };

  const guard = await checkCapability("user.reset_password");
  if (!guard.ok) return { ok: false, message: guard.message };
  const { session } = guard;

  const districtRefusal = await refusalForTarget(session, parsed.data.userId);
  if (districtRefusal) return { ok: false, message: districtRefusal };

  const [target] = await db
    .select({ id: users.id, fullName: users.fullName, email: users.email, isActive: users.isActive })
    .from(users)
    .where(eq(users.id, parsed.data.userId))
    .limit(1);
  if (!target) return { ok: false, message: "That person is no longer in the directory." };
  if (!target.isActive) return { ok: false, message: "Reactivate the account before sending a reset link." };

  if (!target.email) {
    return { ok: false, message: "That account has no e-mail on file. Reset the password instead — it hands over a new one directly." };
  }
  const result = await createPasswordResetToken(target.email);

  await logAudit({
    actor: auditActor(session),
    action: "USER_PASSWORD_RESET_REQUESTED",
    entity: "user",
    entityId: target.id,
  });

  if (!result.ok) {
    log.error({ event: "user.reset_mail_failed", err: result.message });
    return { ok: false, message: "The reset link was not created. Try again in a few minutes." };
  }

  // Log the reset token for the administrator to deliver (since no SMTP is configured)
  log.info({ event: "user.reset_token", actor: session.sub, target: target.id, token: result.token });

  return {
    ok: true,
    message: `Reset token for ${target.email}: ${result.token}. Share this securely with the user.`,
  };
}

/* ── Password: set a temporary one and show it to the administrator ───────────
 * No mail provider exists in this pilot, so "send the new details" means the
 * administrator reads them off the screen and hands them over. The plaintext is
 * returned once, never stored, and never written to the log.
 */

const PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#%*";

function temporaryPassword(length = 14): string {
  const bytes = randomBytes(length);
  let value = "";
  for (let index = 0; index < length; index += 1) value += PASSWORD_ALPHABET[bytes[index] % PASSWORD_ALPHABET.length];
  return value;
}

export interface CredentialState extends UserActionState {
  /** Shown once, to be copied by the administrator. Never persisted or logged. */
  credentials?: { email: string; fullName: string; password: string };
}

export async function resetUserPasswordAction(
  _previous: CredentialState,
  formData: FormData,
): Promise<CredentialState> {
  const parsed = targetInput.safeParse({ userId: field(formData, "userId") });
  if (!parsed.success) return { ok: false, message: "Choose a person." };

  const guard = await checkCapability("user.reset_password");
  if (!guard.ok) return { ok: false, message: guard.message };
  const { session } = guard;

  const districtRefusal = await refusalForTarget(session, parsed.data.userId);
  if (districtRefusal) return { ok: false, message: districtRefusal };

  const [target] = await db
    .select({ id: users.id, fullName: users.fullName, email: users.email, isActive: users.isActive })
    .from(users)
    .where(eq(users.id, parsed.data.userId))
    .limit(1);
  if (!target) return { ok: false, message: "That person is no longer in the directory." };
  if (!target.isActive) return { ok: false, message: "Reactivate the account before resetting its password." };

  const password = temporaryPassword();
  try {
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        // A reset also clears the lockout: the reason somebody needs a new
        // password is usually that they were locked out of the old one.
        .set({
          passwordHash: await hashPassword(password),
          passwordResetToken: null,
          passwordResetExpiresAt: null,
          failedLoginCount: 0,
          lockedUntil: null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, target.id));

      await tx
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(sessions.userId, target.id), isNull(sessions.revokedAt)));

      await logAudit(
        {
          actor: auditActor(session),
          action: "USER_PASSWORD_RESET",
          entity: "user",
          entityId: target.id,
          metadata: { fullName: target.fullName },
        },
        tx,
      );
    });
  } catch (error) {
    log.error({ event: "user.password_reset_failed", userId: target.id, err: String(error) });
    return { ok: false, message: "The password was not changed. Try again." };
  }

  revalidatePath("/users");
  return {
    ok: true,
    message: `New password for ${target.fullName}. Copy it now — it is not shown again.`,
    credentials: { email: target.email ?? "", fullName: target.fullName, password },
  };
}

/* ── Details ───────────────────────────────────────────────────────────────── */

const optionalId = z.string().uuid().optional().or(z.literal("").transform(() => undefined));

const detailsInput = z
  .object({
    userId: z.string().uuid(),
    fullName: z.string().trim().min(3, "Enter the full name.").max(120),
    // Optional: staff without a work address sign in with their employee number.
    email: z.union([z.string().trim().toLowerCase().email("Enter a valid e-mail address."), z.literal("")]),
    phone: z.string().trim().max(32).optional().or(z.literal("")),
    grade: z.string().trim().max(80).optional().or(z.literal("")),
    /*
     * The posting is chosen, not typed. The free-text `facility` and `region`
     * columns this form used to write are exactly what left accounts holding a
     * place no filter could resolve: a district named one way here and another
     * way on the establishment list. The ids are resolved against the rows and
     * the names are written from those rows, so the two cannot disagree.
     */
    districtId: optionalId,
    subDistrictId: optionalId,
    facilityId: optionalId,
  })
  .strict();

export async function updateUserDetailsAction(
  _previous: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const parsed = detailsInput.safeParse({
    userId: field(formData, "userId"),
    fullName: field(formData, "fullName"),
    email: field(formData, "email"),
    phone: field(formData, "phone"),
    grade: field(formData, "grade"),
    districtId: field(formData, "districtId"),
    subDistrictId: field(formData, "subDistrictId"),
    facilityId: field(formData, "facilityId"),
  });
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  }

  const guard = await checkCapability("user.create");
  if (!guard.ok) return { ok: false, message: guard.message };
  const { session } = guard;

  const districtRefusal = await refusalForTarget(session, parsed.data.userId);
  if (districtRefusal) return { ok: false, message: districtRefusal };

  const [target] = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      region: users.region,
      districtId: users.districtId,
      subDistrictId: users.subDistrictId,
      facilityId: users.facilityId,
    })
    .from(users)
    .where(eq(users.id, parsed.data.userId))
    .limit(1);
  if (!target) return { ok: false, message: "That person is no longer in the directory." };

  /*
   * A district officer files people in their own district. Their form shows the
   * district fixed, and the server holds that boundary whether or not the form
   * did: a posted district that is not theirs is refused rather than silently
   * overridden, so nobody wonders where the person went.
   */
  const scope = districtScopeOf(session);
  if (scope.scoped && !scope.districtId) return { ok: false, message: NO_DISTRICT_MESSAGE };
  const chosenDistrictId = parsed.data.districtId ?? null;
  if (scope.scoped && chosenDistrictId && chosenDistrictId !== scope.districtId) {
    return { ok: false, message: "That district is not yours, so you cannot post somebody there." };
  }

  const posting = await resolvePosting({
    districtId: scope.scoped ? scope.districtId : chosenDistrictId,
    subDistrictId: parsed.data.subDistrictId ?? null,
    facilityId: parsed.data.facilityId ?? null,
    facilityName: null,
  });
  if (!posting.ok) return { ok: false, message: posting.message };

  /*
   * Saving the rest of the record must not quietly erase a posting the form did
   * not touch: an account whose place came from the payroll sheet has free text
   * and no id, and that text is the only clue back to the facility row. The rule
   * lives in `postingEditDecision`, where it is tested.
   */
  const { write: writesPosting } = postingEditDecision(
    { districtId: target.districtId, subDistrictId: target.subDistrictId, facilityId: target.facilityId },
    { districtId: posting.districtId, subDistrictId: posting.subDistrictId, facilityId: posting.facilityId },
  );

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          fullName: parsed.data.fullName,
          email: parsed.data.email || null,
          phone: parsed.data.phone || null,
          grade: parsed.data.grade || null,
          updatedAt: new Date(),
          ...(writesPosting
            ? {
                districtId: posting.districtId,
                district: posting.districtName,
                subDistrictId: posting.subDistrictId,
                subDistrict: posting.subDistrictName,
                facilityId: posting.facilityId,
                facility: posting.facilityName,
                // The region is a fact of the district, not a second opinion.
                region: posting.districtId ? LIVE_REGION.name : target.region,
              }
            : {}),
        })
        .where(eq(users.id, target.id));
      await logAudit(
        {
          actor: auditActor(session),
          action: "USER_DETAILS_UPDATED",
          entity: "user",
          entityId: target.id,
          metadata: {
            from: target.email,
            to: parsed.data.email || null,
            ...(writesPosting
              ? {
                  posting: {
                    from: { districtId: target.districtId, subDistrictId: target.subDistrictId, facilityId: target.facilityId },
                    to: { districtId: posting.districtId, subDistrictId: posting.subDistrictId, facilityId: posting.facilityId },
                  },
                }
              : {}),
          },
        },
        tx,
      );
    });
  } catch (error) {
    const duplicate = String(error).includes("users_email_unique") || String(error).includes("duplicate key");
    log.error({ event: "user.details_failed", userId: target.id, err: String(error) });
    return { ok: false, message: duplicate ? "Another account already uses that e-mail address." : "The details were not saved." };
  }

  revalidatePath("/users");
  return { ok: true, message: `Details saved for ${parsed.data.fullName}.` };
}

/* ── Access: Programme Areas and Programme Fields ────────────────────────────
 * Legacy names: fieldIds point to parent Programme Areas; areaIds point to
 * child Programme Fields. Replaces the whole grant set in one transaction. A
 * Programme Area grant covers every child Programme Field, including later
 * additions; a Programme Field grant covers only that field.
 */

export async function setUserAccessAction(
  _previous: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const userId = field(formData, "userId");
  if (!userId) return { ok: false, message: "Choose a person." };

  const guard = await checkCapability("area.assign_facilitator");
  if (!guard.ok) return { ok: false, message: guard.message };
  const { session } = guard;

  const fieldIds = formData.getAll("fieldId").filter((value): value is string => typeof value === "string" && UUID_RE.test(value));
  const areaIds = formData.getAll("areaId").filter((value): value is string => typeof value === "string" && UUID_RE.test(value));

  const [target] = await db
    .select({ id: users.id, fullName: users.fullName, role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!target) return { ok: false, message: "That person is no longer in the directory." };
  if (target.role === "LEARNER") {
    return {
      ok: false,
      message: `${target.fullName} has the Staff role. Make them a facilitator first, then assign Programme Areas or Programme Fields.`,
    };
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(fieldFacilitators).where(eq(fieldFacilitators.userId, userId));
      await tx.delete(areaFacilitators).where(eq(areaFacilitators.userId, userId));

      if (fieldIds.length > 0) {
        await tx.insert(fieldFacilitators).values(fieldIds.map((fieldId) => ({ fieldId, userId })));
      }
      if (areaIds.length > 0) {
        await tx.insert(areaFacilitators).values(areaIds.map((areaId) => ({ areaId, userId })));
      }

      await logAudit(
        {
          actor: auditActor(session),
          action: "USER_ACCESS_UPDATED",
          entity: "user",
          entityId: userId,
          metadata: { fields: fieldIds.length, areas: areaIds.length },
        },
        tx,
      );
    });
  } catch (error) {
    log.error({ event: "user.access_failed", userId, err: String(error) });
    return { ok: false, message: "Those assignments were not saved. Try again." };
  }

  revalidatePath("/users");
  revalidatePath("/review");

  const [after] = await db
    .select({ role: users.role, isUnitHead: users.isUnitHead })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (after?.isUnitHead || after?.role === "SYSTEM_ADMIN") await announceWaiting(userId, session.sub);

  const summary = [
    fieldIds.length ? `${fieldIds.length} Programme Area${fieldIds.length === 1 ? "" : "s"}` : null,
    areaIds.length ? `${areaIds.length} Programme Field${areaIds.length === 1 ? "" : "s"}` : null,
  ]
    .filter(Boolean)
    .join(" and ");
  return {
    ok: true,
    message: summary ? `${target.fullName} now covers ${summary}.` : `${target.fullName} has no programme access.`,
  };
}
