"use client";

import { useActionState } from "react";
import { buttonClass } from "@/components/ui/button";
import { hintClass, inputClass, labelClass } from "@/components/ui/input";
import { useActionToast } from "@/components/ui/toast";
import { recordReviewDecisionAction, type AuthoringActionState } from "@/lib/server/actions/authoring";

const INITIAL: AuthoringActionState = { ok: false, message: null };

/**
 * A colleague records an approve/reject decision on a material version.
 *
 * The only authoring control left standing: versions sent for review before the
 * workspace was retired (ADR-0031) still have to be decided. Two buttons rather
 * than one and a dropdown — the decision is the submit value, so a stray
 * keystroke cannot turn one answer into the other.
 */
export function ReviewDecisionForm({
  materialId,
  versionId,
  ownUpload,
}: {
  materialId: string;
  versionId: string;
  ownUpload: boolean;
}) {
  const [state, formAction] = useActionState(recordReviewDecisionAction, INITIAL);
  useActionToast(state, { success: "Decision recorded." });

  if (ownUpload) {
    return (
      <p className="rounded-control border border-hairline bg-surface-2 px-3 py-2 text-sm text-ink-muted">
        You uploaded this version. The two-person rule means a colleague must review it.
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="materialId" value={materialId} />
      <input type="hidden" name="versionId" value={versionId} />
      <div>
        <label htmlFor={`review-comment-${versionId}`} className={labelClass}>
          Comment
        </label>
        <textarea
          id={`review-comment-${versionId}`}
          name="comment"
          rows={2}
          maxLength={1000}
          className={inputClass}
          aria-describedby={`review-comment-hint-${versionId}`}
        />
        <p id={`review-comment-hint-${versionId}`} className={hintClass}>
          Required if you reject it.
        </p>
      </div>
      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`rounded-control border px-3 py-2 text-sm ${
            state.ok ? "border-primary/30 bg-primary/10 text-primary" : "border-danger/40 bg-danger/10 text-danger"
          }`}
        >
          {state.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" name="decision" value="APPROVED" className={buttonClass()}>
          Approve
        </button>
        <button type="submit" name="decision" value="REJECTED" className={buttonClass({ variant: "danger" })}>
          Send back to author
        </button>
      </div>
    </form>
  );
}
