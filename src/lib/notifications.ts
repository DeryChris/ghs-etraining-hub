import { NOTIFICATION_CATEGORIES, type NotificationCategory } from "@/lib/schemas/settings";

/**
 * The real notification types, grouped into the categories a person can switch
 * off in Settings.
 *
 * A group is a convenience for the person reading the control, not a second
 * source of truth: every value here is a member of the `notification_type` enum
 * in `src/db/schema.ts`, and a test fails if one of them is ever misspelled.
 */
export const CATEGORY_TYPES: Record<NotificationCategory, readonly string[]> = {
  trainings: ["TRAINING_PUBLISHED", "TRAINING_RETURNED"],
  materials: ["MATERIAL_PUBLISHED", "MATERIAL_UPDATE", "COMMENT_REPLY"],
  messages: ["DIRECT_MESSAGE"],
  complaints: ["COMPLAINT_UPDATE"],
  review: ["REVIEW_REQUEST", "ASSIGNMENT_DUE"],
  account: ["ACCOUNT"],
  system: ["SYSTEM_MAINTENANCE"],
};

export const CATEGORY_LABELS: Record<NotificationCategory, { label: string; hint: string }> = {
  trainings: {
    label: "Trainings",
    hint: "A training you can see is published, or one you filed is sent back to you.",
  },
  materials: {
    label: "Files and comments",
    hint: "A file attached to a training is published or replaced, and replies on a file.",
  },
  messages: { label: "Direct messages", hint: "Someone writes to you in the message centre." },
  complaints: { label: "Complaints", hint: "A complaint you raised changes state or gets a reply." },
  review: { label: "Review requests", hint: "Work lands in your review queue, or a review is due." },
  account: { label: "Your account", hint: "Password reset, deactivation, or a change to your access." },
  system: { label: "Service notices", hint: "Planned maintenance and service-wide announcements." },
};

/** The stored preference, filled in with "on" for anything never touched. */
export function resolveNotificationPrefs(
  stored: unknown,
): Record<NotificationCategory, boolean> {
  const resolved = Object.fromEntries(NOTIFICATION_CATEGORIES.map((c) => [c, true])) as Record<
    NotificationCategory,
    boolean
  >;
  if (!stored || typeof stored !== "object") return resolved;
  for (const category of NOTIFICATION_CATEGORIES) {
    const value = (stored as Record<string, unknown>)[category];
    if (typeof value === "boolean") resolved[category] = value;
  }
  return resolved;
}

/** The type a notice of this category arrives as, when filtering a list. */
export function categoryOf(type: string): NotificationCategory | null {
  for (const category of NOTIFICATION_CATEGORIES) {
    if (CATEGORY_TYPES[category].includes(type)) return category;
  }
  return null;
}

/**
 * Types that are delivered whatever a person asked for.
 *
 * A service interruption is not a preference: the notice that says the platform
 * is down cannot be the one somebody muted last month, and a password reset they
 * asked for cannot be silently dropped either.
 */
export const PROTECTED_TYPES: readonly string[] = ["SYSTEM_MAINTENANCE", "ACCOUNT"];

/** The categories whose switch is honoured — everything except the protected types. */
export function categoryIsOptional(category: NotificationCategory): boolean {
  return CATEGORY_TYPES[category].some((type) => !PROTECTED_TYPES.includes(type));
}

/** Types the viewer has switched off, for a `not in (...)` filter. */
export function mutedTypes(prefs: Record<NotificationCategory, boolean>): string[] {
  return NOTIFICATION_CATEGORIES.filter((category) => !prefs[category])
    .flatMap((c) => [...CATEGORY_TYPES[c]])
    .filter((type) => !PROTECTED_TYPES.includes(type));
}
