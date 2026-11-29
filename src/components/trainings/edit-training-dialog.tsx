"use client";

import { Pencil } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { buttonClass } from "@/components/ui/button";
import { TrainingForm, type TrainingFormValues } from "@/components/trainings/training-form";
import type { GeographyRegion, ProgrammeFieldOption } from "@/lib/server/taxonomy-queries";

/** Keep the training record readable by default; editing is an explicit action. */
export function EditTrainingDialog({
  fields,
  geography,
  initial,
}: {
  fields: ProgrammeFieldOption[];
  geography: GeographyRegion[];
  initial: TrainingFormValues;
}) {
  return (
    <Dialog
      title="Edit Training"
      description="Update the saved training details. Existing permissions and review rules still apply."
      size="xl"
      allowFullscreen
      trigger={({ open }) => (
        <button
          type="button"
          onClick={open}
          className={buttonClass({ className: "rounded-[var(--radius-pill)]" })}
        >
          <Pencil className="h-4 w-4" aria-hidden />
          Edit Training
        </button>
      )}
    >
      <TrainingForm fields={fields} geography={geography} initial={initial} mode="update" />
    </Dialog>
  );
}
