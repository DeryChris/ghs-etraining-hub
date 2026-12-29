# UI/UX — GHS-UWRHD-TL

Bright paper, saturated civic green, and ten programme hues under three pixels of the Ghana flag. The
public site is meant to look like a contemporary institutional service rather than a filing cabinet:
colour is *systematic* — a hue belongs to a programme area and follows it everywhere — not sprinkled
on top of a grey page. The signed-in product keeps its own deeper chrome (`--nav-*`) so a member of
staff can tell at a glance which side of the gate they are on.

Everything below is enforced by `src/app/globals.css`; the values in this table are the light theme,
with the dark theme carrying the same names.

## 1. Design tokens (Tailwind v4 `@theme` in `src/app/globals.css`)

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--canvas` | `#f8faf7` | `#08120e` | page background |
| `--surface` | `#ffffff` | `#0f1e19` | cards, panels, header |
| `--surface-2` | `#eff5f1` | `#16281f` | alternating bands, hover |
| `--ink` | `#0c1f17` | `#eaf3ee` | primary text (16.3:1 / 16.8:1) |
| `--ink-muted` | `#47594f` | `#a9bcb2` | secondary text (7.1:1 / 9.5:1) |
| `--ink-subtle` | `#5a6e64` | `#8fa79b` | captions, meta (5.2:1) |
| `--hairline` / `--hairline-soft` | `#d3e2d9` / `#e6eee9` | `#233a30` / `#1a2c25` | 1px borders |
| `--primary` | `#0b6b43` | `#5fd6a2` | actions, links, active nav |
| `--primary-ink` | `#ffffff` | `#04231a` | text on primary (6.6:1 both ways) |
| `--primary-soft` | `#e3f3ea` | `#12291f` | tinted panels, hero card |
| `--accent` | `#8a5a00` | `#e3c069` | eyebrow text, gold *text* (5.9:1) |
| `--gold` | `#e6b12e` | `#e6b12e` | decoration only: dots, rules, flag |
| `--band*` | `#062e1f` | `#05100b` | closing band, footer, auth aside |
| `--hue-1 … --hue-10` | 10 hues | 10 luminances | programme identity, see below |
| `--radius-chip / control / card / hero / plate / pill` | 6 / 10 / 16 / 20 / 12 / 999 px | same | corners |
| `--shadow-panel` / `--shadow-lift` | two elevations | two elevations | rest / hover |
| `--transition-duration-fast / base / slow` | 150 / 240 / 640 ms | same | motion |

**The ten hues.** Swept around the spectrum — forest, teal, ocean, indigo, magenta, terracotta,
amber, olive, slate, crimson — each as a `--hue-N` (text, icon and rule colour) with a matching
`--hue-N-tint` (its chip background). A programme area's hue is derived from its code, never from its
position in a list, so the same area is the same colour on the landing page, in the catalogue and in
the sidebar. Every hue-on-its-own-tint pair was measured at ≥ 5.1:1 in the light theme and ≥ 6.9:1 in
the dark theme; that is why the hues are muted rather than neon. When a tenth-plus hue is needed the
index wraps (`(index % 10) + 1`).

**Type.** `--font-sans` Plus Jakarta Sans Variable, `--font-heading` Source Serif 4 Variable,
`--font-mono` JetBrains Mono Variable — all three vendored through `@fontsource-variable/*` and
imported in `src/app/layout.tsx`, so the build never fetches a font. The scales are classes, not
repeated utilities: `.t-display`, `.t-h2`, `.t-h3`, `.t-lead`, `.t-small`, `.t-caption`, `.t-mono`
(the last sets tabular figures).

**Component classes.** `.surface-card`, `.flag-stripe` (the 3px Ghana flag rule under the masthead),
`.hero-glow` (a two-stop wash on a `::before` at `z-index: -1` inside `isolation: isolate`),
`.grid-texture` (a dot field masked so it fades before any edge), `.glass` (signed-in chrome only),
`.skeleton`.

**Never** hardcode a hex value in a component; if a token is missing, add it once in `globals.css`
and use the utility it generates. Every custom utility name in the app was checked against the
compiled CSS: a class whose token does not exist fails silently, which is how `text-success` was
dead for several rounds before `--success` was defined.

## 2. Layout

* **Two shells, one gate** (ADR‑0027). `(dash)/layout.tsx` resolves the session once and then draws one
  of two frames, so a page never knows which is around it:
  * **Staff — the rail.** Facilitators and administrators get the fixed 264 px sidebar (collapsible to
    72 px icons, persisted in a cookie, `<main>` shifts with a CSS grid template so there is no layout
    thrash), the sticky 60 px header with global search, the notification bell and the avatar menu.
    The public header (`src/components/marketing/site-header.tsx`) is a solid paper band under a 3px
    `flag-stripe`, with the destinations as pill chips — the current one on `primary-soft` — and the
    primary action as a solid button. It is deliberately opaque: a translucent masthead over a
    coloured hero turns the navigation into a smear, and a full-bleed strip reads as part of the page
    instead of floating over it. The signed-in shells keep the lighter `.glass` bar that lifts once
    content scrolls underneath.
    Sections are *Learn*, *Community*, *My record* (Insights), *Author* and *Administration*. A
    section with nothing in it for a role does not render, and a badge (unread messages, unread
    notifications, versions awaiting review) shows only when it is above zero.
  * **Staff on the roster — the top bar.** A member of staff with the roster role gets the public
    site's shape: brand, five links (Dashboard · Library · Trainings · Messages · Notifications),
    search, theme, bell, account. No rail, no sections, nothing administrative. On a phone the same
    five links are a fixed bottom bar within thumb reach, which is how most of this audience will
    meet the product.
* The learner's dashboard is the whole record: the greeting, the material they were reading, the
  reading totals, the list of opens, the announcements and the programme fields. There is no separate "My activity" tab (ADR‑0027); `/analytics` redirects here so
  old links keep working.
* Tables collapse to stacked definition lists at `< 720 px` (never horizontal scroll for clinical data).
* Content column max width 1200 px for staff, 1280 px for the learner shell; long‑form reading width 72 ch.
* Grid: 12‑column desktop, 4‑column tablet, 1‑column mobile, 24 px gutters.

### Public pages: colour as structure

The landing page opens on a mint card (`bg-primary-soft`) holding the statement, the two ways in and
documentary photography framed as a print (1px hairline, paper reveal), with the live counts as a
single summary strip along its foot — one bar, 1px dividers, mono numerals, zeros dropped. Below it
the page alternates paper and `surface-2/60` bands, and **each band has its own layout family** so the
page never reads as six identical card grids:

* capabilities — sticky heading beside six hairline-separated rows with hue glyph squares;
* the lifecycle — four hue nodes sitting on a connected 1px rail (vertical on phones);
* the programme-area directory — a two-column **index ledger**: hue spine on hover, mono code chip,
  name, counts in mono, arrow that shifts 2px, the whole row being the one link;
* version history — an audit ledger under a forest header strip, hue step markers on a vertical rail;
* workforce roles — a two-column divided index, mono `01–08`, hue tick per row;
* the region, the FAQ and the closing forest band.

Vertical rhythm comes from one class, `.section-y` (`clamp(4rem, 7vw, 6.75rem)`), rather than
per-section padding. Section openings use `SectionHeading` (gold dot, mono eyebrow, serif title).
Prose is capped at `max-w-[62ch]`. The full rationale is in `DESIGN.md`.

Programme areas and fields are drawn by `src/components/programme/programme-tile.tsx`: a hue hairline
across the top edge, the code in a chip of its own tint, the glyph square in the same hue, then the
name, the counts in mono, and a hue-coloured call-to-action. The whole card is one link — the overlay
`<Link>` sits at `z-10` so a click anywhere works — and the CTA is decorative, because two links to
one destination are two tab stops for one place.

`src/components/marketing/landing-art.tsx` holds the only vector art left: `MapArt`, the contour
backdrop behind the map card. It is `aria-hidden`, `pointer-events-none`, painted from theme tokens,
and carries no `filter: blur()`.

Photography lives in `public/images/stock/` and is referenced by path, so `next/image` optimises it
and the build stays hermetic (no remote fetch at render time). Three images: a hero team in a
hospital corridor, two nurses reading a protocol at a desk, and a clinician portrait used by the
sign-in and about pages. They are illustrative — swap them for GHS photography when it is cleared
for publication; keep the descriptive `alt` text, which names the scene and never claims an
identity.

## 3. Component inventory (`src/components/`)

`ui/`: `button` (primary/secondary/ghost/destructive, 36/44 px heights, loading state that
preserves width), `badge`, `card`, `stat`, `input`, `textarea`, `select`, `checkbox`, `dialog`
(a panel centred in both axes — `size` sets the width, `allowFullscreen` gives it the screen, and
there is deliberately no edge-anchored variant; focus trap, Esc, restore focus), `tabs`, `table`
(sortable, sticky header, empty row),
`skeleton`, `toast`, `tooltip`, `empty-state`, `progress-bar`, `priority-chip`, `state-chip`.

`layout/`: `app-shell`, `learner-shell`, `sidebar`, `header`, `nav-icons`, `notification-center`,
`search-command`.
`materials/`: `material-card`, `pdf-viewer` (lazy), `video-player` (lazy, no autoplay, poster +
duration + size before play), `view-beacon`, `discussion-thread`, `lab-environment` (Monaco
behind a "Start lab" gesture so 400 KB of editor never loads by default).
`charts/`: `area-chart`, `donut-chart`, `rank-bars`, `kpi-card`, `chart-card` — client components,
rendered on the staff surfaces only.

Every primitive: `forwardRef`, no domain logic, no data fetching, keyboard operable, and a
`data-` hook for tests (`data-testid`).

## 4. Page recipes

* **Dashboard (learner)** — the greeting and the one button back to the material they were reading,
  then the reading record, then announcements, then the Programme Areas and Programme Fields. No
  chart appears on this page: charts are staff equipment.
* **Public programme browse** — `/programmes` lists Programme Areas; opening a Programme Area shows
  its Programme Fields; opening a Programme Field lists the currently published trainings filed under
  it. The field page keeps the parent-area breadcrumb and an honest empty state when no training is
  published. This signed-out hierarchy is separate from the authenticated `/catalogue`.

  Every tile counts **trainings and the files attached to them** — never "materials". There is no
  separate material corpus to count (ADR‑0031): a file lives on the training it was handed out at, so
  a field whose trainings carry slides reads "3 trainings · 12 files", and a field with nothing reads
  "0 trainings · 0 files". The legacy `materials` rows are read by the review queue only.
* **Signed-out screens** — the sign-in card is split between getting-started guidance and the form
  on wide screens; mobile puts the form first. Under the Sign in button are *Create an account* and
  the Complaint Hub. `/register` verifies a GHS Staff ID against the available staff directory and
  lets an eligible person claim an unclaimed account, then enter contact details and a password. It
  is not a connection to HRIMS or open registration for arbitrary visitors (ADR‑0030).
* **Every overlay is centred.** Forms, confirmations, details, the district management panel, a
  training preview and the notification list all open as a floating card in the middle of the page
  (`components/ui/dialog.tsx`). Nothing slides in from an edge: an edge-anchored panel reads as part
  of the page rather than as something on top of it, it covers the content you were deciding about,
  and on a desk it leaves a strip of unusable page beside it. The only things that follow a trigger
  are menus — the account menu, a dropdown, a row's three-dot menu — because a menu's position is what
  tells you which control it belongs to. Anything with a title, a form or a body of text is centred.
* **Search bars collapse** — one search box, always visible; the rest of the filters behind a
  native `<details>` that says how many are set (`components/ui/filter-bar.tsx`). The fields are
  still submitted while it is shut, because they stay in the DOM.
* **Material viewer** — breadcrumb, title, one wrapped line of metadata (author, updated, est.
  minutes, priority), then the file. The frame around the file is a single 44 px strip: what it is on
  the left, and three icon buttons on the right — new tab, download, full screen. Nothing else, because
  every line of chrome above a document on a 375 px screen is a line of the document the reader loses.
  No unrelated sidebars, no signature to collect, no marks (ADR‑0026, ADR‑0028).
* **Full screen is ours, not the browser's.** The expand button puts the panel over the viewport with
  CSS and *then* asks for `requestFullscreen` as a bonus: iOS Safari has no
  `Element.requestFullscreen` for anything but `<video>`, so the browser-only version of this button
  did nothing on exactly the device the product is used on (`components/ui/use-expand.ts`). Escape,
  the system gesture and the browser's own exit all collapse it, and the page behind is scroll-locked.
* **Slides are read, not indexed.** A deck shows one slide, `‹ 3 / 40 ›` and swipe. No grid of slide
  numbers under the canvas, no speaker notes — a deck is read in order, and the digits were the
  loudest thing in the panel on a phone.
* **Data tables (admin)** — server-side pagination with 25 rows per page, filters in the URL
  (shareable, back-button safe), a result count and inline row actions. `/users` is the reference:
  role, status and group filters; role changes, activation, password reset and access assignments
  each return a result announced beside the affected row. Adding somebody and editing their posting
  both use the same District → Sub-district → Facility selects from the establishment list — the
  ids every filter, notice audience and district boundary matches on. A record whose place was
  typed on the payroll sheet says so in the overlay ("not linked to the establishment list")
  rather than offering a free-text box that would create another unresolvable spelling.
* **Insights** — headline numbers first (`/insights`), then charts: weekly opens and downloads,
  Training Material versions filed per month by Programme Field, Training register records by their
  recorded start date, opens by Programme Field, and published Training Materials by type. Training
  register figures follow register visibility: facilitators see published records and their own
  submissions; administrators and unit heads see all review states. The 12-month record series ends
  on the current UTC date. Charts use the `--chart-1..8` / `--chart-grid` tokens in `globals.css`; each
  chart repeats its figures in a table and `<title>` tooltips. Every time-based number names its window
  (for example, "Opens · 12 weeks").
* **Trainings register** — one Training Session record per tile, with four counts above the list
  (records, planned, held, awaiting review) and review chips that keep the current filters rather than
  clearing them: title, Programme Area and Programme Field, date, region → district → sub-district →
  facility, facilitator and an optional attendee count.
  Members of staff see published records and their own submissions; administrators and unit heads can
  also see other review states. Facilities exclude CHPS compounds. The location cascade narrows as you
  choose; every selected key is cross-checked against its parent on the server. An attendee-count total
  is a sum of values entered on records marked Held, not a unique-person or service-reach measure.

* **Programme Areas & Programme Fields (admin)** — `/programme-fields` is a directory of ten parent
  cards, two to a row on a desktop. **A card is a summary, not a container that unfolds**: it states
  its code, how many Programme Fields are active inside it and how many trainings are filed under it,
  and the fields open in a centred panel over the page — never inside the card, because a panel that
  grows in place pushes its neighbours around and puts a form back into the middle of a list. It holds
  the counts, the description and one compact row per Programme Field (name, code, trainings, people)
  with a single three-dot menu: view, edit, people, archive/restore, delete. Never five buttons on a
  line, and never a dialog held *inside* the menu that opens it.
  **Search spans both levels**: typing a Programme Field reveals its parent card and names the
  matching fields on it, and choosing one opens the panel at that row; staff know the field, not the
  area it was filed under. The filter chips are *all active*, *with fields*, *without fields*, *with
  trainings* and *archived*; the archived view shows an archived area with the fields it would bring
  back. Four counters sit above the toolbar, all from one statement, and a training is never counted
  twice — it names one area and at most one field.
  Archiving is derived from the pair (`lib/classification.ts`): an archived area takes its fields out
  of every picker with it, and restoring it returns the fields that were not retired on their own.
  Every archive and delete is confirmed in the overlay that performs it, and the server re-checks
  parentage, archives and dependencies before writing. Creating and editing happen in overlays for
  the same reason they do everywhere else: the page is for reading the structure.
* **Geography & facilities (admin)** — the page is a map you can read, not a form you scroll.
  One regional overview card (the live region only, with its counts and a menu holding
  *view* and *edit* — never *delete*), four compact statistics, then the district directory as
  cards: name, kind, capital, sub-district and facility counts, `Manage district →`, and a
  three-dot menu for view/edit/delete. Opening a district opens a centred panel over the page;
  adding or editing a sub-district or facility swaps the panel body for one focused step
  with a way back, rather than unfolding a form inside the page; leaving a step you have typed in
  asks once before discarding it. Deletions are confirmed in the
  overlay that will perform them and the server still refuses a district or region that has
  children. The other regional records in the database are shared reference data: they are
  filtered out of this page, never deleted to make it show one region (ADR‑0035).

## 5. Copy style

* Sentence case, plain Ghanaian professional English, second person ("Download this SOP for
  offline use" not "The document can be downloaded").
* Be specific with numbers when the value is source-backed: "3 files attached", "12 Training Session records", "8.4 MB". Label recorded counts as counts; never imply reach, unique attendees or learner outcomes.
* Errors say what happened and what to do next: "We could not open this SOP. The file may have been
  replaced. Contact your facilitator, or try again in a few minutes." Never "Error 500", never
  "Oops".
* Empty states name the next action and, where relevant, who can take it.
* No exclamation marks, no dark patterns, no fake urgency, no emoji in UI chrome.
* Timezone always `Africa/Accra`, dates as `12 Feb 2026, 14:05 GMT`, durations as `1 h 20 m`,
  sizes as `8.4 MB` (via `src/lib/format.ts`).

### Feedback on every action

Nothing waits for the page to settle before admitting it was pressed. A menu item carries a
spinner the moment it is clicked (`useLinkStatus` in the sidebar), a submit button swaps its label
for the present participle ("Signing out…", "Lodging your complaint…") and disables itself, and
every slow tab has a `loading.tsx` whose skeleton matches the layout it replaces. Sign-out is the
loudest case: the menu button changes under the finger, because a dead-looking sign-out is the
complaint we heard most.

Where the answer would otherwise land at the bottom of the form — off-screen on a phone, below the
fold on a desktop — the action also raises a toast in the top-right corner
(`src/components/ui/toast.tsx`). It slides in, states the server's own sentence, and slides out
after five seconds (seven for a warning, nine for a refusal, because those need reading). It pauses
while the pointer or the keyboard is over it and can be dismissed. Colour follows the kind of
answer — green for a save or a create, red for a refusal — but is never the only signal: each toast
carries an icon, the words, and an `alert` role for failures so a screen reader hears the refusal
when it happens. Toasts never replace the inline message; they are a second copy, which is why the
hook falls silent outside the provider. `useActionToast(state, { success })` reads the action state
once per answer via `readFeedback()` (`src/lib/action-feedback.ts`), which knows that an untouched
`{ ok: false, message: null }` is not a failure. Motion honours `prefers-reduced-motion` through the
app-wide `MotionConfig`.

### The training page is a workspace, not a record with forms under it

`/trainings/[id]` opens on the training: a hero with the cover picture behind the
title, the Programme Area above it, the audience, the dates and the place, and two
chips that never merge — operational (*planned / held / cancelled*) and review
(*pending / returned / approved*). Below it a five-tile snapshot (duration,
attendees, resources, location, year) and a pinned tab bar that jumps to Overview,
Resources, Attendance and Discussion. The tabs are anchors, so `#attendance` works
without JavaScript; the highlight follows the last section whose top has passed
under the bars.

Reading and managing are two experiences. Everything that changes the record lives
in the **More actions** menu — copy link, cover picture, archive — or inside the
section that owns it, and only appears for somebody allowed to use it. The cover
uploader used to be the first thing on the page, which made every record open on a
management form; it is a dialog in that menu now.

The snapshot pinned one defect worth naming: the old summary printed "Not
recorded" for the head count whenever the training was not marked as held, while
the roster panel printed the same column — two sections contradicting each other
about one field. The count is shown whenever it exists, and the count and the named
roster are never added up or substituted for one another. `training-snapshot.test.tsx`
holds that line.

The sections below the snapshot are each one thing, done once:

* **Overview** — the description, the record's own fields, and the review panel. The
  attachments used to appear here *and* again in their own section, so a reader had
  to work out which list was real; the overview no longer carries a second copy.
* **Resources** — one card per file with a glyph per format, who attached it and
  when. Opening a file previews it and the download sits inside the preview;
  Replace lives there too, because opening is how a wrong file is noticed.
  Withdrawing asks first and says what goes (the row and the stored object) and
  what stays (the record, its audit entries, the attendance). Adding is a dialog
  that states the accepted formats and this deployment's real ceiling.
* **Attendance** — the head count and the named roster as two separate figures with
  the difference named in words. A pasted register is *reviewed before it is
  written*: new, already recorded, and not-an-employee-number, so an import can
  never quietly change an official count. The roster is a table on a wide screen and
  cards on a phone, filterable once it is long, and Find people is a drawer.
* **Activity** — the training's own audit entries, newest first, with actor and
  recorded time. It is a tab only because it has a query behind it; every date is
  the audit timestamp, never an upload date standing in for a decision, and a failed
  read is reported rather than drawn as an empty history.
* **Discussion** — newest messages first, with older ones offered by number
  (`?messages=`) instead of being silently cut off.

The **review card is a working surface, not a fact**: it carries the decision, the
reviewer's note and the correction form, so it is shown to a reviewer and to the
person who filed the record, and not to a member of staff reading the training —
whose answer to "is this approved" is the chip in the hero. When it is not shown
the overview is one column, and the description stretches into the space rather
than leaving a hole.

Attendance and Activity fold away. Both are long and mostly read after the fact,
and either one sitting open above the other pushes what a reader came for off the
screen. They are open by default — folding is the reader's choice — and the heading
states what is inside ("12 named on the roster · 15 counted at the session") so a
closed section can be judged without opening it.

### Statistics are live, and say how live

Every surface that shows counts — the dashboard's "Library at a Glance" strip, the
Insights page, the review queue, the trainings list — re-reads the server while it
is open: every 30 seconds on the statistics pages, on window focus, and when the
tab comes back into view. The refresh runs inside a transition, so the page stays
usable while the figures arrive.

Two rules make that honest rather than merely busy:

1. **It only refreshes while the tab is visible.** A dashboard left open on a wall
   display behind an empty chair costs nothing.
2. **The statistics pages state their own age** — *"Live figures · refreshed 40 s
   ago"* with a **Refresh now** button. A number that cannot be trusted to be
   current must at least be able to be seen as old.

The figures themselves are computed per request (`force-dynamic` on the signed-in
shell); there is no cached copy of a count to go stale. The one deliberate
exception is the public marketing numbers, cached for five minutes because they
are read by anonymous visitors and change by the day, not by the second.

### Insights: a period, a comparison, and sections

Insights answers questions about a **window**, so the window is chosen before any
figure is read. The bar at the top states it in words — *"1 Dec 2025 – 17 Nov
2026 (352 days), compared with the period immediately before"* — because "12
months" is a different four hundred days depending on which morning you open it.

* **Period and comparison are links.** Choosing one is a navigation, so the URL
  carries it, the back button works, and a link pasted into a message shows the
  same figures to the next person.
* **Scope and exact dates are one GET form.** Programme Area, Programme Field,
  district and custom dates submit together; a native form is the filter that
  still works when the script has not loaded. The Programme Field list is grouped
  by its parent Programme Area, so the hierarchy is in the control.
* **Sections are links, not client-side tabs.** Overview, Training, Attendance and
  Library each have their own URL. A tab strip that keeps four sections mounted
  would download charts nobody is looking at.
* **Every section ends with its definitions**, folded away, saying what each
  measure counts and — more importantly — what it does not.
* **Two ranks of figures.** A primary row of five KPI cards — big number,
  sparkline, comparison chip, and a definition on the label — then a row of
  smaller tiles that each carry the denominator their figure belongs to
  ("12 of 34 active Fields", "78% of held records carry a count"). A tile draws
  its share bar only when the figure really is a subset of the denominator;
  otherwise the context line stands alone.

The rule the section headings exist to enforce: **opens, downloads, reported
attendee counts and named rosters are four different things.** They are never
added together, and none of them is reading, completion or learning. A district
filter narrows training figures only, because a file has no place; the page says
so instead of quietly applying it to everything.

### Charts: one library, and the rules that survive it

The analytics charts are **Recharts**, and only Recharts. One library, one
animation rhythm, one tooltip. Apache ECharts was considered for the heatmap and
not installed: the heatmap is a real `<table>` with coloured cells, which is
lighter, keyboard-navigable, readable by a screen reader and does not add 300 KB
to a metered connection. No second charting library ships.

Motion, all of it 400–900 ms and all of it optional:

* lines **draw** when they first arrive on screen (an `IntersectionObserver`
  defers the mount, so a chart three screens down does not animate to nobody);
* KPI figures **count up** from the previous figure, so a period change reads as a
  movement between two real numbers;
* bars grow and donut arcs sweep on the same 760 ms rhythm;
* every one of these is off under `prefers-reduced-motion: reduce` — the chart
  renders its final state directly, with no fade, no sweep and no count.

What the library does not change:

1. **A chart is not the only copy of its data.** Every chart sits in a
   `ChartFrame` with a "The numbers" table, and the ranked charts carry a
   visually-hidden list of their own figures.
2. **No stacked mix of incomparable measures.** Held/planned/cancelled are three
   lines because they are three outcomes; opens and downloads are two lines
   because they are two actions; a donut is always one measure in one unit.
3. **Colour identifies, length measures.** A measure keeps one colour across the
   page; no hue is used as a value scale — except the heatmap, which shades cells
   that each carry their own printed figure.
4. **Every chart states its period** in a chip, so a screenshot of one card is
   still unambiguous.

### Cards: one surface, one target, and the other actions named

A card or tile that leads somewhere is **one** target, not a heading with a small
link under it. The destination is an overlay that covers the card (`absolute
inset-0`, above the content), the words inside are the affordance and are marked
`aria-hidden` + `pointer-events-none` so a screen reader hears one link named after
the card rather than the same word twice.

A card may carry more than one action, and then the others have to be **visible**
rather than discovered: the training's material cards show a download button and,
for an editor, withdraw — each a labelled control above the overlay
(`relative z-20`, name in `aria-label` and `title`). The rule that follows from the
spec's ban on controls that pretend: if something on the card looks pressable it
must do its own thing, and if the card opens something the whole face must work.

**The flag strip is gone for good.** The thin red/gold/green bar
(`.flag-stripe`) used to sit on the training hero, the site footer and the
Complaint Hub hero. It is removed from the stylesheet, not merely unused: no
page may reintroduce a tricolour band. Colour is carried by the brand tokens on
real elements — the header, buttons, chips — not by decoration that says nothing.

### Public pages: the Getting-started panel and the Complaint Hub

* Sign-in uses a split card. The left, GHS-green panel answers the three questions a first-time
  visitor has — *do I have an account, which email, who do I ask* — as a numbered four-step guide,
  with a gold-bordered "Used an older portal before?" notice. The right column is the form, then
  "Create an account" (gold, the accepted exception to the brand-colour rule), then a
  "Trouble signing in?" divider and the red Complaint Hub button.
* `/help` is the Help Centre and includes the Complaint Hub. `/help/report` and `/help/status` are
  public so a person locked out of their account can ask for help. Status lookup uses the Staff ID
  recorded with the complaint and requires no sign-in or password; it returns the matching complaint
  status and saved responses, with temporary-password text redacted.
* The marketing region panel identifies the Upper West Region and uses its isolated boundary from
  the 2019 source data (`src/lib/ghana-map.ts`). It does not display a multi-region rollout map or
  availability cards. The geography admin retains existing reference data read-only; this is not
  deployment messaging.

### Dashboards: the overview and the detail

The member-of-staff reading dashboard shows personal recent activity, notices and Programme Area
browse; it has no charts. The facilitator and administrator dashboard shows service or assigned-scope
figures, material activity, and returned Training Session records where follow-up is needed. The
separate `/insights` page shows material opens and downloads by week, uploaded versions by month,
Training register records grouped by their recorded start date, opens by Programme Field, material
mix and library reference counts. Attendee-count totals are sums entered on records marked Held, not
unique-person or service-reach measures.

Chart colour comes from the eight `--chart-*` tokens, so a series keeps its colour between the
dashboard, insights and any table that lists the same thing. Colour carries identity, never
judgement: the arrow says whether a number went up, the label says what the number is. Every chart
ships its figures twice — in the "The numbers" disclosure and in a hidden table — because a picture
of a number is not a number.

## 6. Accessibility contract

* Landmarks: `<nav aria-label="Primary">`, `<main>`, one `<h1>` per page, heading levels never skipped.
* All interactive elements are reachable and operable by keyboard; visible focus ring on every one.
* Hit areas ≥ 44 × 44 px on touch; related controls grouped in a `<fieldset>` with a `<legend>`.
* `aria-live="polite"` for async results, `aria-busy` during loads, `role="dialog"` + label for
  modals, `aria-expanded`/`aria-controls` for disclosure.
* Status conveyed by icon + text, never colour alone: priority chips carry a label and an icon.
* Contrast ≥ 4.5:1 body, ≥ 3:1 large text and UI borders; test both themes.
* `prefers-reduced-motion` disables all transitions longer than 100 ms.
* Screen readers: label every input (no placeholder‑only labels), announce required fields and
  validation errors with `aria-describedby`.

## 7. Motion rules

* Enter: fade + 4 px translate‑up, 200 ms, `--ease-out-quint`.
* Layout morphs (list → detail) 240 ms max.
* No motion on the first paint above the fold, no parallax, no spinners that appear for < 200 ms
  (use a skeleton instead).
* Charts animate once, 400 ms, from 0 to value, and are replaced by a static table when
  `dataSaver` is on.

## 8. Containers adapt to their content

A container is a frame around content, not a viewport with a fixed size. Two rules,
both learned from the staff directory's first table:

* **No fixed height on a table, list or card that holds records.** A `max-h` either
  scrolls a page of results into a letterbox or clips the last row. Let the page grow;
  the document already scrolls. Bounded heights are reserved for regions that are
  genuinely viewports — a notifications list, a dropdown list, a file preview,
  a picker with hundreds of options — and those regions scroll on their own.
* **No fixed pixel width on a table.** `min-w-[980px]` forces a horizontal scrollbar
  on a laptop that had room for the columns, because the number was chosen for a
  different screen. Tables take the width they are given (`w-full min-w-full`), cells
  wrap or truncate, and narrow screens drop secondary columns into the row's primary
  cell instead of scrolling sideways.

Overlays obey the same logic: a menu or dialog must not be rendered *inside* a
scrolling or clipped box, or it will be cut off by it. Menus portal to the document
body — or to the enclosing `<dialog>` when they are opened inside one, because a
top-layer panel paints above everything in the body — and position against their
trigger (`components/ui/row-menu.tsx`); dialogs use the native top layer
(`components/ui/dialog.tsx`). `TableShell` is the wrapper a data
table lives in, and `src/lib/table-layout.test.ts` fails the build if a table grows a
fixed width or height again.
