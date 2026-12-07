/**
 * Reading a server action's state without guessing.
 *
 * Every action in this codebase answers with one of two shapes — `{ ok, message }`
 * or `{ error, done }` — and an untouched form carries the first shape looking
 * exactly like a failure: `ok: false` with no message. Announcing that on mount
 * would tell somebody their save failed before they had saved anything, so the
 * outcome is decided here, once, in a pure function with tests.
 *
 * Pure: no React, no database.
 */

export interface ActionFeedback {
  error?: string | null;
  message?: string | null;
  ok?: boolean;
  done?: boolean;
}

export type FeedbackOutcome =
  | { kind: "success"; message: string | null }
  | { kind: "error"; message: string | null }
  | { kind: "idle" };

export function readFeedback(state: ActionFeedback | null | undefined): FeedbackOutcome {
  if (!state) return { kind: "idle" };

  if (state.error) return { kind: "error", message: state.error };
  if (state.ok === false && state.message) return { kind: "error", message: state.message };
  if (state.done === true) return { kind: "success", message: state.message ?? null };
  if (state.ok === true) return { kind: "success", message: state.message ?? null };
  return { kind: "idle" };
}
