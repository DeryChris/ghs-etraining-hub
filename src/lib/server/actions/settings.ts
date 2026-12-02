"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db/index";
import { systemSettings, userPreferences } from "@/db/schema";
import { log } from "@/lib/server/logger";
import { logAudit } from "@/lib/server/audit";
import { requireRole, requireSession } from "@/lib/server/rbac";
import {
  SUPPORT_EMAIL_KEY,
  SUPPORT_PHONE_KEY,
  getSupportContacts,
} from "@/lib/server/settings-queries";
import {
  appearanceSchema,
  notificationPrefsFromForm,
  supportContactsSchema,
} from "@/lib/schemas/settings";

export interface SettingsState {
  error: string | null;
  done?: boolean;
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
