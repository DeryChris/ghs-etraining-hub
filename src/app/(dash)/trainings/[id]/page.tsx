import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, CalendarDays, MapPin, Users } from "lucide-react";
import type { TrainingFormValues } from "@/components/trainings/training-form";
import { EditTrainingDialog } from "@/components/trainings/edit-training-dialog";
import { ReviewPanel } from "@/components/trainings/review-panel";
import { TrainingResources } from "@/components/trainings/resources-panel";
import { TrainingCover } from "@/components/trainings/training-cover";
import { ResourceChips } from "@/components/trainings/resource-chips";
import { Discussion } from "@/components/trainings/discussion";
import { TrainingRosterPanel } from "@/components/trainings/training-roster-panel";
import { createMaterialSignedUrl, storageCeiling } from "@/lib/server/file-storage";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { DataUnavailable } from "@/components/ui/data-unavailable";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate, formatDateTime } from "@/lib/format";
import { TRAINING_STATUS_LABELS } from "@/lib/labels";
import { can } from "@/lib/rbac/capabilities";
import { archiveTrainingAction } from "@/lib/server/actions/trainings";
import { mayReviewField, requireSession } from "@/lib/server/rbac";
import { grantsCoverTraining, programmeGrantsFor, trimOptionsToGrants } from "@/lib/server/programme-scope";
import { listGeography, listProgrammeFieldOptions } from "@/lib/server/taxonomy-queries";
import { getTraining, listTrainingComments } from "@/lib/server/training-queries";
import { listTrainingRoster, type RosterEntry } from "@/lib/server/training-roster";
import { canWorkOnTraining } from "@/lib/server/programme-scope";
import { withinOr } from "@/lib/server/deadline";
import { mapLimit, withDeadline } from "@/lib/server/page-data";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOCAL_RETURN_BASE = "https://training-library.invalid";

function catalogueReturnTo(value: string | undefined): string {
  if (!value) return "/catalogue";
  try {
    const destination = new URL(value, LOCAL_RETURN_BASE);
    if (destination.origin !== LOCAL_RETURN_BASE || !destination.pathname.startsWith("/catalogue/")) return "/catalogue";
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return "/catalogue";
  }
}

export default async function TrainingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession();
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  /*
   * Read through the deadline wrapper rather than straight from the query, so a
   * database that is a migration behind says so. This page reads the newest
   * columns in the schema (the cover key, the comment table), which makes it the
   * first page to break when the deployed build and the database drift apart —
   * and a thrown query used to land on the generic "Something went wrong" card,
   * which tells nobody which side is stale. `withDeadline` classifies the error,
   * and the card below names the migration.
   */
  const loaded = await withDeadline("trainings.detail", () => getTraining(id));
  if (!loaded.ok) {
    return (
      <DataUnavailable
        title="This training did not open"
        description="The record could not be read. Nothing was changed."
        requestId={loaded.requestId}
        hint={loaded.hint}
      />
    );
  }
  const training = loaded.data;
  if (!training) notFound();

  /*
   * A facilitator sees the trainings of the programme they hold, and no others.
   * Reading is not the loophole here: a URL typed from memory lands on the same
   * "no such training" card as a wrong id, so the register and the record agree
   * about what exists. Administrators and members of staff are unaffected — a member of staff's
   * limit is publication, which the check below already applies.
   */
  const grants = session.role === "FACILITATOR" ? await programmeGrantsFor(session.sub) : undefined;
  if (grants && !grantsCoverTraining(grants, training)) notFound();

  const query = await searchParams;
  const notice = typeof query.notice === "string" ? query.notice : null;
  const error = typeof query.error === "string" ? query.error : null;

  /*
   * The Library preview is read-only. Once somebody chooses the full details page,
   * the origin only determines the way back; the existing capability and scope
   * checks determine which actions are available here.
   */
  const fromLibrary = query.from === "library" || query.from === "catalogue";
  const returnTo = catalogueReturnTo(typeof query.returnTo === "string" ? query.returnTo : undefined);
  const mayManage = can(session.role, "training.manage");
  // Only a unit head holding this field, or an administrator, sees the decision
  // buttons — but everybody who can open the row sees its review state.
  const canReview = await mayReviewField(session, training.programmeFieldId);
  // A row still in review is a private draft between its author and the unit
  // head. Anyone else who types the URL gets the same answer as a bad id.
  if (training.reviewState !== "PUBLISHED" && training.createdById !== session.sub && !canReview) notFound();

  const loadedComments = await withDeadline("trainings.comments", () => listTrainingComments(training.id));
  if (!loadedComments.ok) {
    return (
      <DataUnavailable
        title="This training's discussion did not open"
        description="The training itself loaded, but its comments could not be read. Nothing was changed."
        requestId={loadedComments.requestId}
        hint={loadedComments.hint}
      />
    );
  }
  const comments = loadedComments.data;

  /*
   * The attendance roster is supporting evidence, not the training: if it cannot
   * be read the page still opens, with an empty roster, rather than losing the
   * whole record over an optional list.
   */
  const roster = await withinOr<RosterEntry[]>(
    "trainings.roster",
    listTrainingRoster(training.id),
    [],
  );
  const canManageRoster = mayManage && (await canWorkOnTraining(session, training.id));

  /*
   * The picture and every attachment get a short-lived link here rather than in
   * the browser. With a bucket configured that link is presigned; without one it
   * points at this application, which streams the bytes from the database. Either
   * way the session and role checks have already happened by the time a URL exists.
   */
  const cover = training.imageStorageKey
    ? await createMaterialSignedUrl(training.imageStorageKey)
    : null;
  const coverSrc = cover?.ok ? cover.url : null;

  /*
   * The attachments are listed, not pre-signed: each one is read or downloaded
   * through its own route when somebody asks for it, so opening this page does
   * not mint six links nobody clicked.
   */
  const chips = training.resources.map((resource) => ({
    id: resource.id,
    title: resource.title,
    mimeType: resource.mimeType,
    sizeBytes: resource.sizeBytes,
  }));
  let fields: Awaited<ReturnType<typeof listProgrammeFieldOptions>> = [];
  let geography: Awaited<ReturnType<typeof listGeography>> = [];
  if (mayManage) {
    const loaded = await withDeadline("trainings.detail", () =>
      mapLimit([() => listProgrammeFieldOptions(), () => listGeography()]),
    );
    if (!loaded.ok) {
      return (
        <DataUnavailable
          title="Training detail did not load"
          description="Programme areas and geography could not be read in time. Nothing was changed."
          requestId={loaded.requestId}
        />
      );
    }
    const [allFields, allGeography] = loaded.data;
    fields = grants ? trimOptionsToGrants(allFields, grants) : allFields;
    geography = allGeography;
  }

  const place = [training.facilityName ?? training.venue, training.subDistrictName, training.districtName, training.regionName]
    .filter(Boolean)
    .join(" · ");
  const dates =
    training.endsOn && training.endsOn !== training.startsOn
      ? `${formatDate(training.startsOn)} – ${formatDate(training.endsOn)}`
      : formatDate(training.startsOn);

  const initial: TrainingFormValues = {
    id: training.id,
    title: training.title,
    year: String(training.year),
    programmeFieldId: training.programmeFieldId ?? "",
    programmeAreaId: training.programmeAreaId ?? "",
    targetGroup: training.targetGroup ?? "",
    regionId: training.regionId ?? "",
    districtId: training.districtId ?? "",
    subDistrictId: training.subDistrictId ?? "",
    facilityId: training.facilityId ?? "",
    startsOn: training.startsOn,
    endsOn: training.endsOn ?? "",
    durationText: training.durationText ?? "",
    venue: training.venue ?? "",
    status: training.status,
    attendeeCount: training.attendeeCount !== null ? String(training.attendeeCount) : "",
    notes: training.notes ?? "",
  };

  return (
    <div className="space-y-8">
      <TrainingCover
        trainingId={training.id}
        title={training.title}
        imageSrc={coverSrc}
        canEdit={mayManage && (session.role === "SYSTEM_ADMIN" || training.createdById === session.sub || canReview)}
      />

      <div className="space-y-4">
        <PageHeader
          title={training.title}
          description={training.targetGroup ? `For ${training.targetGroup}.` : undefined}
          actions={
            <>
              {mayManage && (
                <EditTrainingDialog
                  key={`${training.id}:${training.updatedAt.getTime()}`}
                  fields={fields}
                  geography={geography}
                  initial={initial}
                />
              )}
              <Link href={fromLibrary ? returnTo : "/trainings"} className={buttonClass({ variant: "ghost" })}>
                {fromLibrary ? `Back to ${training.areaName ?? "the Library"}` : "Back to Trainings"}
              </Link>
            </>
          }
        />

        {training.notes ? (
          <p className="max-w-[75ch] whitespace-pre-line text-base leading-relaxed text-ink-muted">{training.notes}</p>
        ) : (
          <p className="max-w-[75ch] text-base leading-relaxed text-ink-muted">
            What this training covered, who ran it, and the material that went with it.
          </p>
        )}

        <ResourceChips
          trainingId={training.id}
          trainingTitle={training.title}
          resources={chips}
          canEdit={mayManage && (session.role === "SYSTEM_ADMIN" || training.createdById === session.sub || canReview)}
        />
      </div>

      {(notice || error) && (
        <p
          role="status"
          className={`rounded-control border px-4 py-3 text-sm font-medium ${
            error ? "border-danger/40 bg-danger/10 text-danger" : "border-primary/30 bg-primary/10 text-primary"
          }`}
        >
          {error ?? notice}
        </p>
      )}

      <section
        aria-label="Training summary"
        className="grid gap-4 rounded-card border border-hairline bg-surface p-6 shadow-panel sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">When</p>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
            <CalendarDays className="h-4 w-4 text-primary" aria-hidden />
            {dates}
          </p>
          {training.durationText && <p className="text-xs text-ink-muted">{training.durationText}</p>}
        </div>
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Where</p>
          <p className="flex items-start gap-1.5 text-sm font-semibold text-ink">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
            {place || "Not recorded yet"}
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Attendee count recorded</p>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Users className="h-4 w-4 text-primary" aria-hidden />
            {training.status === "COMPLETED" && training.attendeeCount !== null
              ? training.attendeeCount.toLocaleString("en-GB")
              : "Not recorded"}
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Register</p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{training.year}</Badge>
            <Badge variant={training.status === "CANCELLED" ? "danger" : training.status === "PLANNED" ? "success" : "default"}>
              {TRAINING_STATUS_LABELS[training.status]}
            </Badge>
          </div>
          <p className="text-xs text-ink-muted">
            Filed by {training.createdByName ?? "an administrator"} · {formatDateTime(training.createdAt)}
          </p>
        </div>
      </section>

      <ReviewPanel
        trainingId={training.id}
        title={training.title}
        reviewState={training.reviewState}
        reviewNote={training.reviewNote}
        reviewedByName={training.reviewedByName}
        canReview={canReview}
        correction={
          mayManage ? (
            <EditTrainingDialog
              key={`correction:${training.id}:${training.updatedAt.getTime()}`}
              fields={fields}
              geography={geography}
              initial={initial}
              correction
            />
          ) : undefined
        }
      />

      <TrainingResources
        trainingId={training.id}
        resources={training.resources}
        ceiling={storageCeiling()}
        canEdit={mayManage && (session.role === "SYSTEM_ADMIN" || training.createdById === session.sub || canReview)}
      />

      <TrainingRosterPanel
        trainingId={training.id}
        attendees={roster}
        attendeeCount={training.attendeeCount}
        canEdit={canManageRoster}
      />

      <Discussion
        trainingId={training.id}
        comments={comments.map((comment) => ({
          id: comment.id,
          body: comment.body,
          authorName: comment.authorName,
          authorRole: comment.authorRole,
          createdAtLabel: formatDateTime(comment.createdAt),
          canDelete: comment.authorId === session.sub || session.role === "SYSTEM_ADMIN",
        }))}
      />

      {mayManage ? (
        <>
          <section aria-labelledby="training-archive-heading" className="rounded-card border border-hairline bg-surface p-6 shadow-panel">
            <h2 id="training-archive-heading" className="text-sm font-bold text-ink">
              Withdraw this training
            </h2>
            <p className="mt-1 max-w-[70ch] text-sm leading-relaxed text-ink-muted">
              Archiving takes it out of Trainings and off the filters. The row, its audit entries and any
              attendance already recorded are kept — nothing is deleted.
            </p>
            <form action={archiveTrainingAction} className="mt-4">
              <input type="hidden" name="trainingId" value={training.id} />
              <button type="submit" className={buttonClass({ variant: "danger", size: "sm" })}>
                <Archive className="h-4 w-4" aria-hidden />
                Archive training
              </button>
            </form>
          </section>
        </>
      ) : null}
    </div>
  );
}
