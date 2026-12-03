import { describe, expect, it } from "vitest";
import { describeTrainingActivity } from "./training-activity";

describe("describeTrainingActivity", () => {
  it("turns a stored action into a sentence about a person", () => {
    expect(describeTrainingActivity("TRAINING_PUBLISHED", null).label).toBe("Published it for staff");
    expect(describeTrainingActivity("TRAINING_CREATED", { title: "Infection prevention" })).toEqual({
      label: "Filed the training",
      detail: "“Infection prevention”",
      kind: "create",
    });
  });

  it("quotes the file a resource entry was about, and drops an empty title", () => {
    expect(describeTrainingActivity("TRAINING_RESOURCE_WITHDRAWN", { title: "Deck.pdf" })).toEqual({
      label: "Withdrew a file",
      detail: "“Deck.pdf”",
      kind: "file",
    });
    expect(describeTrainingActivity("TRAINING_RESOURCE_ADDED", { title: "   " }).detail).toBeNull();
  });

  it("shows an action nobody has written copy for rather than hiding it", () => {
    const copy = describeTrainingActivity("TRAINING_SOMETHING_NEW", null);
    expect(copy.label).toBe("Training something new");
    expect(copy.kind).toBe("other");
  });
});
