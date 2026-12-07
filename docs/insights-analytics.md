# Insights: what the figures mean, and what is not built yet

Insights is the staff statistics surface. This page is the reference for what each
figure counts, where it comes from, and which parts of the analytics expansion are
still outstanding. It exists so a number on screen can be checked against a
definition rather than a memory.

The full expansion specification is held with the work that commissioned it; this
document records what the application actually implements today.

## Structure

`/insights?section=overview|training|attendance|library&range=…&compare=…&area=…&field=…&district=…&from=…&to=…`

The page opens as a **command centre**: a row of five KPI cards with sparklines and
comparison chips, a large multi-line activity chart, a donut of where the opens
came from, ranked bars for Programme Areas and districts, a district × period
heatmap, and a short panel of data-derived observations. Charts come first; the
figures behind each one are a disclosure underneath (`The numbers`).

| Section | Answers |
|---|---|
| Overview | What happened in the period, what needs attention, and where it happened. |
| Training | Record status over time, filing backlog, and how complete the records are. |
| Attendance | Three separate measures of reach, and how often each is recorded. |
| Library | Opens, downloads, who opened them, and what is published. |

Charts are Recharts, wrapped in `ChartFrame`; the heatmap is a `<table>` with a
five-step colour scale. Animations (line draw, bar growth, donut sweep, KPI
count-up) run when a chart arrives on screen and are disabled under
`prefers-reduced-motion`. See `docs/ui-ux.md` → "Charts: one library, and the
rules that survive it".

Period presets: 7 days, 30 days, 90 days, 6 months, 12 months, this year, last
year, or an explicit custom range. Comparison: previous equal-length period, the
same calendar dates a year earlier, or none.

Granularity follows the window: weeks up to a quarter, months beyond it.

## The KPI cards

Two ranks, on purpose. The **primary row** is the five figures that describe the
period in one line: training records, trainings held, reported attendees, material
opens, downloads — each with a sparkline, a comparison against the matching
window, and a definition on the label.

The **secondary tiles** answer "out of what". A bare count invites the wrong
conclusion, so each tile carries its denominator and, where both numbers are real
subsets, a share bar:

| Tile | Figure | Denominator | Notes |
|---|---|---|---|
| Published materials | Published now | — | Context: versions published *in* the period, and how many are in review. Stock, not flow. |
| Staff who opened something | Distinct readers | Active accounts | Administrators only; a facilitator cannot count the workforce. |
| Active staff accounts | Not deactivated | — | Context: how many last signed in during the period. A last sign-in undercounts anyone who has signed in since. |
| Programme Fields with activity | Fields with ≥1 record | Active Fields in scope | The denominator respects the viewer's grants and the Programme Area filter. |
| Attendance captured | Held records with a count | Held records | Completeness, not attendance. |
| Named rosters | Held records with ≥1 name | Held records | Rosters are recorded, never generated. |

The Library section adds its own three tiles: published this period, published but
not opened in the period, and the current review queue.

A ratio is drawn **only when it is really a subset**. If a figure can exceed its
denominator — a deactivated reader, a grant that makes a training visible without
making its Field countable — no bar is drawn and the context line stands alone,
because "14 of 12" is not a rounding problem, it is a false statement.

## Definitions

| Measure | Counted from | Is not |
|---|---|---|
| Training record | `training_sessions`, in the period of `organised_on` (when the training happened, not when it was filed). | A session that was planned but never happened. |
| Held / planned / cancelled | `status`. Counted separately; planned and cancelled never appear as held. | — |
| Filed in period | `created_at` inside the period, whenever the training was organised. Shows a late-filing backlog. | A count of trainings. |
| Reported attendees | Sum of `attendee_count` on held records. | Unique people; the same person attending twice counts twice. |
| Named roster entries | Rows in `training_participants`, one per person per training. | Generated from a count — never. |
| Distinct staff on a roster | `count(distinct user_id)` across roster rows in the period. | The whole workforce, or anonymous attendees. |
| Material open | `material_views`, once per signed-in person per day, subject to Do Not Track. | Reading, completion, learning, CPD. |
| Download | `MATERIAL_FILE_ISSUED` audit entries. | Reading, or an open. |
| Distinct staff who opened something | `count(distinct material_views.user_id)`. | Reach; anonymous visits are excluded by definition. |
| Published materials | `is_published` and `state = 'PUBLISHED'`, within the viewer's scope. | Everything uploaded. |
| Published, not opened in period | Published materials with no ledger row inside the window. | Unpopular: a material published yesterday has had no chance. |
| Record completeness | Records missing attendee count, facility/venue, classification, notes, or with reversed dates. | A quality score. |
| Average recorded length | Calendar days from `organised_on` to `ends_on` on held records that carry both dates. | Instructional hours. |

Every figure is computed in SQL with the viewer's scope applied, on every request.
Opens and downloads are never summed together, and no figure is called completion.

## Scope

* `SYSTEM_ADMIN` sees the service.
* `FACILITATOR` sees the Programme Areas they hold outright (stored
  `programme_fields`) and the Programme Fields assigned to them (stored
  `programme_areas`), read from the database on each request via
  `programmeGrantsFor` and `scopeFor`.
* Coverage gaps — districts with no training, Programme Fields with neither a
  training nor a published material — are reported to administrators only, because
  they describe the whole service. For everyone else they are `null`, not zero.

## Export

`GET /insights/export?…` returns the current section's figures as CSV, with the
period, the comparison window and the scope written into the header. It runs the
same queries with the same scope as the page: an export can never contain a row
the person could not see on screen.

## Not built yet

Named here rather than implied by a control that does nothing:

1. **PDF export.** The CSV exists; a print stylesheet does not. Deliberate: a PDF
   that reflows a chart badly is worse than a CSV the reader can check.
2. **Drill-down lists.** Charts link nowhere yet; each figure's rows sit in the
   chart's "The numbers" disclosure instead.
3. **Review and publishing turnaround.** `material_versions` records
   `published_at` and `reviewed_by_id` but **no submitted-at timestamp**, so a
   truthful turnaround time cannot be computed. It needs a column, not a guess.
4. **Platform adoption.** `users` has account state and a last sign-in, but
   session-level engagement (active days, searches, notifications read) needs a
   query layer that does not exist yet.
5. **Geographic map.** No map is drawn. District and facility boundaries in the
   data are administrative names, not polygons; a map drawn on approximations
   would be a claim about geography that the data cannot support. The ranked
   bars and the heatmap are the honest forms, and they always exist.
6. **Funnel and forecast charts.** A funnel needs a sequence of stages the system
   actually records; it records opens, downloads and rosters, not a course
   pathway. A forecast would need a model nobody has agreed to.
7. **Programme & geographic coverage section** — phase work, not this change.

## Phases

The expansion was specified in six phases. Two changes are in:

1. **The foundation** — the sectioned shell, the period/comparison engine, the
   definitions, the CSV export, and four sections over data that already exists.
2. **The visual layer** — the command-centre layout, Recharts charts with
   viewport-triggered animation and reduced-motion support, the compact toolbar,
   the heatmap, and the insights panel.

The remaining phases add the review and adoption sections and drill-downs — each
contingent on the data gaps listed above.
