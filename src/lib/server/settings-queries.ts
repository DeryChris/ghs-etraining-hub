import "server-only";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db/index";
import { systemSettings, userPreferences } from "@/db/schema";
import { resolveNotificationPrefs } from "@/lib/notifications";
import type { AppearanceInput } from "@/lib/schemas/settings";
import { SITE } from "@/lib/site";

export const SUPPORT_EMAIL_KEY = "support.email";
export const SUPPORT_PHONE_KEY = "support.phone";

export interface SupportContacts {
  email: string | null;
  phone: string | null;
  /** True when the value came from the database rather than the environment. */
  stored: boolean;
}

/**
 * The support contacts the sign-in page, the footer and the complaint hub point
 * at. A stored value wins; otherwise the environment decides, which is how the
 * deployment worked before this table existed.
 */
export async function getSupportContacts(): Promise<SupportContacts> {
  const rows = await db
    .select({ key: systemSettings.key, value: systemSettings.value })
    .from(systemSettings)
    .where(inArray(systemSettings.key, [SUPPORT_EMAIL_KEY, SUPPORT_PHONE_KEY]));
  const byKey = new Map(rows.map((row) => [row.key, row.value.trim()]));
  const email = byKey.get(SUPPORT_EMAIL_KEY) || null;
  const phone = byKey.get(SUPPORT_PHONE_KEY) || null;
  return {
    email: email ?? SITE.supportEmail ?? null,
    phone: phone ?? SITE.supportPhone ?? null,
    stored: Boolean(email || phone),
  };
}

export const DEFAULT_APPEARANCE: AppearanceInput = {
  theme: "system",
  density: "comfortable",
  textSize: "default",
  motion: "system",
};

export interface Preferences extends AppearanceInput {
  notifications: ReturnType<typeof resolveNotificationPrefs>;
}

/**
 * One person's choices. Missing row means the defaults, which is what every
 * account starts with — no row is written until something is chosen.
 */
export async function getPreferences(userId: string): Promise<Preferences> {
  const [row] = await db
    .select({
      theme: userPreferences.theme,
      density: userPreferences.density,
      textSize: userPreferences.textSize,
      motion: userPreferences.motion,
      notificationPrefs: userPreferences.notificationPrefs,
    })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);

  if (!row) {
    return { ...DEFAULT_APPEARANCE, notifications: resolveNotificationPrefs(null) };
  }
  return {
    theme: (row.theme as AppearanceInput["theme"]) ?? DEFAULT_APPEARANCE.theme,
    density: (row.density as AppearanceInput["density"]) ?? DEFAULT_APPEARANCE.density,
    textSize: (row.textSize as AppearanceInput["textSize"]) ?? DEFAULT_APPEARANCE.textSize,
    motion: (row.motion as AppearanceInput["motion"]) ?? DEFAULT_APPEARANCE.motion,
    notifications: resolveNotificationPrefs(row.notificationPrefs),
  };
}
