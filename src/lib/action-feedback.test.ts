import { describe, expect, it } from "vitest";
import { readFeedback } from "@/lib/action-feedback";

describe("readFeedback", () => {
  it("treats an untouched form as nothing to say", () => {
    expect(readFeedback({ ok: false, message: null }).kind).toBe("idle");
    expect(readFeedback({ error: null }).kind).toBe("idle");
    expect(readFeedback(null).kind).toBe("idle");
  });

  it("reads the { ok, message } shape", () => {
    expect(readFeedback({ ok: true, message: "Training saved." })).toEqual({ kind: "success", message: "Training saved." });
    expect(readFeedback({ ok: false, message: "That title is already used." })).toEqual({
      kind: "error",
      message: "That title is already used.",
    });
  });

  it("reads the { error, done } shape", () => {
    expect(readFeedback({ error: "Too short." }).kind).toBe("error");
    expect(readFeedback({ error: null, done: true })).toEqual({ kind: "success", message: null });
  });

  it("prefers the failure when an action reports both", () => {
    expect(readFeedback({ ok: false, message: "No.", done: true }).kind).toBe("error");
  });
});
