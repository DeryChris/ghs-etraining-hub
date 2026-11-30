/*
 * The Programme Area → Programme Field tree, and the ways the page narrows it.
 *
 * Kept out of the components and out of the server queries because it is the
 * part with rules in it: what "matches a search" means when the thing the
 * administrator typed is a *child*, which classifications count as archived, and
 * whether a field can still be chosen for a new training. The page draws what
 * this returns, and the tests below fix the rules.
 *
 * The stored names are the legacy ones — the `programme_fields` table holds the
 * parent Programme Areas and `programme_areas` holds the child Programme Fields.
 * Everything in this file uses the public vocabulary.
 */

export interface ClassificationPerson {
  /** The assignment row, not the person: it is what "remove" deletes. */
  id: string;
  fullName: string;
  staffId: string;
}

export interface ClassificationField {
  id: string;
  code: string;
  name: string;
  description: string | null;
  /** The field's own flag. A parent that is archived archives it in effect. */
  isArchived: boolean;
  /** Trainings filed directly under this field. */
  trainingCount: number;
  fileCount: number;
  people: ClassificationPerson[];
}

export interface ClassificationArea {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isArchived: boolean;
  /** Trainings filed on the area itself, with no field chosen. */
  directTrainingCount: number;
  /** Distinct trainings: child fields plus the ones filed on the area itself. */
  trainingCount: number;
  fields: ClassificationField[];
}

export type ClassificationState = "active" | "archived" | "archived-with-area";

/**
 * Archived is a property of the pair, not of one row.
 *
 * The page used to archive only the parent and leave the children looking
 * active, so an administrator could see "Archived" on the area and its fields
 * still offered for a new training. Rather than rewriting forty-one child rows
 * (and then having to guess which of them to bring back on a restore), the
 * child's state is derived from the parent every time it is read: archiving the
 * area archives everything inside it, restoring it brings back exactly the
 * fields that were not archived on their own.
 */
export function fieldState(field: Pick<ClassificationField, "isArchived">, areaArchived: boolean): ClassificationState {
  if (field.isArchived) return "archived";
  return areaArchived ? "archived-with-area" : "active";
}

/** Only a field that is active on its own and inside an active area may be chosen. */
export function isSelectable(field: Pick<ClassificationField, "isArchived">, areaArchived: boolean): boolean {
  return fieldState(field, areaArchived) === "active";
}

export function stateLabel(state: ClassificationState): string {
  return state === "active" ? "Active" : state === "archived" ? "Archived" : "Archived with its area";
}

export type ClassificationFilter = "all" | "with-fields" | "without-fields" | "with-trainings" | "archived";

export const CLASSIFICATION_FILTERS: { value: ClassificationFilter; label: string }[] = [
  { value: "all", label: "All active" },
  { value: "with-fields", label: "With fields" },
  { value: "without-fields", label: "Without fields" },
  { value: "with-trainings", label: "With trainings" },
  { value: "archived", label: "Archived" },
];

/** How many child rows a collapsed card shows before "Show all". */
export const FIELD_PREVIEW = 4;

const normalise = (value: string): string => value.trim().toLowerCase().replace(/\s+/g, " ");

function hit(value: string | null | undefined, query: string): boolean {
  return typeof value === "string" && normalise(value).includes(query);
}

export interface ClassificationEntry {
  area: ClassificationArea;
  /** The fields to render under this area, already narrowed by filter and archive state. */
  fields: ClassificationField[];
  /** Ids of the fields the query named, for the highlight. */
  matchedFieldIds: string[];
  /** The area itself matched by name or code — it is shown because of its own name. */
  areaMatched: boolean;
  /** Search results open themselves; the visitor does not have to hunt for the match. */
  open: boolean;
  /** How many more fields the card holds than it shows while collapsed. */
  hiddenFieldCount: number;
}

export interface ClassificationView {
  entries: ClassificationEntry[];
  /** Fields rendered across every entry. */
  fieldCount: number;
  archived: boolean;
}

/**
 * The directory the page shows for one search and one filter.
 *
 * Search is over both levels on purpose. Staff know the field — "Biomedical
 * Equipment" — far more often than they know which Programme Area it was filed
 * under, so a hit on a child returns its parent, opens it, and marks the child.
 * The parent's other fields come with it: a match is a place in the tree, not an
 * isolated row.
 */
export function buildClassificationView(
  areas: ClassificationArea[],
  options: { query?: string | null; filter?: ClassificationFilter; expandAreaIds?: string[] } = {},
): ClassificationView {
  const query = normalise(options.query ?? "");
  const filter = options.filter ?? "all";
  const expandedIds = new Set(options.expandAreaIds ?? []);
  const archived = filter === "archived";
  const entries: ClassificationEntry[] = [];

  for (const area of areas) {
    /*
     * Archived means archived *in effect*: an archived area's fields are listed
     * with it even though their own flag is clear, because that is what a person
     * restoring it needs to see they will be bringing back.
     */
    const fields = area.fields.filter((field) =>
      archived ? field.isArchived || area.isArchived : !field.isArchived,
    );

    if (archived) {
      // An archived area brings its fields with it; an active area appears only
      // because something inside it was archived on its own.
      if (!area.isArchived && fields.length === 0) continue;
    } else if (area.isArchived) {
      continue;
    }

    if (!archived) {
      if (filter === "with-fields" && fields.length === 0) continue;
      if (filter === "without-fields" && fields.length > 0) continue;
      if (filter === "with-trainings" && area.trainingCount === 0) continue;
    }

    const areaMatched = query.length > 0 && (hit(area.name, query) || hit(area.code, query));
    const matchedFieldIds =
      query.length === 0
        ? []
        : fields.filter((field) => hit(field.name, query) || hit(field.code, query)).map((field) => field.id);

    if (query.length > 0 && !areaMatched && matchedFieldIds.length === 0) continue;

    const matched = new Set(matchedFieldIds);
    const open = query.length > 0 && (areaMatched || matchedFieldIds.length > 0);
    /*
     * A search opens the card and shows every row: a match hidden behind
     * "Show all" is a match that was not shown. Without a search the card stays
     * compact, but never claims to hold only what it displays — the count and
     * the "Show all" button say otherwise.
     */
    const visible = open || expandedIds.has(area.id) ? fields : fields.slice(0, FIELD_PREVIEW);

    entries.push({
      area,
      fields: visible,
      matchedFieldIds: visible.filter((field) => matched.has(field.id)).map((field) => field.id),
      areaMatched,
      open,
      hiddenFieldCount: Math.max(0, fields.length - visible.length),
    });
  }

  return {
    entries,
    /*
     * Every field the view holds, not just the rows drawn: a card that shows four
     * of its seven fields is still seven fields in the sentence above it.
     */
    fieldCount: entries.reduce((total, entry) => total + entry.fields.length + entry.hiddenFieldCount, 0),
    archived,
  };
}

/** The sentence above the directory: how much of the tree the visitor is looking at. */
export function classificationSummary(view: ClassificationView, totalAreas: number): string {
  const areas = view.entries.length;
  const fields = view.fieldCount;
  if (view.archived) {
    return areas === 0 && fields === 0
      ? "Nothing archived"
      : `${areas} archived area${areas === 1 ? "" : "s"} · ${fields} archived field${fields === 1 ? "" : "s"}`;
  }
  if (areas === totalAreas && fields >= 0) {
    return `${areas} area${areas === 1 ? "" : "s"} · ${fields} field${fields === 1 ? "" : "s"}`;
  }
  return `${areas} of ${totalAreas} areas · ${fields} field${fields === 1 ? "" : "s"} shown`;
}
