"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  Info,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { ActionDialog } from "@/components/ui/action-dialog";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Dialog } from "@/components/ui/dialog";
import { FieldTileIcon } from "@/components/ui/field-tile-icon";
import { hintClass, inputClass, labelClass } from "@/components/ui/input";
import { RowMenu } from "@/components/ui/row-menu";
import { Select } from "@/components/ui/select";
import {
  CLASSIFICATION_FILTERS,
  buildClassificationView,
  classificationSummary,
  fieldState,
  type ClassificationArea,
  type ClassificationEntry,
  type ClassificationField,
  type ClassificationFilter,
} from "@/lib/classification";

/*
 * The Programme Area directory.
 *
 * Ten parent cards, two to a row on a desk, and nothing expands inside them: a
 * card is a summary with a menu, and the Programme Fields it holds live in a
 * right-side drawer that slides over the page. Expanding a card pushed the ones
 * beside and below it around, changed the page's height by several screens, and
 * put a form's worth of controls back into the middle of a list the moment it was
 * opened. A drawer is the same information in a place of its own, and it closes
 * with everything it opened.
 *
 * The search is the part staff actually use: they know the field, not the area it
 * was filed under, so a hit on a child brings up its parent card with the matching
 * fields named on it, each one opening the drawer at that row.
 *
 * Server actions are passed in by the page (see `ClassificationActions`) rather
 * than imported here, so this file holds no server graph and the click tests can
 * stub every write. Panels are rendered by the card, never by the row menu that
 * opens them: the menu unmounts the moment an item is chosen.
 */

type Assignable = { id: string; fullName: string; staffId: string };

/** Which panel an area card currently has open. One at a time, by construction. */
type AreaPanel = "fields" | "edit" | "addField" | "archive" | "remove" | null;
/** The same, for one Programme Field row inside the drawer. */
type FieldPanel = "details" | "edit" | "people" | "archive" | "remove" | null;

export interface ClassificationActions {
  createArea: (formData: FormData) => void | Promise<void>;
  createField: (formData: FormData) => void | Promise<void>;
  updateArea: (formData: FormData) => void | Promise<void>;
  updateField: (formData: FormData) => void | Promise<void>;
  archiveArea: (formData: FormData) => void | Promise<void>;
  archiveField: (formData: FormData) => void | Promise<void>;
  deleteArea: (formData: FormData) => void | Promise<void>;
  deleteField: (formData: FormData) => void | Promise<void>;
  assignPerson: (formData: FormData) => void | Promise<void>;
  unassignPerson: (formData: FormData) => void | Promise<void>;
}

const ActionsContext = createContext<ClassificationActions | null>(null);

function useActions(): ClassificationActions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error("ClassificationDirectory must provide its actions.");
  return actions;
}

const many = (n: number, one: string, plural = `${one}s`) => `${n} ${n === 1 ? one : plural}`;

function MenuItem({
  onSelect,
  icon,
  danger = false,
  disabled = false,
  title,
  children,
}: {
  onSelect?: () => void;
  icon: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  title?: string;
  children: ReactNode;
}) {
  const tone = disabled
    ? "cursor-not-allowed text-ink-muted/60"
    : danger
      ? "text-danger hover:bg-rose-400/10"
      : "text-ink hover:bg-surface-2";
  return (
    <button
      type="button"
      role="menuitem"
      onClick={disabled ? undefined : onSelect}
      disabled={disabled}
      aria-disabled={disabled || undefined}
      title={title}
      className={`flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-left text-sm font-semibold transition-colors duration-fast ${tone}`}
    >
      {icon}
      {children}
    </button>
  );
}

function MenuDivider() {
  return <div role="separator" className="my-1 border-t border-hairline" />;
}

export function ClassificationDirectory({
  areas,
  assignable,
  actions,
  focusAreaId,
  focusFieldId,
}: {
  areas: ClassificationArea[];
  assignable: Assignable[];
  actions: ClassificationActions;
  /** From `?field=`, after an action sent the administrator back to a row. */
  focusAreaId?: string | null;
  focusFieldId?: string | null;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ClassificationFilter>("all");

  // Back from an action on a row: the card it belongs to is on screen, and its
  // drawer is the thing that opens.
  useEffect(() => {
    if (!focusAreaId) return;
    document.getElementById(`area-${focusAreaId}`)?.scrollIntoView({ block: "center" });
  }, [focusAreaId]);

  const view = useMemo(() => buildClassificationView(areas, { query, filter }), [areas, query, filter]);

  const narrowed = query.trim().length > 0 || filter !== "all";
  const clearAll = () => {
    setQuery("");
    setFilter("all");
  };

  return (
    <ActionsContext.Provider value={actions}>
      <section aria-label="Programme Areas" className="space-y-4">
        <div className="rounded-card border border-hairline bg-surface p-3 shadow-panel sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search programme areas or fields..."
                aria-label="Search programme areas or fields"
                className={`${inputClass} h-11 pl-10 pr-10`}
              />
              {query.length > 0 && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-ink-muted hover:bg-surface-2 hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter classifications">
              {CLASSIFICATION_FILTERS.map((option) => {
                const active = filter === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setFilter(option.value)}
                    aria-pressed={active}
                    className={buttonClass({
                      variant: active ? "primary" : "ghost",
                      size: "sm",
                      className: active ? "" : "border border-hairline",
                    })}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-hairline pt-3">
            <p className="text-xs text-ink-muted" aria-live="polite">
              {classificationSummary(view, areas.length)}
            </p>
            {narrowed && (
              <button
                type="button"
                onClick={clearAll}
                className={buttonClass({ variant: "ghost", size: "sm", className: "ml-auto" })}
              >
                Clear all
              </button>
            )}
          </div>
        </div>

        {view.entries.length === 0 ? (
          <div className="rounded-card border border-dashed border-hairline bg-surface p-8 text-center">
            <h2 className="text-base font-bold text-ink">
              {view.archived ? "No archived classifications" : "No matching classifications found"}
            </h2>
            <p className="mx-auto mt-1 max-w-prose text-sm text-ink-muted">
              {view.archived
                ? "Archived Programme Areas and Programme Fields appear here. Archiving keeps them on the trainings already filed under them."
                : "Try a different name or code — searching a Programme Field also finds the Programme Area it belongs to."}
            </p>
            {narrowed && (
              <button
                type="button"
                onClick={clearAll}
                className={buttonClass({ variant: "secondary", size: "sm", className: "mt-4" })}
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          <ul className="grid items-start gap-4 lg:grid-cols-2">
            {view.entries.map((entry) => (
              <li key={entry.area.id}>
                <AreaCard
                  entry={entry}
                  assignable={assignable}
                  initiallyOpen={entry.area.id === focusAreaId}
                  focusFieldId={entry.area.id === focusAreaId ? (focusFieldId ?? null) : null}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </ActionsContext.Provider>
  );
}

function AreaCard({
  entry,
  assignable,
  initiallyOpen,
  focusFieldId,
}: {
  entry: ClassificationEntry;
  assignable: Assignable[];
  /** The drawer opens itself once, when an action sent the administrator here. */
  initiallyOpen: boolean;
  focusFieldId: string | null;
}) {
  const area = entry.area;
  const [panel, setPanel] = useState<AreaPanel>(initiallyOpen ? "fields" : null);
  /** The row to bring into view the next time the drawer opens — a ref, because
   *  it is an instruction to the DOM, not something the page renders. */
  const scrollTo = useRef<string | null>(initiallyOpen ? focusFieldId : null);

  const activeFields = area.fields.filter((field) => fieldState(field, area.isArchived) === "active").length;
  const archivedFields = area.fields.filter((field) => field.isArchived).length;
  /** An archived area is described by what it holds, not by what is active inside it. */
  const fieldCount = area.isArchived ? area.fields.length : activeFields;
  const canDelete = area.fields.length === 0 && area.trainingCount === 0;
  const matchedFields = entry.fields.filter((field) => entry.matchedFieldIds.includes(field.id));

  // An anchor for one row of a long drawer: open it, then bring the row into view.
  useEffect(() => {
    if (panel !== "fields") return;
    const id = scrollTo.current;
    if (!id) return;
    scrollTo.current = null;
    document.getElementById(`field-${id}`)?.scrollIntoView({ block: "center" });
  }, [panel]);

  const openAt = (fieldId?: string) => {
    scrollTo.current = fieldId ?? null;
    setPanel("fields");
  };

  return (
    <article
      id={`area-${area.id}`}
      className={`rounded-card border bg-surface shadow-panel ${
        entry.areaMatched ? "border-primary/50" : "border-hairline"
      }`}
    >
      <div className="flex items-start gap-2 p-4">
        <FieldTileIcon code={area.code} size={38} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] font-semibold tracking-wide text-ink-muted">{area.code}</p>
          <h2 className="mt-0.5 flex flex-wrap items-center gap-2 text-base font-bold text-ink">
            {area.name}
            {area.isArchived && <Badge variant="warn">Archived</Badge>}
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            {many(fieldCount, "Programme Field")} · {many(area.trainingCount, "training")}
            {area.directTrainingCount > 0 && ` · ${area.directTrainingCount} on the area itself`}
          </p>
        </div>

        <RowMenu label={`Actions for ${area.name}`}>
          <MenuItem icon={<Layers className="h-4 w-4" aria-hidden />} onSelect={() => openAt()}>
            View Programme Fields
          </MenuItem>
          <MenuItem icon={<Pencil className="h-4 w-4" aria-hidden />} onSelect={() => setPanel("edit")}>
            Edit Programme Area
          </MenuItem>
          <MenuItem icon={<Plus className="h-4 w-4" aria-hidden />} onSelect={() => setPanel("addField")}>
            Add Programme Field
          </MenuItem>
          <MenuDivider />
          <MenuItem
            icon={
              area.isArchived ? (
                <ArchiveRestore className="h-4 w-4" aria-hidden />
              ) : (
                <Archive className="h-4 w-4" aria-hidden />
              )
            }
            onSelect={() => setPanel("archive")}
          >
            {area.isArchived ? "Restore Programme Area" : "Archive Programme Area"}
          </MenuItem>
          <MenuItem
            icon={<Trash2 className="h-4 w-4" aria-hidden />}
            danger
            disabled={!canDelete}
            title={
              canDelete
                ? undefined
                : area.fields.length > 0
                  ? `Still holds ${many(area.fields.length, "Programme Field")} — archive it instead.`
                  : `Still classifies ${many(area.trainingCount, "training")} — archive it instead.`
            }
            onSelect={() => setPanel("remove")}
          >
            Delete Programme Area
          </MenuItem>
        </RowMenu>
      </div>

      {matchedFields.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-hairline px-4 py-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Found</span>
          {matchedFields.slice(0, 4).map((field) => (
            <button
              key={field.id}
              type="button"
              onClick={() => openAt(field.id)}
              className="rounded-full border border-primary/30 bg-primary/5 px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary/10"
            >
              {field.name}
            </button>
          ))}
          {matchedFields.length > 4 && (
            <span className="text-xs text-ink-muted">+{matchedFields.length - 4} more</span>
          )}
        </div>
      )}

      <div className="border-t border-hairline px-4 py-2">
        <button
          type="button"
          onClick={() => openAt()}
          className="flex w-full items-center justify-between gap-2 rounded-control px-1 py-1.5 text-sm font-semibold text-ink transition-colors duration-fast hover:text-primary"
        >
          <span className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-ink-muted" aria-hidden />
            View {many(fieldCount, "Programme Field")}
          </span>
          <ChevronRight className="h-4 w-4 text-ink-muted" aria-hidden />
        </button>
      </div>

      <AreaFieldsDrawer
        area={area}
        entry={entry}
        assignable={assignable}
        open={panel === "fields"}
        onOpenChange={(next) => setPanel(next ? "fields" : null)}
        archivedFields={archivedFields}
        onAddField={() => setPanel("addField")}
      />
      <AreaOverlays area={area} panel={panel} onPanelChange={setPanel} canDelete={canDelete} />
    </article>
  );
}

function AreaFieldsDrawer({
  area,
  entry,
  assignable,
  open,
  onOpenChange,
  archivedFields,
  onAddField,
}: {
  area: ClassificationArea;
  entry: ClassificationEntry;
  assignable: Assignable[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  archivedFields: number;
  onAddField: () => void;
}) {
  const peopleCount = area.fields.reduce((total, field) => total + field.people.length, 0);

  return (
    <Dialog
      size="md"
      presentation="drawer"
      title={area.name}
      description={`Programme Area · ${area.code}`}
      open={open}
      onOpenChange={onOpenChange}
    >
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-2">
          {[
            { label: "Programme Fields", value: String(area.fields.length) },
            { label: "Trainings", value: String(area.trainingCount) },
            { label: "Filed on the area itself", value: String(area.directTrainingCount) },
            { label: "People assigned", value: String(peopleCount) },
          ].map((row) => (
            <div key={row.label} className="rounded-control border border-hairline bg-surface-2/50 px-3 py-2">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{row.label}</dt>
              <dd className="mt-1 text-sm font-semibold text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>

        {area.description && <p className="text-sm leading-relaxed text-ink-muted">{area.description}</p>}

        {area.isArchived && (
          <p className="rounded-control border border-warn/40 bg-warn/10 px-3 py-2 text-xs leading-relaxed text-warn">
            This Programme Area is archived, so nothing inside it can be chosen for a new training. Restoring the area
            brings back the fields that were not retired on their own.
          </p>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-hairline pt-4">
          <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <Layers className="h-3.5 w-3.5" aria-hidden />
            Programme Fields ({entry.fields.length})
          </h3>
          <button
            type="button"
            onClick={onAddField}
            className="flex items-center gap-1.5 rounded-control px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/10"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add
          </button>
        </div>

        {entry.fields.length === 0 ? (
          <p className="rounded-control border border-dashed border-hairline px-3 py-4 text-sm text-ink-muted">
            {area.fields.length === 0
              ? "This Programme Area does not have any child fields yet."
              : archivedFields === area.fields.length
                ? "Every Programme Field in this Programme Area is archived. They are listed under Archived."
                : "No Programme Fields of this Programme Area match the filter."}
          </p>
        ) : (
          <ul className="space-y-1.5">
            {entry.fields.map((field) => (
              <FieldRow
                key={field.id}
                area={area}
                field={field}
                matched={entry.matchedFieldIds.includes(field.id)}
                assignable={assignable}
              />
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

function AreaOverlays({
  area,
  panel,
  onPanelChange,
  canDelete,
}: {
  area: ClassificationArea;
  panel: AreaPanel;
  onPanelChange: (panel: AreaPanel) => void;
  canDelete: boolean;
}) {
  const actions = useActions();
  /** Open state and change handler for one of this card's panels. */
  const control = (key: Exclude<AreaPanel, null>) => ({
    open: panel === key,
    onOpenChange: (next: boolean) => onPanelChange(next ? key : null),
  });

  return (
    <>
      <ActionDialog
        size="sm"
        title="Edit Programme Area"
        description="The code is fixed: it appears in exports and is the seeder's natural key."
        {...control("edit")}
      >
        <form action={actions.updateArea} className="grid gap-3">
          <input type="hidden" name="id" value={area.id} />
          <div>
            <label htmlFor={`area-name-${area.id}`} className={labelClass}>
              Programme Area name
            </label>
            <input
              id={`area-name-${area.id}`}
              name="name"
              required
              minLength={2}
              maxLength={120}
              defaultValue={area.name}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor={`area-description-${area.id}`} className={labelClass}>
              Description
            </label>
            <input
              id={`area-description-${area.id}`}
              name="description"
              maxLength={280}
              defaultValue={area.description ?? ""}
              className={inputClass}
            />
          </div>
          <p className={hintClass}>
            The code <span className="font-mono">{area.code}</span> is stable and cannot be edited: it appears in
            exports and in the seeder’s natural key.
          </p>
          <button type="submit" className={buttonClass({ variant: "secondary", size: "sm" })}>
            Save Programme Area
          </button>
        </form>
      </ActionDialog>

      <ActionDialog
        size="sm"
        title={`Add a Programme Field to ${area.name}`}
        description="Programme Fields are what a training is filed under inside the Programme Area. The parent is fixed here so a field cannot be created in the wrong place."
        {...control("addField")}
      >
        <form action={actions.createField} className="grid gap-3">
          <input type="hidden" name="fieldId" value={area.id} />
          <p className="rounded-control border border-hairline bg-surface-2/50 px-3 py-2 text-xs text-ink-muted">
            Parent Programme Area: <span className="font-semibold text-ink">{area.name}</span>
          </p>
          <div>
            <label htmlFor={`new-field-name-${area.id}`} className={labelClass}>
              Programme Field name <span className="text-danger">*</span>
            </label>
            <input
              id={`new-field-name-${area.id}`}
              name="name"
              required
              minLength={2}
              maxLength={120}
              placeholder="Enter programme field name"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor={`new-field-code-${area.id}`} className={labelClass}>
              Code
            </label>
            <input
              id={`new-field-code-${area.id}`}
              name="code"
              maxLength={24}
              placeholder={`Generated, e.g. ${area.code}-01`}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor={`new-field-description-${area.id}`} className={labelClass}>
              Description
            </label>
            <input id={`new-field-description-${area.id}`} name="description" maxLength={280} className={inputClass} />
          </div>
          <p className={hintClass}>Leave the code empty and the next free {area.code}-NN is generated for you.</p>
          <button type="submit" className={buttonClass({ size: "sm" })}>
            Add Programme Field
          </button>
        </form>
      </ActionDialog>

      <ConfirmAction
        title={area.isArchived ? "Restore Programme Area?" : "Archive Programme Area?"}
        description={
          area.isArchived
            ? "The area and the Programme Fields that were not archived on their own become available again for new trainings."
            : "The area stops being offered for new training classifications."
        }
        confirmLabel={area.isArchived ? "Restore area" : "Archive area"}
        action={actions.archiveArea}
        fields={{ id: area.id, archived: area.isArchived ? "false" : "true" }}
        variant={area.isArchived ? "secondary" : "danger"}
        {...control("archive")}
      >
        <div className="space-y-2 text-sm leading-relaxed text-ink-muted">
          <p>
            {area.isArchived ? (
              <>
                Restoring brings back{" "}
                {many(area.fields.filter((field) => !field.isArchived).length, "Programme Field")}. A field that was
                archived on its own stays archived.
              </>
            ) : (
              <>
                Its <span className="font-semibold text-ink">{many(area.fields.length, "Programme Field")}</span> stop
                being selectable at the same time — a field cannot be available inside an archived area.
              </>
            )}
          </p>
          <p>
            The {many(area.trainingCount, "training")} already filed under this area keep their classification. Nothing
            is deleted, and restoring returns it to the training form.
          </p>
        </div>
      </ConfirmAction>

      {canDelete && (
        <ConfirmAction
          title={`Delete ${area.name}?`}
          description="This removes the Programme Area from the database. It is only offered because nothing refers to it."
          confirmLabel="Delete Programme Area"
          action={actions.deleteArea}
          fields={{ id: area.id }}
          {...control("remove")}
        >
          <p className="rounded-control border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
            Nothing is filed under it and it holds no Programme Fields, so no training loses a classification. Unlike
            archiving, this cannot be undone.
          </p>
        </ConfirmAction>
      )}
    </>
  );
}

function FieldRow({
  area,
  field,
  matched,
  assignable,
}: {
  area: ClassificationArea;
  field: ClassificationField;
  matched: boolean;
  assignable: Assignable[];
}) {
  const actions = useActions();
  const [panel, setPanel] = useState<FieldPanel>(null);
  const control = (key: Exclude<FieldPanel, null>) => ({
    open: panel === key,
    onOpenChange: (next: boolean) => setPanel(next ? key : null),
  });
  const state = fieldState(field, area.isArchived);
  const archivedWithArea = state === "archived-with-area";
  const isArchived = state !== "active";
  const canDelete = !isArchived && field.trainingCount === 0 && field.people.length === 0;

  return (
    <li
      id={`field-${field.id}`}
      className={`rounded-control border-l-2 px-3 py-2 ${
        matched
          ? "border-l-primary border-y border-r border-y-primary/30 border-r-primary/30 bg-primary/5"
          : "border-l-primary/25 border-y border-r border-hairline bg-surface-2/40"
      }`}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
            {field.name}
            {matched && <Badge variant="success">Matched</Badge>}
            {isArchived && (
              <Badge variant="warn" title={archivedWithArea ? "Its Programme Area is archived" : undefined}>
                {archivedWithArea ? "Archived with its area" : "Archived"}
              </Badge>
            )}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">
            <span className="font-mono">{field.code}</span> · {many(field.trainingCount, "training")} ·{" "}
            {many(field.people.length, "person", "people")}
            {field.fileCount > 0 && ` · ${many(field.fileCount, "file")}`}
          </p>
        </div>

        <RowMenu label={`Actions for ${field.name}`}>
          <MenuItem icon={<Info className="h-4 w-4" aria-hidden />} onSelect={() => setPanel("details")}>
            View field details
          </MenuItem>
          <MenuItem icon={<Pencil className="h-4 w-4" aria-hidden />} onSelect={() => setPanel("edit")}>
            Edit Programme Field
          </MenuItem>
          <MenuItem icon={<Users className="h-4 w-4" aria-hidden />} onSelect={() => setPanel("people")}>
            People ({field.people.length})
          </MenuItem>
          <MenuDivider />
          <MenuItem
            icon={
              isArchived ? (
                <ArchiveRestore className="h-4 w-4" aria-hidden />
              ) : (
                <Archive className="h-4 w-4" aria-hidden />
              )
            }
            disabled={archivedWithArea}
            title={archivedWithArea ? "Restore its Programme Area first." : undefined}
            onSelect={() => setPanel("archive")}
          >
            {isArchived ? "Restore Programme Field" : "Archive Programme Field"}
          </MenuItem>
          <MenuItem
            icon={<Trash2 className="h-4 w-4" aria-hidden />}
            danger
            disabled={!canDelete}
            title={
              canDelete
                ? undefined
                : isArchived
                  ? "Archived — nothing is deleted while a record still refers to it."
                  : field.trainingCount > 0
                    ? `Still classifies ${many(field.trainingCount, "training")} — archive it instead.`
                    : "People are assigned to author in it — remove those assignments first."
            }
            onSelect={() => setPanel("remove")}
          >
            Delete Programme Field
          </MenuItem>
        </RowMenu>
      </div>

      <Dialog
        size="sm"
        title={field.name}
        description={`Programme Field · ${field.code}`}
        {...control("details")}
      >
        <dl className="grid grid-cols-2 gap-2">
          {[
            { label: "Programme Area", value: area.name },
            {
              label: "Status",
              value: state === "active" ? "Active" : state === "archived" ? "Archived" : "Archived with its area",
            },
            { label: "Trainings", value: String(field.trainingCount) },
            { label: "Files", value: String(field.fileCount) },
            { label: "People", value: String(field.people.length) },
          ].map((row) => (
            <div key={row.label} className="rounded-control border border-hairline bg-surface-2/50 px-3 py-2">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{row.label}</dt>
              <dd className="mt-1 text-sm font-semibold text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>
        {field.description && <p className="mt-3 text-sm leading-relaxed text-ink-muted">{field.description}</p>}
        <p className="mt-3 text-xs leading-relaxed text-ink-muted">
          Trainings filed under this field keep it even after it is archived: archiving removes it from the training
          form, not from the records.
        </p>
      </Dialog>

      <ActionDialog
        size="sm"
        title="Edit Programme Field"
        description={`Inside ${area.name}. The parent is fixed and the code is stable.`}
        {...control("edit")}
      >
        <form action={actions.updateField} className="grid gap-3">
          <input type="hidden" name="id" value={field.id} />
          <input type="hidden" name="fieldId" value={area.id} />
          <div>
            <label htmlFor={`field-name-${field.id}`} className={labelClass}>
              Programme Field name
            </label>
            <input
              id={`field-name-${field.id}`}
              name="name"
              required
              minLength={2}
              maxLength={120}
              defaultValue={field.name}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor={`field-description-${field.id}`} className={labelClass}>
              Description
            </label>
            <input
              id={`field-description-${field.id}`}
              name="description"
              maxLength={280}
              defaultValue={field.description ?? ""}
              className={inputClass}
            />
          </div>
          <p className={hintClass}>
            Code <span className="font-mono">{field.code}</span>. Moving a field to another Programme Area is not an
            ordinary edit: it would change what every training filed under it is called.
          </p>
          <button type="submit" className={buttonClass({ variant: "secondary", size: "sm" })}>
            Save Programme Field
          </button>
        </form>
      </ActionDialog>

      <Dialog
        size="sm"
        title={`People assigned to ${field.name}`}
        description={`Programme Field · ${field.code}`}
        {...control("people")}
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-ink-muted">
            These are the people who may author material in this Programme Field. It is an authoring scope, not a list
            of everyone who has attended a training in it.
          </p>

          {field.people.length === 0 ? (
            <p className="flex items-start gap-2 rounded-control border border-dashed border-hairline px-3 py-4 text-sm text-ink-muted">
              <UserRound className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              No people associated. People assigned to this Programme Field will appear here.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {field.people.map((person) => (
                <li
                  key={person.id}
                  className="flex items-center justify-between gap-3 rounded-control border border-hairline px-3 py-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink">{person.fullName}</span>
                    <span className="font-mono text-[11px] text-ink-muted">{person.staffId}</span>
                  </span>
                  <form action={actions.unassignPerson}>
                    <input type="hidden" name="id" value={person.id} />
                    <input type="hidden" name="fieldId" value={area.id} />
                    <button
                      type="submit"
                      className="rounded px-1.5 py-0.5 text-xs font-semibold text-danger hover:bg-rose-400/10"
                    >
                      Remove
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}

          <form action={actions.assignPerson} className="space-y-2 border-t border-hairline pt-4">
            <input type="hidden" name="areaId" value={field.id} />
            <input type="hidden" name="fieldId" value={area.id} />
            <label htmlFor={`assign-person-${field.id}`} className={labelClass}>
              Assign a person to this Programme Field
            </label>
            <Select
              id={`assign-person-${field.id}`}
              name="userId"
              required
              searchable
              placeholder="Choose a person..."
              options={assignable.map((person) => ({
                value: person.id,
                label: person.fullName,
                hint: person.staffId,
              }))}
            />
            <button type="submit" className={buttonClass({ variant: "secondary", size: "sm" })}>
              Assign
            </button>
          </form>
        </div>
      </Dialog>

      <ConfirmAction
        title={isArchived ? "Restore Programme Field?" : "Archive Programme Field?"}
        description={
          isArchived
            ? "It becomes available again for new training classifications."
            : "This field will no longer be available for new training classifications. Trainings already filed under it keep their classification."
        }
        confirmLabel={isArchived ? "Restore field" : "Archive field"}
        action={actions.archiveField}
        fields={{ id: field.id, fieldId: area.id, archived: isArchived ? "false" : "true" }}
        variant={isArchived ? "secondary" : "danger"}
        {...control("archive")}
      >
        <p className="rounded-control border border-hairline bg-surface-2/50 px-3 py-2 text-sm text-ink-muted">
          {many(field.trainingCount, "training")} already filed under it ·{" "}
          {isArchived
            ? "restoring only affects what may be chosen from now on."
            : "nothing is deleted, and it can be restored."}
        </p>
      </ConfirmAction>

      {canDelete && (
        <ConfirmAction
          title={`Delete ${field.name}?`}
          description="This removes the Programme Field from the database. It is only offered because nothing refers to it."
          confirmLabel="Delete Programme Field"
          action={actions.deleteField}
          fields={{ id: field.id, fieldId: area.id }}
          {...control("remove")}
        >
          <p className="rounded-control border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
            No training is filed under it and nobody is assigned to it, so nothing loses a classification. Unlike
            archiving, this cannot be undone.
          </p>
        </ConfirmAction>
      )}
    </li>
  );
}
