import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, History, Users } from "lucide-react";
import type { TrainingFormValues } from "@/components/trainings/training-form";
import { EditTrainingDialog } from "@/components/trainings/edit-training-dialog";
import { ReviewPanel } from "@/components/trainings/review-panel";
import { TrainingResources } from "@/components/trainings/resources-panel";
import { Discussion } from "@/components/trainings/discussion";
import { TrainingRosterPanel } from "@/components/trainings/training-roster-panel";
import { TrainingActivity } from "@/components/trainings/training-activity";
import { CollapsibleCard } from "@/components/trainings/collapsible-card";
import { TrainingHero } from "@/components/trainings/training-hero";
import { TrainingSnapshot } from "@/components/trainings/training-snapshot";
import { SectionNav } from "@/components/trainings/section-nav";
import { createMaterialSignedUrl, storageCeiling } from "@/lib/server/file-storage";
import { buttonClass } from "@/components/ui/button";
import { DataUnavailable } from "@/components/ui/data-unavailable";
import { formatDate, formatDateTime } from "@/lib/format";
import { can } from "@/lib/rbac/capabilities";
import { mayReviewField, requireSession } from "@/lib/server/rbac";
import { grantsCoverTraining, programmeGrantsFor, trimOptionsToGrants } from "@/lib/server/programme-scope";
import { listGeography, listProgrammeFieldOptions } from "@/lib/server/taxonomy-queries";
import { getTraining, listTrainingActivity, listTrainingCommentWindow } from "@/lib/server/training-queries";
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
  // The review card is a working surface — a decision to take or a correction to
  // make. A member of staff already sees the outcome in the hero's chip, so the
  // card is not shown to them rather than shown disabled.
  const showReviewPanel = mayManage || canReview;
  // A row still in review is a private draft between its author and the unit
  // head. Anyone else who types the URL gets the same answer as a bad id.
  if (training.reviewState !== "PUBLISHED" && training.createdById !== session.sub && !canReview) notFound();

  /*
   * The conversation opens on its newest messages — the ones a reader came for —
   * and the rest are offered by number rather than cut away. `?messages=` widens
   * the window, so the state is in the URL and survives a reload or a share.
   */
  const requested = Number(typeof query.messages === "string" ? query.messages : "");
  const commentWindow = Number.isFinite(requested)
    ? Math.min(Math.max(Math.trunc(requested), 50), 500)
    : 50;
  const loadedComments = await withDeadline("trainings.comments", () =>
    listTrainingCommentWindow(training.id, commentWindow),
  );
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
  const comments = loadedComments.data.rows;
  const commentTotal = loadedComments.data.total;
  const earlierMessages = Math.max(commentTotal - comments.length, 0);

  /*
   * The history is supporting evidence like the roster: if the audit read fails the
   * record still opens. The panel then says it has no entries, which is the honest
   * reading of "I could not fetch them" only because the trail is append-only and
   * empty means empty — so a failed read is reported rather than drawn as an empty
   * timeline.
   */
  const loadedActivity = await withDeadline("trainings.activity", () => listTrainingActivity(training.id));
  const activity = loadedActivity.ok ? loadedActivity.data : [];
  const activityFailed = !loadedActivity.ok;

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


  /*
   * Reading and managing are two experiences on one record. The hero is the
   * reading half: what the training was, when and where, and whether it is live.
   * Everything that changes it lives behind the actions menu or inside the
   * section that owns it, and only appears for somebody allowed to use it.
   */
  const namedCount = roster.length;
  const canEditRecord =
    mayManage && (session.role === "SYSTEM_ADMIN" || training.createdById === session.sub || canReview);
  const backHref = fromLibrary ? returnTo : "/trainings";
  const backLabel = fromLibrary ? `Back to ${training.areaName ?? "the Library"}` : "Back to Trainings";

  const details: { label: string; value: string }[] = [
    { label: "Training date", value: dates },
    { label: "Duration", value: training.durationText ?? "Not recorded" },
    { label: "Facility", value: training.facilityName ?? training.venue ?? "Not recorded" },
    { label: "Sub-district", value: training.subDistrictName ?? "Not recorded" },
    { label: "District", value: training.districtName ?? "Not recorded" },
    { label: "Region", value: training.regionName ?? "Not recorded" },
    { label: "Programme Area", value: training.fieldName ?? "Not classified" },
    { label: "Programme Field", value: training.areaName ?? "Not classified" },
    { label: "Year", value: String(training.year) },
    {
      label: "Attendee count",
      value: training.attendeeCount === null ? "Not recorded" : `${training.attendeeCount.toLocaleString("en-GB")} recorded`,
    },
    { label: "Named on the roster", value: `${namedCount}` },
    { label: "Filed by", value: training.createdByName ?? "Not recorded" },
    { label: "Filed on", value: formatDateTime(training.createdAt) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="text-sm text-ink-muted">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link href="/trainings" className="hover:text-ink">
                Trainings
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="max-w-[38ch] truncate text-ink">
              {training.title}
            </li>
          </ol>
        </nav>
        <Link href={backHref} className={buttonClass({ variant: "ghost", size: "sm" })}>
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {backLabel}
        </Link>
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

      <TrainingHero
        trainingId={training.id}
        title={training.title}
        areaName={training.fieldName}
        targetGroup={training.targetGroup}
        dates={dates}
        place={place}
        status={training.status}
        reviewState={training.reviewState}
        coverSrc={coverSrc}
        canEdit={canEditRecord}
        canArchive={mayManage}
        editDialog={
          mayManage ? (
            <EditTrainingDialog
              key={`${training.id}:${training.updatedAt.getTime()}`}
              fields={fields}
              geography={geography}
              initial={initial}
            />
          ) : undefined
        }
      />

      <TrainingSnapshot
        durationText={training.durationText}
        attendeeCount={training.attendeeCount}
        namedCount={namedCount}
        resourceCount={training.resources.length}
        place={place}
        year={training.year}
      />

      <SectionNav
        items={[
          { id: "overview", label: "Overview" },
          { id: "resources", label: "Resources", count: training.resources.length },
          { id: "attendance", label: "Attendance", count: namedCount },
          { id: "activity", label: "Activity" },
          { id: "discussion", label: "Discussion", count: comments.length },
        ]}
      />

      <section id="overview" aria-labelledby="overview-heading" className="scroll-mt-40 space-y-5">
        <h2 id="overview-heading" className="text-lg font-bold text-ink">
          Overview
        </h2>

        <div
          className={
            showReviewPanel
              ? "grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]"
              : "grid gap-5"
          }
        >
          <div className="space-y-5">
            <section aria-labelledby="about-heading" className="rounded-card border border-hairline bg-surface p-5 shadow-panel sm:p-6">
              <h3 id="about-heading" className="text-sm font-bold uppercase tracking-[0.12em] text-ink-muted">
                About this training
              </h3>
              <p className="mt-3 max-w-[92ch] whitespace-pre-line text-base leading-relaxed text-ink">
                {training.notes ?? "No additional description has been provided for this training."}
              </p>

              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Intended audience</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-ink">
                    {training.targetGroup ?? "Not recorded"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Classification</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-ink">
                    {training.fieldName ?? "Not classified"}
                    {training.areaName && (
                      <span className="font-normal text-ink-muted"> · {training.areaName}</span>
                    )}
                  </dd>
                </div>
              </dl>
            </section>

            <section aria-labelledby="details-heading" className="rounded-card border border-hairline bg-surface p-5 shadow-panel sm:p-6">
              <h3 id="details-heading" className="text-sm font-bold uppercase tracking-[0.12em] text-ink-muted">
                Training information
              </h3>
              <dl className="mt-3 grid gap-x-8 gap-y-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {details.map((row) => (
                  <div key={row.label} className="flex items-baseline justify-between gap-4 border-b border-hairline/60 pb-2 last:border-0">
                    <dt className="text-[13px] text-ink-muted">{row.label}</dt>
                    <dd className="text-right text-[13px] font-semibold text-ink">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>

          {showReviewPanel && (
            <div className="space-y-5">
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
            </div>
          )}
        </div>
      </section>

      <div id="resources" className="scroll-mt-40 lg:max-w-4xl">
        <TrainingResources
          trainingId={training.id}
          trainingTitle={training.title}
          resources={training.resources}
          ceiling={storageCeiling()}
          canEdit={canEditRecord}
        />
      </div>

      <CollapsibleCard
        anchorId="attendance"
        title="Attendance"
        icon={Users}
        summary={
          training.attendeeCount === null
            ? `${namedCount} named on the roster; no head count was recorded.`
            : `${namedCount} named on the roster · ${training.attendeeCount} counted at the session.`
        }
      >
        <TrainingRosterPanel
          trainingId={training.id}
          attendees={roster}
          attendeeCount={training.attendeeCount}
          canEdit={canManageRoster}
        />
      </CollapsibleCard>

      <CollapsibleCard
        anchorId="activity"
        title="Activity"
        icon={History}
        summary={
          activityFailed
            ? "The history could not be read."
            : activity.length === 0
              ? "No entries yet."
              : `${activity.length} recorded ${activity.length === 1 ? "entry" : "entries"}, newest first.`
        }
      >
        <TrainingActivity entries={activity} unavailable={activityFailed} />
      </CollapsibleCard>

      <div id="discussion" className="scroll-mt-40">
        <Discussion
          trainingId={training.id}
          total={commentTotal}
          earlierMessages={earlierMessages}
          showAllHref={`/trainings/${training.id}?messages=500#discussion`}
          comments={comments.map((comment) => ({
            id: comment.id,
            body: comment.body,
            authorName: comment.authorName,
            authorRole: comment.authorRole,
            createdAtLabel: formatDateTime(comment.createdAt),
            canDelete: comment.authorId === session.sub || session.role === "SYSTEM_ADMIN",
          }))}
        />
      </div>
    </div>
  );
}
