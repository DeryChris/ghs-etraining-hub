import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { ListEmptyState } from "@/components/ui/empty-state";
import { LiveRefresh } from "@/components/layout/live-refresh";
import { PageHeader } from "@/components/ui/page-header";
import { ReviewDecisionForm } from "@/components/authoring/review-decision-form";
import { formatDate, formatDateTime } from "@/lib/format";
import { countReviewQueue, listPendingTrainings, listReviewQueue } from "@/lib/server/authoring-queries";
import { requireRole } from "@/lib/server/rbac";
import { reviewScopeFor } from "@/lib/server/review-scope";

export const metadata = { title: "Review queue" };

export const dynamic = "force-dynamic";

/**
 * Everything waiting for a decision, in one queue.
 *
 * Two kinds of work land here: a training filed by a facilitator, and — as a
 * historical remainder — a material version sent for review before the authoring
 * workspace was retired (ADR-0031). Both are decided the same way, by whoever
 * holds the programme area, and both are found by looking at the assignments that
 * exist now rather than at who was a reviewer when the item arrived. That is what
 * makes an appointment retroactive: appoint a unit head today and every training
 * already waiting in their field is on this page on their first visit, however
 * old it is.
 *
 * A material decision closes the item. It publishes nothing, because there is no
 * longer a library to publish into; the files live on the trainings they were
 * used at. The section says so rather than asking a reviewer to guess.
 */
export default async function ReviewQueuePage() {
  // Reviewing is an administrator duty, or a unit head's for their own fields —
  // facilitators author material, they do not sign it off.
  const session = await requireRole(["SYSTEM_ADMIN", "FACILITATOR"]);
  if (session.role === "FACILITATOR" && !session.unitHead) {
    redirect("/dashboard");
  }

  const [queue, trainings, scope, waiting] = await Promise.all([
    listReviewQueue(session),
    listPendingTrainings(session),
    reviewScopeFor(session),
    countReviewQueue(session),
  ]);

  return (
    <div className="space-y-8">
      <LiveRefresh label="review queue" />

      <PageHeader
                title="Review queue"
        description="Everything waiting for your decision: material versions sent for review, and trainings filed by facilitators. What you see is decided by the Programme Areas and Programme Fields you hold — not by when the item arrived — so appointing a unit head brings everything already waiting with it. You cannot decide on something you uploaded yourself."
      />

      <div className="flex flex-wrap items-center gap-3">
        <Badge variant={waiting > 0 ? "warn" : "outline"}>
          {waiting === 0 ? "Nothing waiting" : `${waiting} waiting`}
        </Badge>
        <Link href="/trainings?review=PENDING" className={buttonClass({ variant: "ghost" })}>
          Open Trainings
        </Link>
      </div>

      {session.role === "FACILITATOR" && scope.empty && (
        <div className="rounded-card border border-warn/40 bg-warn/10 p-5 text-sm leading-relaxed text-ink">
          <p className="font-semibold">You are a unit head without a Programme Area yet.</p>
          <p className="mt-1 text-ink-muted">
            An administrator gives you a Programme Area — or a Programme Field inside it — from Users → Access. The moment that happens,
            everything already waiting in it appears here.
          </p>
        </div>
      )}

      <section aria-labelledby="trainings-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 id="trainings-heading" className="text-lg font-bold text-ink">
            Trainings waiting
          </h2>
          <span className="text-sm text-ink-muted">
            {trainings.length === 0 ? "nothing to decide" : `${trainings.length} waiting`}
          </span>
        </div>

        {trainings.length === 0 ? (
          <p className="rounded-card border border-hairline bg-surface p-5 text-sm text-ink-muted">
            No training is waiting for a decision in your fields. A facilitator&apos;s entry arrives here the moment they
            file it.
          </p>
        ) : (
          <ul className="space-y-3">
            {trainings.map((training) => (
              <li
                key={training.id}
                className="group relative rounded-card border border-hairline bg-surface p-5 shadow-panel transition-colors hover:border-primary/40 focus-within:border-primary/60"
              >
                {/* The whole card opens the record; the words below are the affordance. */}
                <Link
                  href={`/trainings/${training.id}`}
                  aria-label={`Open ${training.title} and decide`}
                  className="absolute inset-0 z-10 rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="warn">Waiting</Badge>
                  <h3 className="text-sm font-bold text-ink">{training.title}</h3>
                  <span className="text-xs text-ink-muted">
                    {[training.fieldName, training.areaName].filter(Boolean).join(" · ")} · held{" "}
                    {formatDate(training.organisedOn)} · filed by {training.authorName}
                  </span>
                </div>
                <p className="mt-2 text-xs text-ink-muted">Last edited {formatDateTime(training.submittedAt)}</p>
                <p
                  aria-hidden
                  className="pointer-events-none mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary group-hover:underline"
                >
                  Open it and decide
                  <span aria-hidden>→</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="versions-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 id="versions-heading" className="text-lg font-bold text-ink">
            Material versions left in review
          </h2>
          <span className="text-sm text-ink-muted">
            {queue.length === 0 ? "nothing to decide" : `${queue.length} in review`}
          </span>
        </div>

        {queue.length === 0 ? (
          <ListEmptyState
            title="Nothing waiting"
            description="These are versions that were sent for review before files moved onto trainings. Nothing new arrives here."
          />
        ) : (
          <>
            <p className="max-w-[75ch] text-sm leading-relaxed text-ink-muted">
              These were sent for review before the authoring workspace was retired; new files are attached to the training
              they were used at and are reviewed with it. Deciding one finishes it: a refusal returns the version to its
              author, and an approval is recorded as the decision. Nothing is published from this page.
            </p>
          <ul className="space-y-4">
            {queue.map((item) => {
              const ownUpload = item.uploadedById === session.sub;
              return (
                <li key={item.versionId} className="rounded-card border border-hairline bg-surface p-5 shadow-panel">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="warn">In review</Badge>
                    <h3 className="text-sm font-bold text-ink">
                      {item.materialTitle} <span className="font-normal text-ink-muted">v{item.version}</span>
                    </h3>
                    <span className="text-xs text-ink-muted">
                      {item.fieldName} · uploaded by {item.uploadedByName} on {formatDateTime(item.uploadedAt)}
                    </span>
                  </div>

                  {item.changeNote && <p className="mt-2 text-sm text-ink-muted">“{item.changeNote}”</p>}

                  <p className="mt-2 text-xs text-ink-muted">
                    {item.approvals > 0 ? `${item.approvals} approval on record.` : "No approval yet."}
                  </p>

                  <div className="mt-4 border-t border-hairline pt-4">
                    <ReviewDecisionForm materialId={item.materialId} versionId={item.versionId} ownUpload={ownUpload} />
                  </div>

                </li>
              );
            })}
          </ul>
          </>
        )}
      </section>
    </div>
  );
}
