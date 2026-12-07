"use client";

import { Pencil, Wrench } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { buttonClass } from "@/components/ui/button";
import { TrainingForm, type TrainingFormValues } from "@/components/trainings/training-form";
import type { GeographyRegion, ProgrammeFieldOption } from "@/lib/server/taxonomy-queries";

/**
 * Keep the training record readable by default; editing is an explicit action.
 *
 * Two doors, one room. "Edit Training" sits in the page header for a routine
 * correction. "Correct what was asked" is the same form, opened from the return
 * notice itself, so a facilitator reading the unit head's note does not have to
 * find the button in the header and guess that it is the way back into review.
 * `correction` changes the title and submit framing, not the rules.
 */
export function EditTrainingDialog({
  fields,
  geography,
  initial,
  correction = false,
}: {
  fields: ProgrammeFieldOption[];
  geography: GeographyRegion[];
  initial: TrainingFormValues;
  /** Opened from a returned record: saving is also the resubmission. */
  correction?: boolean;
}) {
  const Icon = correction ? Wrench : Pencil;
  return (
    <Dialog
      title={correction ? "Correct and send back" : "Edit Training"}
      description={
        correction
          ? "Change what the note asks for, then save. Saving puts the training straight back in the unit head's review queue — there is no separate button to send it."
          : "Update the saved training details. Existing permissions and review rules still apply."
      }
      size="xl"
      allowFullscreen
      trigger={({ open }) => (
        <button
          type="button"
          onClick={open}
          className={buttonClass({ className: "rounded-[var(--radius-pill)]" })}
        >
          <Icon className="h-4 w-4" aria-hidden />
          {correction ? "Correct what was asked" : "Edit Training"}
        </button>
      )}
    >
      <TrainingForm fields={fields} geography={geography} initial={initial} mode="update" />
    </Dialog>
  );
}
