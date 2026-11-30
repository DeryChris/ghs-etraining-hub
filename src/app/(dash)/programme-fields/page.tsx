import { Archive, GraduationCap, Layers, ListTree } from "lucide-react";
import Link from "next/link";
import { ActionDialog } from "@/components/ui/action-dialog";
import { buttonClass } from "@/components/ui/button";
import { DataUnavailable } from "@/components/ui/data-unavailable";
import { ListEmptyState } from "@/components/ui/empty-state";
import { hintClass, inputClass, labelClass } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ClassificationDirectory } from "@/components/programme/classification-directory";
import { mapLimit, withDeadline } from "@/lib/server/page-data";
import {
  assignAreaFacilitatorAction,
  createProgrammeAreaAction,
  createProgrammeFieldAction,
  deleteProgrammeAreaAction,
  deleteProgrammeFieldAction,
  setProgrammeAreaArchivedAction,
  setProgrammeFieldArchivedAction,
  unassignAreaFacilitatorAction,
  updateProgrammeAreaAction,
  updateProgrammeFieldAction,
} from "@/lib/server/actions/taxonomy";
import { requireRole } from "@/lib/server/rbac";
import {
  getClassificationOverview,
  listAssignableFacilitators,
  listProgrammeTaxonomy,
  type ClassificationOverview,
} from "@/lib/server/taxonomy-queries";
import type { ClassificationArea } from "@/lib/classification";

export const dynamic = "force-dynamic";

export const metadata = { title: "Programme Areas" };

function first(value: string | string[] | undefined): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/*
 * The four numbers, as compact cards rather than a strip of small print: they
 * are the answer to "how big is this thing", not a dashboard. Each one comes from
 * `getClassificationOverview`, one statement, and none of them counts the same
 * training twice — a record names one area and at most one field inside it.
 */
function OverviewCards({ overview }: { overview: ClassificationOverview }) {
  const cards = [
    {
      icon: ListTree,
      value: overview.activeAreas,
      label: "Programme Areas",
      note: overview.archivedAreas > 0 ? `${overview.archivedAreas} archived` : "all in use",
    },
    {
      icon: Layers,
      value: overview.activeFields,
      label: "Programme Fields",
      note: overview.archivedFields > 0 ? `${overview.archivedFields} archived` : "in the areas above",
    },
    {
      /*
       * The count of training records, not of classifications: the question this
       * card answers is "how many trainings are there". How many of them carry a
       * classification is the note, because a record imported from an old plan can
       * have none — and that is worth seeing rather than hiding in a bigger number.
       */
      icon: GraduationCap,
      value: overview.trainings,
      label: "Trainings",
      note:
        overview.classifiedTrainings === overview.trainings
          ? "all classified"
          : `${overview.classifiedTrainings} classified`,
    },
    {
      icon: Archive,
      value: overview.archivedAreas + overview.archivedFields,
      label: "Archived",
      note: `${overview.archivedAreas} area${overview.archivedAreas === 1 ? "" : "s"} · ${overview.archivedFields} field${overview.archivedFields === 1 ? "" : "s"}`,
    },
  ];

  return (
    <section aria-label="Classification totals" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="flex items-start gap-3 rounded-card border border-hairline bg-surface p-4 shadow-panel"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary/10 text-primary">
              <Icon className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-xl font-bold leading-tight text-ink">{card.value}</p>
              <p className="text-xs font-semibold text-ink">{card.label}</p>
              <p className="mt-0.5 text-[11px] text-ink-muted">{card.note}</p>
            </div>
          </div>
        );
      })}
    </section>
  );
}

export default async function ProgrammeFieldsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole(["SYSTEM_ADMIN"]);

  const query = await searchParams;
  const notice = first(query.notice);
  const error = first(query.error);
  const focusField = first(query.field);

  const loaded = await withDeadline("programme-fields", () =>
    mapLimit([listProgrammeTaxonomy, getClassificationOverview, listAssignableFacilitators]),
  );
  if (!loaded.ok) {
    return (
      <DataUnavailable
        title="Programme Areas did not load"
        description="The programme taxonomy could not be read in time. Nothing was changed."
        requestId={loaded.requestId}
      />
    );
  }
  const [taxonomy, overview, assignable] = loaded.data;

  // The stored names are legacy: `programme_fields` holds the parent Programme
  // Areas. The page speaks the public vocabulary from here down.
  const areas: ClassificationArea[] = taxonomy.map((area) => ({
    id: area.id,
    code: area.code,
    name: area.name,
    description: area.description,
    isArchived: area.isArchived,
    directTrainingCount: area.directTrainingCount,
    trainingCount: area.trainingCount,
    fields: area.areas.map((field) => ({
      id: field.id,
      code: field.code,
      name: field.name,
      description: field.description,
      isArchived: field.isArchived,
      trainingCount: field.trainingCount,
      fileCount: field.fileCount,
      people: field.facilitators,
    })),
  }));
  /*
   * The actions send the administrator back with `?field=<id>`: the row they
   * changed, or the Programme Area itself for an area-level action. Either way
   * the card is opened and the row scrolled to.
   */
  const focusArea = focusField
    ? (areas.find((area) => area.id === focusField) ??
      areas.find((area) => area.fields.some((field) => field.id === focusField)) ??
      null)
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Programme Areas"
        description="Organise the Programme Areas and the specialised fields inside them — the vocabulary every training activity in the Upper West Region is classified with."
        actions={
          <ActionDialog
            label={
              <>
                <span aria-hidden>+</span> Add Programme Area
              </>
            }
            title="Add Programme Area"
            description="Create a parent category for organising related Programme Fields."
            variant="primary"
            buttonSize="md"
          >
            <form action={createProgrammeFieldAction} className="grid gap-3">
              <div>
                <label htmlFor="new-area-name" className={labelClass}>
                  Programme Area name <span className="text-danger">*</span>
                </label>
                <input
                  id="new-area-name"
                  name="name"
                  required
                  minLength={2}
                  maxLength={120}
                  placeholder="Enter programme area name"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="new-area-code" className={labelClass}>
                  Programme Area code
                </label>
                <input
                  id="new-area-code"
                  name="code"
                  maxLength={24}
                  placeholder="Enter a unique code, or leave it empty"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="new-area-description" className={labelClass}>
                  Description
                </label>
                <input id="new-area-description" name="description" maxLength={280} className={inputClass} />
              </div>
              <p className={hintClass}>
                Leave the code empty and one is generated from the name. Codes are stable: they appear in exports and
                cannot be edited afterwards.
              </p>
              <button type="submit" className={buttonClass()}>
                Create Programme Area
              </button>
            </form>
          </ActionDialog>
        }
      />

      <Notice notice={notice} error={error} />

      <OverviewCards overview={overview} />

      {areas.length === 0 ? (
        <ListEmptyState
          title="No Programme Areas yet"
          description="Create a Programme Area to begin organising the Programme Fields used to classify training records."
        />
      ) : (
        <ClassificationDirectory
          areas={areas}
          assignable={assignable}
          focusAreaId={focusArea?.id ?? null}
          focusFieldId={focusField}
          /*
           * The directory is a client component, so the server actions are handed
           * to it as references. The names are the public vocabulary: a `field` is
           * a child Programme Field (`programme_areas`), an `area` is the parent.
           */
          actions={{
            createArea: createProgrammeFieldAction,
            createField: createProgrammeAreaAction,
            updateArea: updateProgrammeFieldAction,
            updateField: updateProgrammeAreaAction,
            archiveArea: setProgrammeFieldArchivedAction,
            archiveField: setProgrammeAreaArchivedAction,
            deleteArea: deleteProgrammeFieldAction,
            deleteField: deleteProgrammeAreaAction,
            assignPerson: assignAreaFacilitatorAction,
            unassignPerson: unassignAreaFacilitatorAction,
          }}
        />
      )}

      <section className="rounded-card border border-hairline bg-surface p-4 text-xs leading-relaxed text-ink-muted shadow-panel">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-ink">How archiving works here</h2>
        <p className="mt-1.5">
          A Programme Area is the parent; the Programme Fields inside it are what a training is filed under. Archiving
          either one takes it out of the training form without touching a single record: the trainings already filed
          keep their classification and still show it. Archiving a Programme Area takes its fields out of the form with
          it, because a field cannot be available inside an archived area — restoring the area brings back the fields
          that were not retired on their own. Deleting is offered only where nothing refers to the record; otherwise
          archive it.{" "}
          <Link href="/trainings" className="font-semibold text-primary hover:underline">
            See Trainings
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
