# DESIGN.md — GHS-UWRHD Training Library

**Purpose of this document:** audit the current build, propose the token set, and state the
exact structural change per section. No code is changed until this is approved.

**Hard constraints this redesign keeps**

- Every route, section order, heading, form, link destination and live query stays. The taxonomy
  (`PF-ADM`, `PF-CLIN`, `PF-FAM`, `PF-FIN`, `PF-HPR`, `PF-HR`, …), the live counts from
  `getPublicStatsCached()`, the theme toggle, the skip link and the auth flows are untouched.
- No invented metrics, testimonials, documents or awards. A zero count is still dropped rather than
  printed, and `stats === null` still omits the ledger instead of showing empty numbers.
- All factual caveats survive verbatim, including "This list is illustrative, not exhaustive…" and
  "Counts are drawn from publicly visible taxonomy…".

---

## Step 1 — Audit: what reads as generated, and what earns its place

Verdicts: **Keep** = defensible for this site · **Restyle** = right idea, wrong execution ·
**Remove** = template furniture.

| # | Element | Where it is now | Reads as | Verdict |
|---|---|---|---|---|
| 1 | **Inter as body font** | `--font-sans` in `globals.css` | The single strongest "generated" tell; it is the default of every scaffold | **Remove.** Source Serif 4 + Plus Jakarta Sans. |
| 2 | **Manrope** headings | `--font-heading` | Geometric grotesk; reads product-y, not institutional | **Remove** (replaced by the serif). |
| 3 | **Radial "glow" washes** (green + gold) | `.hero-glow::before`, `--glow-a/--glow-b` | Blurry colour blobs behind content | **Remove** from public pages. |
| 4 | **Gradient text** | `.text-gradient-brand` (green→red) | Classic generated flourish, and red is semantically wrong here | **Remove** the class outright (it is currently unused on the landing page — deleting it stops it coming back). |
| 5 | **Dot-field texture** | `.grid-texture`, `MapArt` | Decorative noise pretending to be data | **Remove** on public pages. |
| 6 | **Gradient sidebar** | `.nav-surface` 168° green ramp | Consumer-app chrome; a state authority is flat colour | **Restyle** to solid `#0B4F32` / `#0E1A16`. |
| 7 | **Four identical stat cards** | "The library at a glance" | Icon-in-a-box + big number ×4 = the canonical template stats row | **Restyle → ledger.** Numbers move into the hero as a ruled, tabular bar. |
| 8 | **Six identical feature cards** | "Everything organised in one place" | Three-up icon cards, hovering on `-translate-y-1` | **Restyle → ruled index list.** No cards, no icon chips. |
| 9 | **Four identical step badges + gradient connector** | "From resource submission to easy access" | Numbered gold dots strung on a `primary → accent` gradient line | **Remove the gradient line and icons; keep the 01–04 sequence** as a ruled editorial diagram. |
| 10 | **Eight identical audience cards + second stock photo band** | "Supporting the healthcare workforce" | Card grid repetition plus a 21:9 lifestyle banner | **Restyle → role index table**; the photo moves into the regional section as a captioned plate (no image lost). |
| 11 | **`rounded-hero` (1.5rem) + `shadow-lift` on photos, `rounded-card` (1.1rem) + `shadow-panel` on everything** | Nearly every block | "Rounded corners on everything" + floating-card depth | **Restyle:** 12px cards, **no card shadows at all**, images square (2px) with a 1px hairline. |
| 12 | **Pill chips for taxonomy codes** (`rounded-full` on `PF-ADM`) | `programme-tile.tsx` | SaaS tag styling on an archival identifier | **Restyle → 4px mono chip**, tabular, ochre-tinted. |
| 13 | **Per-code pastel gradient tints** | `fieldTint` gradients on tiles | Rainbow of decorative hues unsupported by meaning | **Restyle:** one neutral card, code becomes a mono chip. Colour stops encoding nothing. |
| 14 | **Hover lift on every card** | `hover:-translate-y-1 hover:shadow-lift` | Motion used as decoration | **Remove.** Hover = hairline darkens + row tint. |
| 15 | **Animated count-up** | `<CountUp>` on the stats | Numbers that jiggle on scroll; archival figures should be stable | **Propose removing** (flagged for your call — it is a behaviour change). |
| 16 | **Reveal-on-scroll on every section** | `<Reveal>` wraps almost everything | Everything fades in; nothing is where you left it | **Restyle:** keep for the hero + the areas index only, ≤240 ms, 8px. |
| 17 | **Ghana-flag gold `#FCD116`** as a filled CTA | Final CTA band, step numerals | Flag colour as UI chrome; fails contrast as text on white (the file admits it) | **Remove as fill.** Ochre `#B45309` for text/marks; forest for fills. |
| 18 | **Blurred sticky header** | `.glass` on `site-header` | Glassmorphism tell; unreadable over photos | **Remove.** Solid surface + hairline. |
| 19 | **Icon on every card** (6 features, 4 steps, 8 roles) | Throughout | Decoration standing in for hierarchy | **Remove** where the label already says it; keep icons only in the nav, the index rows' trailing arrow and inline link arrows. |
| 20 | **Alternating `bg-surface/60` bands** | Features / Areas / Audience | Section rhythm carried by tint only | **Remove**; rhythm comes from ruled section boundaries and whitespace. |
| 21 | Stock photography | `public/images/stock/*` — **your** assets | Fine: they are real supplied photographs | **Keep**, but treat them as archival plates (1px border, caption, no radius, no shadow). One photo (hero) + one photo (region) rather than three large areas. |
| 22 | Alt text describing who is in the photos | `health-workers.jpg` alt | Makes an identity claim the photo cannot support | **Flagged, needs your sign-off**: propose neutral descriptions ("Health workers in a hospital corridor"). |
| 23 | Buzzword copy | — | None found. Copy is institutional and specific | **Keep verbatim.** |
| 24 | Centred-everything hero | — | Not present; the hero is already left-aligned | **Keep**, and left-align the ledger with it. |
| 25 | Marketing repetition | "Training knowledge should never get lost" / "Everything organised…" / "From submission…" / "Version history" | Four sections saying one thing at full-page height | **Condense** (see §5.4–5.6): same copy, roughly half the vertical space. |

---

## Step 2 — Tokens

### 2.1 Colour

Anchored on **one** primary (deep civic forest). No gradients anywhere. All text pairs verified with
WCAG relative-luminance maths; ratios below are measured, not estimated.

**Light**

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `--canvas` | `#F4F6F5` | Page ground (archival paper) | — |
| `--surface` | `#FFFFFF` | Documents, tables, header, cards | — |
| `--surface-2` | `#EDF1EF` | Table headers, code chips, recessed rows | — |
| `--ink` | `#0F172A` | Headings, body | 16.5:1 on canvas |
| `--ink-muted` | `#475569` | Secondary copy | 7.0:1 on canvas |
| `--ink-subtle` | `#556477` | Captions, meta, mono labels | 5.6:1 on canvas |
| `--hairline` | `#CBD5E1` | Structural rules, card borders | rule only |
| `--hairline-soft` | `#E2E8F0` | Row separators inside tables | rule only |
| `--primary` | `#0B4F32` | Filled buttons, links, active rules | 8.9:1 on canvas · white on it 9.6:1 |
| `--primary-ink` | `#FFFFFF` | Text on primary | 9.6:1 |
| `--accent` | `#B45309` | Ochre: version tags, "Live" marks, active indicator, small caps numerals | 5.0:1 on white · 4.6:1 on canvas |
| `--accent-soft` | `#F7EBD9` | Notice/attention fill (never text on it) | — |
| `--warn` | `#92400E` | Warnings | 6.9:1 on white |
| `--danger` | `#B42318` | Errors (unchanged) | 6.6:1 on white |
| `--info-soft` | `#EAF0F4` | Informational fill | — |
| `--focus` | `#0B4F32` | 2px `focus-visible` ring, 2px offset | — |

**Dark**

| Token | Hex | Contrast |
|---|---|---|
| `--canvas` | `#0B1110` | — |
| `--surface` | `#111817` | — |
| `--surface-2` | `#161F1D` | — |
| `--ink` | `#ECF1EF` | 16.7:1 |
| `--ink-muted` | `#A3B4AF` | 8.8:1 |
| `--ink-subtle` | `#8C9C98` | 6.9:1 |
| `--hairline` | `#1E292B` | rule only |
| `--hairline-soft` | `#182120` | rule only |
| `--primary` | `#7FB89C` (desaturated sage — never neon) | 8.4:1 on canvas |
| `--primary-ink` | `#08120D` | 8.4:1 on primary |
| `--accent` | `#D8A24E` (muted ochre) | 8.4:1 on canvas |
| `--accent-soft` | `#2A2016` | — |
| `--nav-surface` | `#0E1A16` (solid) | white 17.8:1 |

**Chart ramp** (semantic slots unchanged, hues desaturated to the civic palette):
`#0B4F32`, `#B45309`, `#3F5B74`, `#2F6E63`, `#8A5A44`, `#5C6F4A`, `#7A8CA3`, `#8E6E3A`;
grid `#DCE3E8` / `#1E292B`.

### 2.2 Typography

Vendored through `@fontsource-variable/*` (same hermetic approach as today — no third-party request
at runtime):

| Role | Family | Package |
|---|---|---|
| Display / h1–h2 | **Source Serif 4** (400/600) | `@fontsource-variable/source-serif-4` |
| UI + body + h3–h6 | **Plus Jakarta Sans** (400/500/600/700) | `@fontsource-variable/plus-jakarta-sans` |
| Codes, counts, version tags | **JetBrains Mono** (400/600), `font-variant-numeric: tabular-nums` | `@fontsource-variable/jetbrains-mono` |

Scale (rem / px / line-height):

| Token | Size | LH | Family | Use |
|---|---|---|---|---|
| `display` | 3.313 / 53px | 1.05 | Serif | h1 (≥1024px); clamps to 34px on mobile |
| `h2` | 2.062 / 33px | 1.15 | Serif | Section titles |
| `h3` | 1.313 / 21px | 1.3 | Sans 600 | Card + index titles |
| `lead` | 1.125 / 18px | 1.55 | Sans 400 | Hero brief |
| `body` | 1 / 16px | 1.62 | Sans 400 | All prose |
| `small` | 0.875 / 14px | 1.55 | Sans 400 | Meta, FAQ answers |
| `caption` | 0.75 / 12px | 1.4 | Sans 600, `0.12em` | Labels, table heads |
| `mono` | 0.8125 / 13px | 1.2 | JetBrains Mono 600 | `PF-ADM`, counts, versions |

Rules: serif only for h1/h2 and pull-quotes; `text-wrap: balance` on headings only; no italic;
letter-spacing `-0.011em` on serif display, `+0.12em` on small caps.

### 2.3 Spacing, radius, elevation, motion

- **Spacing scale:** 2 · 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96 · 128. Section padding `96px`
  desktop / `64px` mobile; intra-section gap `32px`; container `1200px` with `24px` gutters.
- **Radii:** `--radius-chip 4px` (codes, tags) · `--radius-control 6px` (buttons, inputs, selects) ·
  `--radius-card 12px` (cards, tables, FAQ) · `--radius-plate 2px` (photographs, plates) ·
  **no `999px` pill anywhere** on public surfaces.
- **Elevation:** one shadow token, overlays only (`--shadow-overlay`). Cards, header and sections
  use a 1px hairline instead of depth. This is the change that most removes the "floating SaaS"
  look.
- **Motion:** 160 ms colour/border transitions; one 240 ms fade-in for the hero and the areas
  index; no hover transforms; `prefers-reduced-motion` respected as today.

### 2.4 Component styles

| Component | Definition |
|---|---|
| **Masthead** | Solid `--surface`, `1px` bottom `--hairline`, 72px tall, `sticky`. Emblem 40px + two-tier lockup (`Ghana Health Service` / `Upper West Regional Health Directorate · Training Library`), nav centre, theme toggle + **Staff Sign In** right. No blur, no radius, no shadow. |
| **Primary button** | `--primary` fill, `--primary-ink` text, 6px radius, 44px min-height, `14px`/600, 24px horizontal padding. Hover: `#0A452C`. Active: `#083A25`. Disabled: `--surface-2` fill, `--ink-subtle` text, `cursor: not-allowed`. |
| **Secondary button** | `--surface` fill, `1px --hairline`, `--ink` text; hover border `--primary`, text `--primary`. |
| **Text link** | `--primary`, underline offset 3px, `text-decoration-thickness: 1px`; hover underline solid. |
| **Card** | `--surface`, `1px --hairline`, 12px radius, 24px padding, **no shadow**; hover darkens the border to `#9FB0C0`. |
| **Index row** (catalogue) | Full-width `<li>`: mono code chip (48px) · serif name + one-line description · right-aligned mono figures · trailing arrow. `1px --hairline-soft` between rows, `--surface-2` tint on hover/focus-within. |
| **Input** | `--surface`, `1px --hairline`, 6px radius, 44px, 16px text; focus `2px --primary` ring at 2px offset; error `1px --danger` + message in `--danger`. |
| **Table** | `--surface`, hairline rules only, caption row in small caps, figures mono + right-aligned. |
| **Nav link** | 14px/600 `--ink-muted`; hover `--ink`; current page `--ink` + 2px `--accent` underline inset to the label width. No pills, no backgrounds. |
| **FAQ** | Native `<details>` in a single hairline-bounded sheet; question 16px/600 left, `+`/`−` in mono; answer 15px `--ink-muted`; rules between rows only. |

---

## Step 3 — Section-by-section structural plan

Section order, ids (`hero-title`, `stats-title`, `problem-title`, …), headings and copy are fixed.
What changes is geometry, hierarchy and material.

1. **Masthead** — replace the floating rounded glass bar with a solid institutional header, as 2.4.
   Emblem + two-tier lockup always visible from `md`; the compact `GHS-UWRHD-TL` wordmark below.
   "Sign in" becomes a bordered *Staff Sign In* action (not a pill), keeping `/login` (or `/dashboard`
   when signed in) exactly as now.
2. **Hero** — two columns. Left: display serif h1 with the second sentence in `--primary`, the brief,
   then `Explore Programme Areas` (primary) + `Sign in to the Library` (secondary). Right: the
   `/images/stock/health-workers.jpg` plate, `2px` radius, `1px` hairline, caption line beneath
   ("Ghana Health Service staff · Upper West Region"). No shadow, no radius 1.5rem, no gradient.
3. **Live ledger (replaces the "at a glance" band)** — inside the hero's left column, directly under
   the CTAs: a `<dl>` of up to four cells (`10 Programme Areas`, `41 Programme Fields`, `2 Files
   attached to trainings`, `3 Training Sessions`) in mono tabular numerals, divided by 1px vertical
   hairlines, with a small-caps `Live catalogue` caption and the existing provenance sentence kept as
   the ledger's footnote. Zero-count cells still drop out; `stats === null` still removes the ledger.
   Section id `stats-title` is retained on the caption so anchors and tests keep working.
4. **Problem / solution** — two columns: prose left (unchanged copy), right a **ruled comparison
   table** (two columns, three aligned rows: *Scattered copies* vs *Organised library* →
   `Unversioned files` / `Programme Area`, `Hard to find later` / `Programme Field`,
   `Which copy is current?` / `Training Material` + `Version control · review · audit history`).
   Dashed card and per-row shadows go.
5. **Capabilities** — six items become a two-column ruled index (title in h3 sans, body in `small`,
   hairline between rows). No cards, no icon squares.
6. **Lifecycle** — four steps as a single ruled strip: four equal columns separated by vertical
   hairlines, `01`–`04` in mono `--accent`, title, body. No icons, no gradient connector, no gold dots.
7. **Programme Areas index (the centrepiece)** — `<ul>` of ruled index rows as defined in 2.4:
   mono `PF-ADM` chip, serif area name, one-line description, then `N fields · N files · N sessions`
   in mono, trailing arrow. Six rows on the landing page, all ten on `/programmes`, real data from
   `listPublicAreas()`. Hover/focus-within tints the row; the whole row stays one link. Empty state
   becomes a ruled notice, not a dashed box.
8. **Version history** — prose left (unchanged), right the five-event timeline as a **ruled
   definition list**: `01`–`05` mono, event label, note; hairlines between rows, no circular icon
   badges, no card shadow. The "Illustrative resource timeline" caption is kept verbatim.
9. **Roles served** — the eight roles become a **role index table** (two columns on desktop, one on
   mobile; role name + its existing sentence, hairline rules). The wide 21:9 stock band is removed;
   `health-workers-meeting.jpg` moves to section 10 as a captioned plate, so no supplied image is lost.
10. **Regional identity** — map plate (existing `UpperWestMap`, kept as data art) on `--surface` with a
    1px hairline and no glow; beside it the prose, the `Institutional scope` line, and the meeting
    photo as a second captioned plate rather than a full-bleed banner.
11. **FAQ** — the two-column reference sheet: heading + "Still stuck?" link left, the seven `<details>`
    items right inside one hairline sheet, question/answer on a ruled grid. Same copy, same native
    disclosure behaviour, same `/contact` link.
12. **Final call to action** — a solid `--primary` band, square (12px), serif headline, white filled
    primary button + hairline-ghost secondary; the ochre fill is retired.
13. **Footer** — formal ledger: four columns on a 1px top rule (`Explore`, `Information`, `Policies`),
    small-caps headings, crest 44px, then a bottom bar with the copyright line and the
    "authorised personnel" line, year in mono.

**Global (affects every page, no structural change there yet):** palette, type and radii tokens in
`globals.css`; `.nav-surface` becomes flat; `.text-gradient-brand`, `.hero-glow`, `.grid-texture`
retired or scoped to nothing; shared `ProgrammeFieldTile` / `Faq` / `SiteHeader` / `SiteFooter`
adopt the new components.

---

## What this does to behaviour

| Visual only | Behaviour-worth noting (needs your sign-off) |
|---|---|
| Geometry, colour, type, radii, shadows, icons, section rhythm | Remove `<CountUp>` so figures are static |
| Photo framing/captions, ledgers, index rows, comparison table, role index | Neutral alt text on the two stock photographs |
| Header material (solid instead of glass) | Meeting photo moves from the audience band into the regional section (same image, same page) |
| — | Three `@fontsource-variable` packages added to `package.json` |

Routes, forms, links, queries, permission checks, theme toggle, skip link and copy stay identical.

---

## Step 4 — Verification plan (and its limit)

Static, code-level only — there is no browser in this environment and Playwright cannot be
installed here, so I can run typecheck, lint, the 424 unit tests, `next build` and the migration
chain check, and reason about the CSS, but **I cannot render the pages**. Anything visual will need
your eyes on the preview; I will not claim otherwise.

Planned checks: no fixed-width elements that can overflow at 390px (ledgers and tables scroll in
their own container); every text pair above meets ≥4.5:1 (measured in §2.1); hover / focus-visible /
disabled / empty / error states exist for buttons, inputs and index rows; no `href="#"` or
placeholder strings introduced; dark mode reviewed token-by-token for the same ratios.

**Not covered here, same tokens next:** `/programmes`, `/programmes/[fieldCode]` and its area page,
`/catalogue`, `/about`, `/help`, `/contact`, `/privacy`, `/terms`, `/accessibility`, the `(auth)`
screens (login / register / reset), and the signed-in shells (`StaffShell`, `AppShell`, `/insights`,
`/trainings`, `/settings`). They inherit the new palette and type immediately; their structures are
the next pass.

---

## As built (deviations from this plan, and why)

* **The ledger carries no icons.** Four glyphs beside four numbers was still
  decoration; the figures and their labels are enough.
* **`--band` / `--band-ink` / `--band-ink-muted` / `--band-hairline` were added.**
  The closing panel uses `--primary` in light mode, which turns pale sage in dark
  mode — a glaring block on a charcoal page. A dedicated forest band keeps the
  same weight in both themes.
* **`--accent-strong` was added.** Ochre at `#b45309` measures 4.4:1 on
  `--surface-2`, just under AA for the 11.5px code chips; `#8f4307` measures 6.2:1.
* **The meeting photograph moved into the regional block** (agreed): the wide
  21:9 audience banner is gone, the image is not.
* **`MapArt`, `CountUp`, `.hero-glow`, `.grid-texture` and `.text-gradient-brand`
  were deleted** rather than left dormant.
* **The glyph system lost its ten gradients.** `FieldTileIcon` / `AreaTileIcon`
  now draw one ink stroke in `currentColor`; the blue, violet and pink gradients
  were the most literal "AI deck" element left on the site.
* **The header no longer changes to glass on scroll** — a masthead that resizes
  under the cursor is a product trick; it is solid at every scroll position.
* **`/programmes`, `/catalogue`, the dashboards, the legal pages and the auth
  screens inherit the new tokens but keep their structures.** They are the next
  pass; the auth card's gradient panel was flattened in this one because it was a
  three-line change and a listed trope.
