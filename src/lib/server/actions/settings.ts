"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/index";
import { maintenanceBanner, notifications, systemSettings, userPreferences } from "@/db/schema";
import { log } from "@/lib/server/logger";
import { logAudit } from "@/lib/server/audit";
import { notifyMaintenanceBanner } from "@/lib/server/notify";
import { requireRole, requireSession } from "@/lib/server/rbac";
import { bannerTime, bannerWindowProblem } from "@/lib/maintenance-banner";
import {
  SUPPORT_EMAIL_KEY,
  SUPPORT_PHONE_KEY,
  getMaintenanceBanner,
  getSupportContacts,
} from "@/lib/server/settings-queries";
import {
  appearanceSchema,
  maintenanceBannerSchema,
  notificationPrefsFromForm,
  supportContactsSchema,
} from "@/lib/schemas/settings";

export interface SettingsState {
  error: string | null;
  done?: boolean;
}

/**
 * Withdraw the notice a banner raised, inside the caller's transaction.
 *
 * A service warning that has been taken down must stop being listed: leaving it
 * in the feed asks people to plan around a window that is no longer happening.
 * The row is withdrawn, never deleted — the same rule as every other notice, so
 * the audit trail still shows what people were told. Already-withdrawn (or
 * missing) ids are a no-op rather than an error.
 */
async function withdrawBannerNotice(
  tx: Pick<typeof db, "update">,
  notificationId: string | null,
  actorId: string,
) {
  if (!notificationId) return;
  await tx
    .update(notifications)
    .set({ withdrawnAt: new Date(), withdrawnById: actorId })
    .where(and(eq(notifications.id, notificationId), isNull(notifications.withdrawnAt)));
}

function auditActor(session: { sub: string; role: string; name: string; staffId: string }) {
  return { sub: session.sub, role: session.role, name: session.name, staffId: session.staffId };
}

/**
 * The one global setting an administrator can change today.
 *
 * Both values are written in one transaction with the audit entry that records
 * what they were before, so "who changed the support address, and to what" is
 * answerable from the trail rather than from memory.
 */
export async function saveSupportContactsAction(
  _previous: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const session = await requireRole(["SYSTEM_ADMIN"]);

  const parsed = supportContactsSchema.safeParse({
    supportEmail: String(formData.get("supportEmail") ?? ""),
    supportPhone: String(formData.get("supportPhone") ?? ""),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the two fields and try again." };
  }

  const before = await getSupportContacts();
  try {
    await db.transaction(async (tx) => {
      for (const [key, value] of [
        [SUPPORT_EMAIL_KEY, parsed.data.supportEmail],
        [SUPPORT_PHONE_KEY, parsed.data.supportPhone],
      ] as const) {
        await tx
          .insert(systemSettings)
          .values({ key, value, updatedBy: session.sub })
          .onConflictDoUpdate({
            target: systemSettings.key,
            set: { value, updatedBy: session.sub, updatedAt: new Date() },
          });
      }

      await logAudit(
        {
          actor: auditActor(session),
          action: "SUPPORT_CONTACTS_UPDATED",
          entity: "system_settings",
          entityId: "support",
          metadata: {
            emailFrom: before.email,
            emailTo: parsed.data.supportEmail || null,
            phoneFrom: before.phone,
            phoneTo: parsed.data.supportPhone || null,
          },
        },
        tx,
      );
    });
  } catch (error) {
    log.error({ event: "settings.support_contacts_failed", error });
    return { error: "The support contacts were not saved. Try again in a moment." };
  }

  revalidatePath("/settings");
  return { error: null, done: true };
}

/**
 * Appearance is personal, so it needs no capability check beyond being signed in
 * and no audit entry: what colour one person's screen is has no institutional
 * consequence.
 */
export async function saveAppearanceAction(
  _previous: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const session = await requireSession();

  const parsed = appearanceSchema.safeParse({
    theme: formData.get("theme"),
    density: formData.get("density"),
    textSize: formData.get("textSize"),
    motion: formData.get("motion"),
  });
  if (!parsed.success) return { error: "Choose one option in each group, then save." };

  try {
    await db
      .insert(userPreferences)
      .values({ userId: session.id, ...parsed.data })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: { ...parsed.data, updatedAt: new Date() },
      });
  } catch (error) {
    log.error({ event: "settings.appearance_failed", error });
    return { error: "Your appearance settings were not saved. Try again." };
  }

  revalidatePath("/settings");
  return { error: null, done: true };
}

/** Which notification categories a person wants to see. Also personal. */
export async function saveNotificationPreferencesAction(
  _previous: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const session = await requireSession();
  const prefs = notificationPrefsFromForm(formData);

  try {
    await db
      .insert(userPreferences)
      .values({ userId: session.id, notificationPrefs: prefs })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: { notificationPrefs: prefs, updatedAt: new Date() },
      });
  } catch (error) {
    log.error({ event: "settings.notification_prefs_failed", error });
    return { error: "Your notification preferences were not saved. Try again." };
  }

  revalidatePath("/settings");
  revalidatePath("/notifications");
  return { error: null, done: true };
}

/** Used by the appearance form to find its own row after a save. */
export async function currentAppearance(userId: string) {
  const [row] = await db
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);
  return row ?? null;
}

/**
 * Put the maintenance banner up, or change the one that is up.
 *
 * One row, always: the partial unique index allows a single active banner, so
 * saving deactivates whatever was live and writes the new one inside the same
 * transaction as the audit entry. The entry records the sentence, the level and
 * the window — that is the record of what people were told and when.
 */
export async function saveMaintenanceBannerAction(
  _previous: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const session = await requireRole(["SYSTEM_ADMIN"]);

  const parsed = maintenanceBannerSchema.safeParse({
    message: String(formData.get("message") ?? ""),
    level: String(formData.get("level") ?? ""),
    startsAt: String(formData.get("startsAt") ?? ""),
    endsAt: String(formData.get("endsAt") ?? ""),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the message and the times, then try again." };
  }

  const startsAt = bannerTime(parsed.data.startsAt) ?? new Date();
  const endsAt = parsed.data.endsAt ? bannerTime(parsed.data.endsAt) : null;
  const problem = bannerWindowProblem(startsAt, endsAt);
  if (problem) return { error: problem };

  const before = await getMaintenanceBanner();
  let bannerId: string | null = null;
  try {
    await db.transaction(async (tx) => {
      await tx.update(maintenanceBanner).set({ isActive: false, updatedAt: new Date() }).where(eq(maintenanceBanner.isActive, true));
      /* The banner being replaced stops being true the moment it is replaced, so
       * its notice goes with it. Otherwise the feed keeps yesterday's window. */
      await withdrawBannerNotice(tx, before?.notificationId ?? null, session.sub);
      const [row] = await tx
        .insert(maintenanceBanner)
        .values({
          message: parsed.data.message,
          level: parsed.data.level,
          startsAt,
          endsAt,
          isActive: true,
          updatedBy: session.sub,
        })
        .returning({ id: maintenanceBanner.id });
      bannerId = row?.id ?? null;

      await logAudit(
        {
          actor: auditActor(session),
          action: "MAINTENANCE_BANNER_SET",
          entity: "maintenance_banner",
          entityId: row?.id ?? "unknown",
          metadata: {
            level: parsed.data.level,
            message: parsed.data.message,
            startsAt: startsAt.toISOString(),
            endsAt: endsAt ? endsAt.toISOString() : null,
            replaced: before?.message ?? null,
            replacedNotificationId: before?.notificationId ?? null,
          },
        },
        tx,
      );
    });
  } catch (error) {
    log.error({ event: "settings.maintenance_banner_failed", error });
    return { error: "The banner was not saved. Try again in a moment." };
  }

  /* Best-effort and outside the transaction: a banner that saved must not be
   * rolled back because the bell could not be rung. */
  const notificationId = await notifyMaintenanceBanner({
    message: parsed.data.message,
    level: parsed.data.level,
    actorId: session.sub,
    endsAt,
  });

  /* Remember which notice this banner raised, so taking the banner down can take
   * the notice down with it. A failed link is not a failed banner: the notice is
   * still expiring with the window (see `expiresAt` above). */
  if (notificationId && bannerId) {
    try {
      await db
        .update(maintenanceBanner)
        .set({ notificationId })
        .where(eq(maintenanceBanner.id, bannerId));
    } catch (error) {
      log.warn({ event: "settings.maintenance_banner_link_failed", error: String(error) });
    }
  }

  revalidatePath("/settings");
  revalidatePath("/", "layout");
  return { error: null, done: true };
}

/** Take the banner down. The row stays, inactive, because what was said matters. */
export async function clearMaintenanceBannerAction(previous: SettingsState): Promise<SettingsState> {
  const session = await requireRole(["SYSTEM_ADMIN"]);
  const before = await getMaintenanceBanner();
  if (!before) return { ...previous, error: "There is no banner to clear." };

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(maintenanceBanner)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(maintenanceBanner.id, before.id));
      /* Taking the banner down takes its notice down: the window it announced is
       * no longer happening, so it must stop appearing in Announcements, Official
       * notices and the bell. Withdrawn, not deleted — the record stays. */
      await withdrawBannerNotice(tx, before.notificationId, session.sub);
      await logAudit(
        {
          actor: auditActor(session),
          action: "MAINTENANCE_BANNER_CLEARED",
          entity: "maintenance_banner",
          entityId: before.id,
          metadata: { message: before.message, level: before.level, notificationId: before.notificationId },
        },
        tx,
      );
    });
  } catch (error) {
    log.error({ event: "settings.maintenance_banner_clear_failed", error });
    return { error: "The banner was not cleared. Try again in a moment." };
  }

  revalidatePath("/settings");
  revalidatePath("/", "layout");
  return { error: null, done: true };
}
