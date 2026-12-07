/**
 * What an audit entry means, in a sentence.
 *
 * The audit trail stores past-tense codes ("TRAINING_PUBLISHED") because they are
 * a machine-readable record; a timeline is for people. Keeping the translation
 * here rather than inside the component means a new action gets one line and every
 * place that explains the history stays in step — and an action nobody has written
 * a sentence for is still shown, humanised, instead of disappearing from the
 * record.
 */

export interface TrainingActivityCopy {
  /** The event, as a heading: "Published", "Withdrew a file". */
  label: string;
  /** What it was about, when the audit entry recorded it. */
  detail: string | null;
  /** Which glyph to draw, kept semantic so the component picks the icon. */
  kind: "create" | "edit" | "publish" | "reject" | "archive" | "file" | "other";
}

const COPY: Record<string, TrainingActivityCopy["label"]> = {
  TRAINING_CREATED: "Filed the training",
  TRAINING_UPDATED: "Edited the details",
  TRAINING_PUBLISHED: "Published it for staff",
  TRAINING_REJECTED: "Sent it back for correction",
  TRAINING_ARCHIVED: "Archived it",
  TRAINING_RESOURCE_ADDED: "Attached a file",
  TRAINING_RESOURCE_REPLACED: "Replaced a file",
  TRAINING_RESOURCE_WITHDRAWN: "Withdrew a file",
};

const KIND: Record<string, TrainingActivityCopy["kind"]> = {
  TRAINING_CREATED: "create",
  TRAINING_UPDATED: "edit",
  TRAINING_PUBLISHED: "publish",
  TRAINING_REJECTED: "reject",
  TRAINING_ARCHIVED: "archive",
  TRAINING_RESOURCE_ADDED: "file",
  TRAINING_RESOURCE_REPLACED: "file",
  TRAINING_RESOURCE_WITHDRAWN: "file",
};

/** "TRAINING_SOMETHING_NEW" → "Training something new", so nothing is hidden. */
function humanise(action: string): string {
  const words = action.toLowerCase().replace(/^training_/, "").replace(/_/g, " ").trim();
  return words ? `Training ${words}` : action;
}

export function describeTrainingActivity(
  action: string,
  metadata: Record<string, unknown> | null,
): TrainingActivityCopy {
  const label = COPY[action] ?? humanise(action);
  const kind = KIND[action] ?? "other";

  const title = typeof metadata?.title === "string" ? metadata.title.trim() : "";
  const detail = title.length > 0 ? `“${title}”` : null;

  return { label, detail, kind };
}
