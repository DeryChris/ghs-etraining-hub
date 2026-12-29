# DESIGN — refinement pass on the public site

Scope: the public marketing surface (`/`, `/programmes`, `/programmes/[fieldCode]`,
`/programmes/[fieldCode]/[areaCode]`, `/login`, `/about`, `/contact`, legal pages).
Purpose, copy, routes, live taxonomy and counts, the light/dark toggle, authentication and the
skip link are untouched. This is a craft pass, not a re-brief.

The direction the client approved stays: bright paper, saturated civic green, ten programme hues,
the Ghana flag as a 3px rule. What changes is *choreography* — how colour is spent, how the page
breathes, and how many times the same rounded card is allowed to appear.

## 1. Colour: six decisions, not a rainbow

| Role | Light | Dark | Where it may appear |
| --- | --- | --- | --- |
| Canvas | `#f8faf7` | `#08120e` | page |
| Surface | `#ffffff` | `#0f1e19` | cards, header, ledger rows |
| Surface 2 | `#eff5f1` | `#16281f` | alternating bands, row hover |
| Ink / muted / subtle | `#0c1f17` / `#47594f` / `#5a6e64` | `#eaf3ee` / `#a9bcb2` / `#8fa79b` | text, in that hierarchy |
| Emerald (primary) | `#0b6b43` | `#5fd6a2` | actions, links, the current nav item |
| Amber (accent) | `#8a5a00` | `#e3c069` | eyebrow labels only |
| Gold | `#e6b12e` | `#e6b12e` | ornament: flag stripe, 6px dots, the closing CTA — **never** body text, and its ink is `#241c05`, never white |
| Forest band | `#062e1f` | `#05100b` | footer, closing band, audit ledger header |

Ten programme hues (`--hue-1…10`) remain the identity system. Each is a muted, measured pair —
text hue plus its own tint — and every pair is ≥ 5.1:1 in light and ≥ 6.9:1 in dark. The hue is
derived from the taxonomy **code**, so `PF-CLIN` is the same colour on the landing page, in the
directory and in the sidebar, and a code added tomorrow gets a stable colour without a code change.
Hue is never used for status: status stays icon + word, in `--warn`/`--danger`/`--success`.

Rules that kill the "AI gradient" look, enforced in CSS:

* no gradient fills on cards, buttons or text — gradients exist only inside the decorative
  `.hero-glow` wash and the flag stripe;
* no coloured glow shadows — elevation is two-layer neutral shadow
  (`--elevation`, `--elevation-lift`) under a 1px `--hairline`;
* one saturated surface per view: either the emerald hero card, or the forest band, never both
  competing with the ten hues;
* the emblem is monochrome artwork, so it sits on plain `--surface` with nothing coloured behind it.

## 2. Typography: one serif, one sans, one mono

* **Display — Source Serif 4 Variable, 600.** Institutional weight with a contemporary edge; the
  Google-sans hero headline is the single most "generated" signal on a government page. `tracking
  -0.02em` at display sizes, `clamp(2.375rem, 4.1vw, 3.875rem)`, measure capped at 24ch per line.
* **UI and body — Plus Jakarta Sans Variable, 400/500/600/700.** Set at 15.5–17.5px with 1.65
  line-height; prose is capped at **62ch** (`max-w-[62ch]`), captions at 12–12.5px.
* **Data — JetBrains Mono Variable, tabular numerals.** Taxonomy codes, counts, step numbers,
  version notes, file sizes. Figures line up or they are not data.

Letter-spacing: `-0.02em` display, `-0.01em` h2/h3, `0` body, `+0.12em` uppercase mono captions.
Nothing is centred except the single empty state.

## 3. Spacing and rhythm

* One vertical rhythm class, `.section-y`: `padding-block: clamp(4rem, 7vw, 6.75rem)`. Sections do
  not each invent their own padding, and the page does not step in irregular jumps.
* Band alternation is deliberate: paper → `surface-2` → paper → forest, so the eye gets a horizon
  every second section.
* Asymmetry by ratio, not by accident: `1.15fr / 1fr`, `0.8fr / 1.2fr`, `1.4fr / 1fr`. Two
  sections are never the same ratio.
* Content column `max-w-7xl` with `px-5 sm:px-8`; text inside a column is `max-w-[62ch]`.
* Corners: `--radius-card` 16px for surfaces, `--radius-control` 10px for inputs, `--radius-pill`
  only for chips and buttons. No 24px "blob" radius.

## 4. Component upgrades (the anti-card-grid pass)

Each section gets its own layout family. Only the FAQ and the closing band remain "card-shaped".

1. **Hero + live counts.** Emerald-tinted panel, editorial two-column split, photograph framed with
   a 1px hairline and 4px paper reveal (no fake UI floating over the image). The four live counts
   become **one summary strip**: a single bordered bar, divided by hairlines, numerals in mono at
   26px, labels beneath, zero counts dropped as before. Not four little cards.
2. **Programme Areas directory — the centrepiece.** A bordered **index ledger** rather than a grid:
   two columns of hairline-separated rows, each with a hue badge square, the mono code as a chip,
   the name, counts set in mono right-aligned, and an arrow that slides 2px on hover while the whole
   row takes its own hue tint. The row is the link (one tab stop per area).
3. **"Everything organised in one place."** Sticky heading column + six hairline-separated rows,
   each with a hue icon square. No six boxes.
4. **"From resource submission to easy access."** A connected 1px rail across four stops with hue
   nodes sitting *on* the line; vertical rail below `lg`. Reads as a process, not four cards.
5. **Version history.** A tactile **audit ledger**: forest header strip, hairline-divided rows,
   hue step marker on a continuous rail, the note right-aligned in mono. Copy stays exactly the
   illustrative timeline text already on the page — no invented filenames, dates or versions.
6. **"Supporting the healthcare workforce."** Eight roles as a **two-column divided index** with
   mono numerals `01–08` and a hue tick, hover tinting the row. Scannable in one pass.
7. **Interaction details.** Every button, link, row and disclosure has a visible
   `focus-visible` ring offset from the element; hover changes colour *and* one pixel of position at
   most; the FAQ's plus rotates 45° on open; images carry a 1px hairline plus paper reveal so they
   read as plates, not as holes.

## 5. What inherits this next

`/programmes` already renders the shared `ProgrammeFieldTile`, so it picks up the hue system,
the mono codes and the new focus ring automatically. The next pass should carry the ledger
treatment into `/programmes/[fieldCode]` and `/programmes/[fieldCode]/[areaCode]`, and apply the
summary-strip + `.section-y` rhythm to `/login` (`auth-split.tsx`) and `/about`. Routes named in the
brief as `/programme-areas` and `/sign-in` do not exist in this codebase; the real paths are
`/programmes` and `/login`.
