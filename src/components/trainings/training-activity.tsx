import { Archive, CheckCircle2, FilePlus2, History, PencilLine, Undo2 } from "lucide-react";
import { describeTrainingActivity } from "@/lib/training-activity";
import { formatDateTime } from "@/lib/format";
import type { TrainingActivityRow } from "@/lib/server/training-queries";

const ICON = {
  create: FilePlus2,
  edit: PencilLine,
  publish: CheckCircle2,
  reject: Undo2,
  archive: Archive,
  file: FilePlus2,
  other: History,
} as const;

/**
 * What has happened to this training.
 *
 * Every line is one audit entry — who did what, and when the system recorded it.
 * Nothing here is inferred: the dates are the audit timestamps, not the upload
 * dates, and an approval is shown when it was approved rather than assumed from
 * the fact that the training is published now. A record filed before this
 * deployment keeps a shorter timeline, and says so instead of padding it.
 */
export function TrainingActivity({ entries, unavailable = false }: { entries: TrainingActivityRow[]; unavailable?: boolean }) {
  return (
    <section
      id="activity-heading"
      aria-labelledby="training-activity-heading"
      className="rounded-card border border-hairline bg-surface p-5 shadow-panel sm:p-6"
    >
      <h2 id="training-activity-heading" className="flex items-center gap-2 text-base font-bold text-ink">
        <History className="h-4 w-4 text-primary" aria-hidden />
        Activity
      </h2>
      <p className="mt-1 max-w-[75ch] text-sm leading-relaxed text-ink-muted">
        Everyone who can read this training can see its history. Withdrawing a file or archiving the record leaves the
        entry here — the trail is append-only.
      </p>

      {unavailable ? (
        <p className="mt-5 rounded-control border border-danger/40 bg-danger/10 px-4 py-4 text-sm text-danger">
          The history could not be read just now. Reload the page to try again — nothing about the training itself has
          changed.
        </p>
      ) : entries.length === 0 ? (
        <p className="mt-5 rounded-control border border-dashed border-hairline bg-surface-2/40 px-4 py-6 text-center text-sm text-ink-muted">
          No entries yet. The timeline begins with the first change recorded after this deployment.
        </p>
      ) : (
        <ol className="mt-5 space-y-0">
          {entries.map((entry, index) => {
            const copy = describeTrainingActivity(entry.action, entry.metadata);
            const Icon = ICON[copy.kind] ?? History;
            const last = index === entries.length - 1;
            return (
              <li key={entry.id} className="relative flex gap-3 pb-5 last:pb-0">
                {!last && <span aria-hidden className="absolute left-[0.6875rem] top-6 bottom-0 w-px bg-hairline" />}
                <span className="relative mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-hairline bg-surface-2 text-ink-muted">
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-sm text-ink">
                    <span className="font-semibold">{entry.actorName ?? "A former account"}</span>{" "}
                    <span className="text-ink-muted">{copy.label.toLowerCase()}</span>
                  </p>
                  {copy.detail && <p className="mt-0.5 truncate text-xs text-ink-muted">{copy.detail}</p>}
                  <p className="mt-0.5 text-xs text-ink-muted">
                    <time dateTime={entry.createdAt.toISOString()}>{formatDateTime(entry.createdAt)}</time>
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
