import { describe, expect, it } from "vitest";
import { entityLabel, humanizeAuditAction, readAuditAction } from "@/lib/audit-present";

describe("readAuditAction", () => {
  it("reads a change as a change", () => {
    expect(readAuditAction("TRAINING_SESSION_UPDATED")).toEqual({ label: "Changed", tone: "update" });
    expect(readAuditAction("SUPPORT_CONTACTS_UPDATED").tone).toBe("update");
  });

  it("separates creation from change and from withdrawal", () => {
    expect(readAuditAction("TRAINING_CREATED").tone).toBe("create");
    expect(readAuditAction("MAINTENANCE_BANNER_CLEARED").tone).toBe("remove");
    expect(readAuditAction("USER_DEACTIVATED").tone).toBe("remove");
  });

  it("names reading as reading", () => {
    expect(readAuditAction("AUDIT_LOG_VIEWED")).toEqual({ label: "Read", tone: "access" });
    expect(readAuditAction("MATERIAL_DOWNLOADED").label).toBe("Read");
  });

  it("still labels an action it has never seen", () => {
    expect(readAuditAction("SOMETHING_ENTIRELY_NEW")).toEqual({ label: "Recorded", tone: "other" });
  });
});

describe("humanizeAuditAction", () => {
  it("turns the identifier into a sentence fragment", () => {
    expect(humanizeAuditAction("TRAINING_SESSION_UPDATED")).toBe("Training session updated");
  });
});

describe("entityLabel", () => {
  it("uses the interface's words for the taxonomy", () => {
    expect(entityLabel("programme_fields")).toBe("Programme Area");
    expect(entityLabel("programme_areas")).toBe("Programme Field");
  });

  it("falls back to de-underscoring", () => {
    expect(entityLabel("file_blobs")).toBe("File blobs");
  });
});
