import { z } from "zod";
import { BANNER_LEVELS } from "@/lib/maintenance-banner";

/**
 * What the Settings page accepts.
 *
 * Every field is optional-tolerant in the way a plain HTML form needs: an empty
 * support address is a *cleared* address, not a validation failure, because "we
 * have no support e-mail configured" has always been a legitimate state of this
 * deployment.
 */

export const THEME_VALUES = ["light", "dark", "system"] as const;
export const DENSITY_VALUES = ["comfortable", "compact"] as const;
export const TEXT_SIZE_VALUES = ["default", "large"] as const;
export const MOTION_VALUES = ["system", "reduced"] as const;

/**
 * The notification categories a person can switch off.
 *
 * These are groups of the real `notification_type` values, not invented labels:
 * see `CATEGORY_TYPES` in `src/lib/notifications.ts` for the mapping. A category
 * a person turns off stops appearing in their list; the notice still exists, and
 * the audit entry that published it is untouched.
 */
export const NOTIFICATION_CATEGORIES = [
  "trainings",
  "materials",
  "messages",
  "complaints",
  "review",
  "account",
  "system",
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

const email = z
  .string()
  .trim()
  .max(180, "That address is too long.")
  .refine((value) => value === "" || z.string().email().safeParse(value).success, {
    message: "Use a full e-mail address, such as library@ghs.gov.gh.",
  });

const phone = z
  .string()
  .trim()
  .max(40, "That number is too long.")
  .refine((value) => value === "" || /^\+?[0-9][0-9 ()-]{6,19}$/.test(value), {
    message: "Use digits, spaces and an optional leading +, such as 0392 022 334.",
  });

export const supportContactsSchema = z.object({
  supportEmail: email,
  supportPhone: phone,
});

export type SupportContactsInput = z.infer<typeof supportContactsSchema>;

export const appearanceSchema = z.object({
  theme: z.enum(THEME_VALUES),
  density: z.enum(DENSITY_VALUES),
  textSize: z.enum(TEXT_SIZE_VALUES),
  motion: z.enum(MOTION_VALUES),
});

export type AppearanceInput = z.infer<typeof appearanceSchema>;

/** A category is on unless the form omitted it; unchecked boxes are absent. */
export function notificationPrefsFromForm(formData: FormData): Record<NotificationCategory, boolean> {
  return Object.fromEntries(
    NOTIFICATION_CATEGORIES.map((category) => [category, formData.get(`notify.${category}`) === "on"]),
  ) as Record<NotificationCategory, boolean>;
}

/**
 * The maintenance banner an administrator puts up.
 *
 * The message is the sentence people will read while something is broken, so it
 * has a floor as well as a ceiling: "maintenance" alone tells nobody anything.
 * The times are optional — an open-ended notice is legitimate — and the window
 * rules themselves live in `maintenance-banner.ts`, where they are tested.
 */
export const maintenanceBannerSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(12, "Say what is happening and what people should do — at least a dozen characters.")
      .max(240, "Keep it to 240 characters: it has to fit on a phone."),
    level: z.enum(BANNER_LEVELS),
    startsAt: z.string().trim(),
    endsAt: z.string().trim(),
  })
  .strict();

export type MaintenanceBannerInput = z.infer<typeof maintenanceBannerSchema>;
