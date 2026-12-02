import { describe, expect, it } from "vitest";
import { notificationTypeEnum } from "@/db/schema";
import {
  CATEGORY_LABELS,
  CATEGORY_TYPES,
  categoryIsOptional,
  categoryOf,
  mutedTypes,
  PROTECTED_TYPES,
  resolveNotificationPrefs,
} from "@/lib/notifications";
import { NOTIFICATION_CATEGORIES } from "@/lib/schemas/settings";

describe("notification categories", () => {
  it("only names types the database actually has", () => {
    const real = new Set<string>(notificationTypeEnum.enumValues);
    for (const category of NOTIFICATION_CATEGORIES) {
      for (const type of CATEGORY_TYPES[category]) {
        expect(real.has(type), `${type} is not a notification_type`).toBe(true);
      }
    }
  });

  it("gives every category a label and a hint", () => {
    for (const category of NOTIFICATION_CATEGORIES) {
      expect(CATEGORY_LABELS[category].label.length).toBeGreaterThan(0);
      expect(CATEGORY_LABELS[category].hint.length).toBeGreaterThan(0);
    }
  });

  it("maps every type back to the category that owns it", () => {
    for (const category of NOTIFICATION_CATEGORIES) {
      for (const type of CATEGORY_TYPES[category]) {
        expect(categoryOf(type)).toBe(category);
      }
    }
  });
});

describe("notification preferences", () => {
  it("defaults to everything on, including for a person with no row", () => {
    const prefs = resolveNotificationPrefs(null);
    expect(Object.values(prefs).every(Boolean)).toBe(true);
    expect(mutedTypes(prefs)).toEqual([]);
  });

  it("keeps a stored choice and fills in the rest", () => {
    const prefs = resolveNotificationPrefs({ messages: false });
    expect(prefs.messages).toBe(false);
    expect(prefs.trainings).toBe(true);
    expect(mutedTypes(prefs)).toEqual(["DIRECT_MESSAGE"]);
  });

  it("never mutes a service notice, whatever the preference says", () => {
    const prefs = resolveNotificationPrefs({ system: false, account: false, messages: false });
    expect(mutedTypes(prefs)).toEqual(["DIRECT_MESSAGE"]);
    expect(PROTECTED_TYPES).toContain("SYSTEM_MAINTENANCE");
  });

  it("knows which categories can be switched off at all", () => {
    expect(categoryIsOptional("messages")).toBe(true);
    expect(categoryIsOptional("system")).toBe(false);
    expect(categoryIsOptional("account")).toBe(false);
  });

  it("ignores a stored value that is not a boolean", () => {
    const prefs = resolveNotificationPrefs({ messages: "off", trainings: null });
    expect(prefs.messages).toBe(true);
    expect(prefs.trainings).toBe(true);
  });
});
