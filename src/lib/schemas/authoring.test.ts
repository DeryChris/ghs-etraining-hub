import { describe, expect, it } from "vitest";
import { reviewDecisionInput } from "./authoring";

const MATERIAL_ID = "8f1d6a9e-3c2b-4a7d-9f10-6b5c4d3e2f1a";
const VERSION_ID = "1b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d";

describe("review decision schema", () => {
  it("limits a decision to approved or rejected", () => {
    expect(
      reviewDecisionInput.safeParse({ materialId: MATERIAL_ID, versionId: VERSION_ID, decision: "APPROVED" }).success,
    ).toBe(true);
    expect(
      reviewDecisionInput.safeParse({ materialId: MATERIAL_ID, versionId: VERSION_ID, decision: "MAYBE" }).success,
    ).toBe(false);
  });

  it("needs real ids, because the decision is written against a version", () => {
    expect(
      reviewDecisionInput.safeParse({ materialId: "not-a-uuid", versionId: VERSION_ID, decision: "REJECTED" }).success,
    ).toBe(false);
  });

  it("refuses unknown fields so a payload cannot smuggle state", () => {
    const parsed = reviewDecisionInput.safeParse({
      materialId: MATERIAL_ID,
      versionId: VERSION_ID,
      decision: "APPROVED",
      state: "PUBLISHED",
    });
    expect(parsed.success).toBe(false);
  });
});
