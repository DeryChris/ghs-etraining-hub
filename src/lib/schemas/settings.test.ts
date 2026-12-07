import { describe, expect, it } from "vitest";
import { appearanceSchema, notificationPrefsFromForm, supportContactsSchema } from "@/lib/schemas/settings";

describe("support contacts", () => {
  it("accepts an address and a Ghanaian number with spaces", () => {
    const parsed = supportContactsSchema.safeParse({
      supportEmail: "library@ghs.gov.gh",
      supportPhone: "0392 022 334",
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts empty fields as 'not configured'", () => {
    const parsed = supportContactsSchema.safeParse({ supportEmail: "", supportPhone: "" });
    expect(parsed.success).toBe(true);
  });

  it("rejects something that is not an address", () => {
    const parsed = supportContactsSchema.safeParse({ supportEmail: "library@", supportPhone: "" });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toContain("full e-mail address");
  });

  it("rejects a phone number with letters in it", () => {
    const parsed = supportContactsSchema.safeParse({ supportEmail: "", supportPhone: "call me" });
    expect(parsed.success).toBe(false);
  });
});

describe("appearance", () => {
  it("accepts the four stored choices", () => {
    const parsed = appearanceSchema.safeParse({
      theme: "dark",
      density: "compact",
      textSize: "large",
      motion: "reduced",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects a value the CSS has no rule for", () => {
    const parsed = appearanceSchema.safeParse({
      theme: "sepia",
      density: "comfortable",
      textSize: "default",
      motion: "system",
    });
    expect(parsed.success).toBe(false);
  });
});

describe("notification form", () => {
  it("reads an unticked box as off and a ticked one as on", () => {
    const form = new FormData();
    form.set("notify.trainings", "on");
    form.set("notify.messages", "on");
    const prefs = notificationPrefsFromForm(form);
    expect(prefs.trainings).toBe(true);
    expect(prefs.complaints).toBe(false);
  });
});
