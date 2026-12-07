import { describe, expect, it } from "vitest";
import { deriveFindings, type FindingsInput } from "./analytics-findings";

const BASE: FindingsInput = {
  created: 0,
  held: 0,
  cancelled: 0,
  previousCreated: null,
  attendees: 0,
  heldWithoutCount: 0,
  publishedWithoutOpens: 0,
  published: 0,
  districtsWithoutTraining: null,
  fieldsWithoutAnything: null,
};

function findings(overrides: Partial<FindingsInput> = {}) {
  return deriveFindings({ ...BASE, ...overrides }).map((finding) => finding.text);
}

describe("deriveFindings", () => {
  it("says nothing it cannot support, and admits an empty period", () => {
    expect(findings()).toEqual(["Nothing was recorded in this period yet."]);
  });

  it("compares like with like, and does not divide by zero", () => {
    expect(findings({ created: 24, previousCreated: 20 })[0]).toBe(
      "24 records created this period — 20% more than the 20 records before it.",
    );
    expect(findings({ created: 5, previousCreated: 0 })[0]).toContain("the previous period had none");
    // An unchanged count is not a finding.
    expect(findings({ created: 4, previousCreated: 4 })[0]).not.toContain("records created");
  });

  it("flags records that need somebody's attention", () => {
    expect(findings({ created: 9, cancelled: 2, heldWithoutCount: 1, published: 3, publishedWithoutOpens: 3 })).toEqual([
      "2 records are marked cancelled in this period.",
      "1 held training has no attendee count recorded.",
      "3 published materials were not opened at all in this period.",
    ]);
  });

  it("only mentions geography when it was measured", () => {
    expect(findings({ held: 1, districtsWithoutTraining: 4, fieldsWithoutAnything: 2 })).toEqual([
      "4 districts have no training record in this period.",
      "2 Programme Fields have neither a training record nor a published material.",
    ]);
    expect(findings({ held: 1, districtsWithoutTraining: 0, fieldsWithoutAnything: 0 })).toEqual([
      "1 training was held in this period, and every held record carries an attendee count.",
    ]);
  });

  it("stops at five statements", () => {
    const many = deriveFindings({
      ...BASE,
      created: 10,
      previousCreated: 5,
      cancelled: 1,
      heldWithoutCount: 1,
      published: 4,
      publishedWithoutOpens: 2,
      districtsWithoutTraining: 3,
      fieldsWithoutAnything: 1,
    });
    expect(many).toHaveLength(5);
  });
});
