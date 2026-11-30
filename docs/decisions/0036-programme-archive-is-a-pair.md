# ADR‑0036 — Archiving a Programme Area archives the pair, not the child rows

**Status:** accepted · **Applies to:** `/programme-fields`, the training form,
`programme_fields` (parents) and `programme_areas` (children)

## Context

A Programme Area is the parent of several Programme Fields. Archiving one used to
flip a single boolean: `programme_fields.is_archived`. Nothing happened to the
children, so the page could show an area marked *Archived* with four fields that
looked active, and a restore had nothing to undo.

The obvious repair — cascade the flag to the children — creates a worse problem.
Some fields are retired on their own, long before their area; a later restore of
the area cannot tell which children it archived from which were already archived,
because both now read `is_archived = true`. Restoring everything resurrects
retired fields; restoring nothing leaves active fields inside an archived parent —
the contradictory state this ADR exists to prevent. Remembering the distinction
would mean a new column on a reference table, or re-deriving intent from the audit
trail, both of which are more risk than the feature is worth.

## Decision

**Archived is a property of the pair, computed on read.**

`lib/classification.ts` exposes `fieldState(field, areaArchived)` and
`isSelectable(field, areaArchived)`. A Programme Field is available for a new
training only when its own flag is clear **and** its parent's is. Archiving an
area therefore removes its fields from every picker without writing to them, and
restoring it returns exactly the fields that were not retired individually.

The rule is enforced at every layer:

* `loadProgrammeFieldOptions` already drops archived parents, so the training form
  never offers their children; the page and the archived view use `fieldState`.
* `resolveReferences` in `actions/trainings.ts` re-reads the pair from the
  database and refuses an archived classification on a new record — and on an edit
  that *changes* the classification. An edit that keeps the archived classification
  a record already has is allowed, because a record's history is not a fresh choice.
* `setProgrammeAreaArchivedAction` refuses to restore a field while its area is
  archived, so the invariant cannot be reached by the page either.
* `setProgrammeFieldArchivedAction` reports how many fields the archive covers and
  audits the count.

Identifiers, relationships and training references are untouched: nothing moves,
nothing is deleted, and no child row is rewritten.

## Consequences

* Two rows, one state — the page, the form and the actions cannot disagree.
* Restoration is exact, with no bookkeeping and no schema migration.
* `getClassificationOverview` counts archived fields the same way, so the four
  numbers above the directory add up to what the directory shows.
* Deleting a parent still requires it to be empty, and deleting a field is still
  refused while trainings or authoring assignments refer to it: archiving is the
  lifecycle for anything that has been used.
