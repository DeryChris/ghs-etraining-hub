import { CalendarDays, ImagePlus, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TRAINING_STATUS_LABELS, type TrainingStatus } from "@/lib/labels";
import type { TrainingReviewState } from "@/lib/server/training-queries";
import { TrainingActions } from "@/components/trainings/training-actions";

/**
 * The top of a training: what it was, when, where, and whether it is live.
 *
 * This is the change the page needed most. The cover-picture uploader used to be
 * the first thing on the page, which made every training open on a management
 * form; the picture belongs to the presentation, so it is the backdrop here and
 * the uploader moved into the actions menu. A reader sees a training, an editor
 * sees the same training with a menu.
 *
 * Two statuses, never one. Operational (planned / held / cancelled) answers
 * "did it happen", review (pending / returned / approved) answers "may others
 * see it". Collapsing them into a single chip is how a cancelled-but-approved
 * training ends up described as "live".
 */

const REVIEW: Record<TrainingReviewState, { label: string; variant: "success" | "warn" | "danger" }> = {
  PUBLISHED: { label: "Approved and live", variant: "success" },
  PENDING: { label: "Pending review", variant: "warn" },
  REJECTED: { label: "Returned for correction", variant: "danger" },
};

export function TrainingHero({
  trainingId,
  title,
  areaName,
  targetGroup,
  dates,
  place,
  status,
  reviewState,
  coverSrc,
  canEdit,
  canArchive,
  editDialog,
}: {
  trainingId: string;
  title: string;
  /** The parent classification: the Programme Area this training was filed under. */
  areaName: string | null;
  targetGroup: string | null;
  dates: string;
  place: string;
  status: TrainingStatus;
  reviewState: TrainingReviewState;
  coverSrc: string | null;
  canEdit: boolean;
  canArchive: boolean;
  /** The Edit dialog is a client component and is passed in, so this stays a server component. */
  editDialog?: React.ReactNode;
}) {
  const review = REVIEW[reviewState];

  return (
    <section aria-labelledby="training-title" className="overflow-hidden rounded-card border border-hairline bg-surface shadow-panel">
      <div className="relative h-40 w-full overflow-hidden bg-surface-2 sm:h-52">
        {coverSrc ? (
          // eslint-disable-next-line @next/next/no-img-element -- a signed URL, not a build-time asset
          <img src={coverSrc} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center gap-3 bg-[linear-gradient(135deg,color-mix(in_oklab,var(--primary)_12%,var(--surface-2)),var(--surface-2))]">
            <ImagePlus className="h-7 w-7 text-primary/40" aria-hidden />
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-muted">
              No picture of this training yet
            </span>
          </div>
        )}
        <span aria-hidden className="flag-stripe absolute inset-x-0 bottom-0 h-1" />
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0 flex-1 space-y-2">
          {areaName && (
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">{areaName}</p>
          )}
          <h1 id="training-title" className="text-2xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">
            {title}
          </h1>
          <p className="max-w-[70ch] text-sm leading-relaxed text-ink-muted">
            {targetGroup ? `For ${targetGroup}.` : "The record of what this training covered and who ran it."}
          </p>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-sm text-ink">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 text-primary" aria-hidden />
              {dates}
            </span>
            {place && (
              <span className="inline-flex items-start gap-1.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                {place}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Badge variant={status === "CANCELLED" ? "danger" : status === "PLANNED" ? "warn" : "default"}>
              {TRAINING_STATUS_LABELS[status]}
            </Badge>
            <Badge variant={review.variant}>{review.label}</Badge>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {editDialog}
          <TrainingActions
            trainingId={trainingId}
            title={title}
            imageSrc={coverSrc}
            canEdit={canEdit}
            canArchive={canArchive}
          />
        </div>
      </div>
    </section>
  );
}
