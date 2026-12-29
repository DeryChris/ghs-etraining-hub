import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ClipboardCheck,
  FolderTree,
  History,
  Library,
  MapPinned,
  Search,
  ShieldCheck,
} from "lucide-react";
import { UpperWestMap } from "@/components/brand/illustrations";
import { Faq } from "@/components/marketing/faq";
import { MapArt } from "@/components/marketing/landing-art";
import { Reveal } from "@/components/marketing/reveal";
import { SectionHeading } from "@/components/marketing/section-heading";
import { FieldTileIcon } from "@/components/ui/field-tile-icon";
import { fieldTint } from "@/lib/fields";
import { SITE } from "@/lib/site";
import { getPublicStatsCached } from "@/lib/server/public-queries";
import { listPublicAreas } from "@/lib/server/public-browse";

export const metadata: Metadata = {
  title: { absolute: `${SITE.name} | Ghana Health Service` },
  description: SITE.description,
};

/*
 * The public page: a light, vivid institutional portal.
 *
 * Colour is doing work rather than decorating — ten programme hues identify ten
 * programme areas everywhere they appear, the Ghana flag is a three-pixel stripe
 * under the masthead, and the deep forest band closes the page. Nothing here is a
 * gradient, and every sentence, count, caveat and link is unchanged.
 */

const PRIMARY_CTA =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-pill)] bg-primary px-6 text-[14.5px] font-bold text-primary-ink shadow-[0_14px_30px_-16px_rgb(11_107_67/0.85)] transition-colors duration-fast hover:bg-[var(--primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const SECONDARY_CTA =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-pill)] border border-hairline bg-surface px-6 text-[14.5px] font-bold text-ink shadow-panel transition-colors duration-fast hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

// Platform capabilities (7.5)

const FEATURES: { icon: typeof Library; hue: number; title: string; body: string }[] = [
  {
    icon: Library,
    hue: 1,
    title: "Centralised Resource Management",
    body: "Bring institutional training materials together in one organised digital environment. Find resources through their associated Programme Areas and Programme Fields.",
  },
  {
    icon: FolderTree,
    hue: 3,
    title: "Structured Programme Organisation",
    body: "Navigate a clear hierarchy of Programme Areas, their respective Programme Fields and associated training materials.",
  },
  {
    icon: History,
    hue: 5,
    title: "Document Version Control",
    body: "Maintain previous editions of training documents while clearly identifying the latest approved version.",
  },
  {
    icon: ClipboardCheck,
    hue: 2,
    title: "Review and Approval",
    body: "Support an organised review process that allows designated personnel to examine and approve submitted resources before publication.",
  },
  {
    icon: ShieldCheck,
    hue: 8,
    title: "Resource Accountability",
    body: "Maintain records of resource submissions, reviews, approvals, updates and other supported activities.",
  },
  {
    icon: Search,
    hue: 7,
    title: "Easy Resource Access",
    body: "After signing in, browse, preview and download published training materials through a clear and accessible interface.",
  },
];

// How the platform works (7.6)

const STEPS: { title: string; body: string }[] = [
  {
    title: "Organise",
    body: "Resources are assigned to the appropriate Programme Area and Programme Field.",
  },
  {
    title: "Submit",
    body: "Authorised personnel upload training materials with relevant document information and version details.",
  },
  {
    title: "Review and Publish",
    body: "Designated reviewers examine submissions and approve suitable resources for publication.",
  },
  {
    title: "Access and Maintain",
    body: "Authorised users access published materials while designated personnel maintain updates, version histories and resource records.",
  },
];

// Who the platform serves (7.9)

const AUDIENCE: { title: string; body: string }[] = [
  { title: "Nurses and Midwives", body: "Browse materials published for nursing and midwifery programmes, when available." },
  { title: "Medical Officers", body: "Explore published resources filed under relevant clinical Programme Fields, as available." },
  { title: "Pharmacists", body: "Browse published materials relevant to pharmacy practice when they are available." },
  { title: "Laboratory Professionals", body: "Find approved resources in Programme Fields relevant to laboratory work, when available." },
  { title: "Public Health Professionals", body: "Browse published materials under relevant Programme Areas and Programme Fields." },
  { title: "Training Facilitators", body: "Submit and maintain materials within their assigned Programme Area or Programme Field scope." },
  { title: "Programme Teams", body: "Find the trainings GHS has held, organised under the Programme Areas and Programme Fields they support, with the slides, attendance sheets and reports that came with them." },
  { title: "Unit Heads and Administrators", body: "Unit heads review submissions within their assigned scope; system administrators manage access and reference data." },
];

// FAQ

const FAQ = [
  {
    question: `What is the ${SITE.name}?`,
    answer: `The ${SITE.fullName} is an institutional digital library for the training GHS runs in the Upper West Region. Browse visible Programme Areas and Programme Fields to reach the trainings filed under them; a training and the files attached to it appear in public browse once the record has been reviewed and published.`,
  },
  {
    question: "Who can use it?",
    answer:
      "Ghana Health Service staff with an active, unclaimed record in the staff directory can use Create an account to verify their Staff ID and set up access. The form cannot create a staff-directory record; if your ID is not recognised, report it through the Complaint Hub.",
  },
  {
    question: "What happens to material shared in chat groups?",
    answer:
      "The Library does not import chat history or files automatically. A file is attached to the training it belongs to, by the facilitator who ran it, and the training goes through review before it is published. Once published, it is found under its Programme Area and Programme Field, and its files sit on the training itself.",
  },
  {
    question: "Can I still open an older version?",
    answer:
      "After signing in, authorised users can view superseded versions in the history. They are clearly marked, while the current published version is identified separately.",
  },
  {
    question: "Who can upload or remove material?",
    answer:
      "Authorised personnel can submit materials for review and publication. Published material can be archived rather than silently removed, and supported actions are recorded in the audit history.",
  },
  {
    question: "What does the library keep about me?",
    answer:
      "When you use the signed-in Library, material opens and controlled downloads can be recorded against the material and version for operational activity.",
  },
  {
    question: "I forgot my password. What now?",
    answer:
      "There is no automated password-reset email. Ask your facility administrator or ICT helpdesk to issue a one-time reset link; it expires after an hour. If you cannot reach them, report the access problem through the Complaint Hub.",
  },
];

const TIMELINE: { label: string; note: string }[] = [
  { label: "Resource submitted", note: "Upload details recorded" },
  { label: "Review completed", note: "Reviewer identified" },
  { label: "Resource approved", note: "Approved for publication" },
  { label: "New version published", note: "Version number increased" },
  { label: "Previous version retained", note: "Remains readable and marked" },
];

const COMPARISON: { scattered: string; organised: string }[] = [
  { scattered: "Unversioned files", organised: "Programme Area" },
  { scattered: "Hard to find later", organised: "Programme Field" },
  { scattered: "Which copy is current?", organised: "Training Material" },
];

/** A hue-tinted block, used for icons and numerals. */
function hueStyle(index: number) {
  return { backgroundColor: `var(--hue-${index}-tint)`, color: `var(--hue-${index})` };
}

export default async function LandingPage() {
  const [stats, areas] = await Promise.all([getPublicStatsCached(), listPublicAreas()]);
  // `undefined` means the database did not answer: the section is omitted rather
  // than shown with empty numbers. `[]` is a real answer and gets the empty state.
  const previewAreas = Array.isArray(areas) ? areas.slice(0, 6) : null;
  /* A counter reading "0" is not a fact about the library, it is the absence of
     one: nothing published yet, or nothing filed in that shape. Showing it makes
     a seeded install look broken, so a zero is dropped and the strip sizes itself
     to what is left. All zero means there is nothing to glance at. */
  const statCards = (
    stats
      ? [
          { value: stats.programmeAreas, label: "Programme Areas", hue: 1 },
          { value: stats.programmeFields, label: "Programme Fields", hue: 3 },
          { value: stats.files, label: "Files attached to trainings", hue: 7 },
          { value: stats.trainings, label: "Training Sessions", hue: 2 },
        ]
      : []
  ).filter((stat) => stat.value > 0);
  const statStripColumns =
    statCards.length >= 4
      ? "sm:grid-cols-4"
      : statCards.length === 3
        ? "sm:grid-cols-3"
        : statCards.length === 2
          ? "sm:grid-cols-2"
          : "sm:grid-cols-1";

  // Six areas split into two columns of three: a directory spread, not a grid of boxes.
  const areaColumns = previewAreas
    ? [previewAreas.slice(0, 3), previewAreas.slice(3, 6)].filter((column) => column.length > 0)
    : [];
  const line = "border-hairline";

  return (
    <>
      {/* ── Opening ─────────────────────────────────────────────────────────────
          A tinted panel holding the statement, the way in and the photograph, with
          the live counts as one strip along the bottom — figures belong together,
          not in four little boxes. */}
      <section aria-labelledby="hero-title" className="px-3 pt-3 sm:px-5 sm:pt-5">
        <div className="mx-auto max-w-7xl overflow-hidden rounded-[var(--radius-hero)] border border-primary/10 bg-primary-soft">
          <div className="grid items-center gap-10 px-5 py-10 sm:px-8 sm:py-12 lg:grid-cols-[minmax(0,1.05fr)_23rem] lg:gap-14 lg:px-12 lg:py-14 xl:grid-cols-[minmax(0,1fr)_26rem]">
            <div>
              <Reveal>
                <p className="t-caption mb-4 flex items-center gap-2 text-accent">
                  <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-gold" />
                  {SITE.institution} · {SITE.regionName}
                </p>
                <h1 id="hero-title" className="t-display tracking-[-0.02em] text-ink">
                  Knowledge organised.{" "}
                  <span className="text-primary">Training resources within reach.</span>
                </h1>
              </Reveal>

              <Reveal delay={0.05}>
                <p className="mt-6 max-w-[56ch] text-[16.5px] leading-[1.7] text-ink-muted">
                  The {SITE.fullName} keeps a record of the trainings GHS runs in the {SITE.regionName} and the files
                  attached to them. Browse Programme Areas and Programme Fields; a published training and its files
                  appear under the field it was filed in.
                </p>
              </Reveal>

              <Reveal delay={0.08}>
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <Link href="/programmes" className={PRIMARY_CTA}>
                    Explore Programme Areas
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                  <Link href="/login" className={SECONDARY_CTA}>
                    Sign in to the Library
                  </Link>
                </div>
              </Reveal>
            </div>

            <Reveal delay={0.06}>
              <figure className="m-0">
                {/* A plate, not a hole: 1px hairline and a paper reveal around the print. */}
                <div className="rounded-[var(--radius-hero)] bg-surface p-1.5 shadow-lift ring-1 ring-[var(--hairline)]">
                  <div className="relative aspect-[4/3] overflow-hidden rounded-[calc(var(--radius-hero)_-_0.375rem)] lg:aspect-[4/4.4]">
                    <Image
                      src="/images/stock/health-workers.jpg"
                      alt="Health workers in a hospital corridor."
                      fill
                      priority
                      sizes="(min-width: 1024px) 420px, 100vw"
                      className="object-cover"
                    />
                  </div>
                </div>
                <figcaption className="mt-3 flex items-baseline justify-between gap-4 px-1 text-[11.5px] font-medium text-ink-subtle">
                  <span>Health workers in a hospital corridor.</span>
                  <span className="t-mono shrink-0 text-[10px] uppercase tracking-[0.12em]">Photograph</span>
                </figcaption>
              </figure>
            </Reveal>
          </div>

          {statCards.length > 0 && (
            <section aria-labelledby="stats-title" className="border-t border-primary/15 bg-surface">
              <div className="flex flex-col gap-4 px-5 py-6 sm:px-8 sm:py-7 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:px-12">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-baseline sm:gap-6 lg:flex-col lg:gap-3">
                  <h2 id="stats-title" className="t-caption shrink-0 text-ink-subtle">
                    The library at a glance.
                  </h2>
                  <p className="max-w-[46ch] text-[11.5px] leading-relaxed text-ink-subtle">
                    Counts are drawn from publicly visible taxonomy, the files attached to published Training
                    Sessions, and those sessions themselves, recorded for the Upper West Region.
                  </p>
                </div>

                {/* 1px dividers come from the gap, so every cell is the same height. */}
                <dl
                  className={`grid w-full grid-cols-1 gap-px overflow-hidden rounded-control border border-hairline bg-[var(--hairline)] lg:w-auto lg:min-w-[34rem] ${statStripColumns}`}
                >
                  {statCards.map((stat) => (
                    <div key={stat.label} className="flex flex-col-reverse bg-surface px-4 py-4 sm:px-5">
                      <dt className="mt-1.5 text-[11.5px] font-semibold leading-snug text-ink-muted">{stat.label}</dt>
                      <dd
                        className="t-mono text-[26px] font-bold leading-none"
                        style={{ color: `var(--hue-${stat.hue})` }}
                      >
                        {stat.value.toLocaleString("en-GB")}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>
          )}
        </div>
      </section>

      {/* ── Why the library exists ─────────────────────────────────────────────── */}
      <section aria-labelledby="problem-title" className="section-y mx-auto max-w-7xl px-5 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <div>
            <SectionHeading
              eyebrow="Why this exists"
              title="Training knowledge should never get lost."
              description="Training resources are essential to continuous professional development and effective healthcare delivery. However, materials shared through messaging platforms and informal channels can become difficult to retrieve, organise and maintain. Important documents may get buried in conversations, and outdated copies can continue circulating long after newer versions have been introduced."
            />
            <p className="mt-6 max-w-[62ch] text-[15.5px] leading-[1.7] text-ink-muted">
              The {SITE.name} provides a structured digital environment where training resources are organised under
              their respective Programme Areas and Programme Fields. Every resource can be associated with its version
              history, upload details and review information, making institutional learning materials easier to locate,
              maintain and reference.
            </p>
            <Link
              href="/programmes"
              className="mt-7 inline-flex items-center gap-1.5 rounded-control text-sm font-bold text-primary underline-offset-4 transition-colors duration-fast hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
            >
              Explore the library
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>

          {/* Two states of the same shelf: paper notes on the left, a filing spine on the right. */}
          <div className="grid gap-px overflow-hidden rounded-card border border-hairline bg-[var(--hairline)] sm:grid-cols-2">
            <div aria-hidden className="bg-surface-2/70 p-5">
              <p className="t-caption text-ink-subtle">Scattered copies</p>
              <div className="mt-4 space-y-2.5">
                {COMPARISON.map((row) => (
                  <p
                    key={row.scattered}
                    className="rounded-control border border-hairline bg-surface px-3 py-2.5 text-xs font-semibold text-ink-subtle line-through decoration-hairline"
                  >
                    {row.scattered}
                  </p>
                ))}
              </div>
            </div>
            <div className="bg-surface p-5">
              <p className="t-caption text-primary">Organised library</p>
              <div className="mt-4 space-y-2">
                {COMPARISON.map((row, index) => (
                  <p
                    key={row.organised}
                    className="flex items-center gap-2 rounded-control border border-hairline bg-surface px-3 py-2.5 text-xs font-bold text-ink shadow-panel"
                  >
                    <span
                      aria-hidden
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: `var(--hue-${index + 1})` }}
                    />
                    {row.organised}
                  </p>
                ))}
                <p className="flex items-center gap-2 pl-1 pt-1 text-[11px] font-bold text-primary">
                  <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                  Version control · review · audit history
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Capabilities: sticky heading, hairline rows ───────────────────────────
          Six equal boxes is the shape of a template. Six ruled rows beside a heading
          that stays put is the shape of a document. */}
      <section aria-labelledby="features-title" className="bg-surface-2/60">
        <div className="section-y mx-auto max-w-7xl px-5 sm:px-8">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <SectionHeading
                eyebrow="Capabilities"
                title="Everything organised in one place."
                description="A structured approach to managing training resources, from initial submission to approved publication and future reference."
              />
            </div>

            <ul className={`border-t ${line}`}>
              {FEATURES.map((feature, index) => {
                const Icon = feature.icon;
                return (
                  <li
                    key={feature.title}
                    className={`group flex gap-5 border-b ${line} py-6 transition-colors duration-fast hover:bg-surface/60`}
                  >
                    <span
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control"
                      style={hueStyle(feature.hue)}
                    >
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-4">
                        <h3 className="text-[16.5px] font-bold leading-snug tracking-[-0.01em] text-ink transition-colors duration-fast group-hover:text-primary">
                          {feature.title}
                        </h3>
                        <span aria-hidden className="t-mono shrink-0 text-[11px] text-ink-subtle">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                      </div>
                      <p className="mt-1.5 max-w-[62ch] text-[13.5px] leading-[1.65] text-ink-muted">{feature.body}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>

      {/* ── Workflow: a connected rail, not four cards ────────────────────────── */}
      <section aria-labelledby="how-title" className="section-y mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="The lifecycle"
          title="From resource submission to easy access."
          description="The library provides a structured approach to managing institutional training materials throughout their lifecycle."
        />
        <ol className="relative mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
          {STEPS.map((step, index) => (
            <li key={step.title} className="relative lg:pr-8">
              {/* The rail: one horizontal run on wide screens, one vertical run on phones. */}
              {index < STEPS.length - 1 && (
                <>
                  <span
                    aria-hidden
                    className="absolute left-[2.9rem] right-0 top-[1.375rem] hidden h-px bg-[var(--hairline)] lg:block"
                  />
                  <span
                    aria-hidden
                    className="absolute bottom-[-2rem] left-[1.375rem] top-[2.9rem] w-px bg-[var(--hairline)] sm:hidden"
                  />
                </>
              )}
              <span
                className="relative z-10 inline-grid h-11 w-11 place-items-center rounded-full ring-[6px] ring-[var(--canvas)]"
                style={hueStyle(index + 1)}
              >
                <span className="t-mono text-[12.5px] font-bold">{String(index + 1).padStart(2, "0")}</span>
              </span>
              <h3 className="mt-4 text-[16px] font-bold tracking-[-0.01em] text-ink">{step.title}</h3>
              <p className="mt-1.5 max-w-[34ch] text-[13.5px] leading-[1.65] text-ink-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ── The directory: the colour system at full strength ────────────────────
          A two-column index of ruled rows. Each row carries its area's hue as a
          spine, its mono code, its counts, and the whole row is the link. */}
      {previewAreas !== null && (
        <section aria-labelledby="areas-title" className="bg-surface-2/60">
          <div className="section-y mx-auto max-w-7xl px-5 sm:px-8">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              <SectionHeading
                eyebrow="The catalogue"
                title="Explore our Programme Areas."
                description="Browse the Programme Areas configured for the Upper West Regional Health Directorate. Open a Programme Area to view its Programme Fields; listings for published Training Materials appear under the relevant Programme Field when available."
              />
              <Link
                href="/programmes"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] border border-hairline bg-surface px-4 py-2.5 text-[13.5px] font-bold text-primary shadow-panel transition-colors duration-fast hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:mb-1"
              >
                All Programme Areas
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>

            {previewAreas.length === 0 ? (
              <div className="mt-12 rounded-card border border-dashed border-hairline bg-surface px-8 py-12 text-center">
                <p className="text-sm font-semibold text-ink">No Programme Areas are available yet.</p>
                <p className="mt-1.5 text-sm text-ink-muted">
                  Programme Areas appear here once they have been configured for public browsing.
                </p>
              </div>
            ) : (
              <Reveal className="mt-10">
                <div className={`grid gap-5 ${areaColumns.length > 1 ? "lg:grid-cols-2" : ""}`}>
                  {areaColumns.map((column, columnIndex) => (
                    <ul
                      key={`column-${columnIndex}`}
                      className="divide-y divide-[var(--hairline)] overflow-hidden rounded-card border border-hairline bg-surface shadow-panel"
                    >
                      {column.map((area) => {
                        const tint = fieldTint(area.code);
                        const meta = `${area.areaCount} ${area.areaCount === 1 ? "Programme Field" : "Programme Fields"} · ${area.fileCount} ${area.fileCount === 1 ? "file" : "files"}`;
                        return (
                          <li key={area.id} className="relative">
                            <Link
                              href={`/programmes/${area.code}`}
                              aria-label={`Open ${area.name}`}
                              className="group flex items-center gap-4 px-5 py-4 transition-colors duration-fast hover:bg-surface-2/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                            >
                              <span
                                aria-hidden
                                className="absolute inset-y-0 left-0 w-[3px] opacity-0 transition-opacity duration-fast group-hover:opacity-100"
                                style={{ backgroundColor: tint.hue }}
                              />
                              <FieldTileIcon code={area.code} size={42} />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2">
                                  <span
                                    className="t-mono rounded-chip px-1.5 py-0.5 text-[10.5px] font-semibold"
                                    style={{ backgroundColor: tint.tint, color: tint.hue }}
                                  >
                                    {area.code}
                                  </span>
                                </span>
                                <span className="mt-1 block truncate text-[15px] font-bold tracking-[-0.01em] text-ink transition-colors duration-fast group-hover:text-primary">
                                  {area.name}
                                </span>
                                <span className="t-mono mt-0.5 block truncate text-[11px] text-ink-subtle">{meta}</span>
                              </span>
                              <ArrowUpRight
                                className="h-4 w-4 shrink-0 text-ink-subtle transition-[transform,color] duration-fast group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                                aria-hidden
                              />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ))}
                </div>
              </Reveal>
            )}
          </div>
        </section>
      )}

      {/* ── Version history: an audit ledger ─────────────────────────────────── */}
      <section aria-labelledby="history-title" className="section-y mx-auto max-w-7xl px-5 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
          <div>
            <SectionHeading
              eyebrow="Version history"
              title="Version history for published materials."
              description="Knowing which version is current and how a document changed helps authorised staff manage published training materials."
            />
            <p className="mt-6 max-w-[62ch] text-[15.5px] leading-[1.7] text-ink-muted">
              When a material is published, its version and review details are recorded. The library keeps previous
              versions available to authorised users according to the material&apos;s access rules.
            </p>
            <p className="mt-7 max-w-[62ch] border-l-2 border-primary pl-4 text-[15px] font-bold leading-[1.7] text-ink">
              Know what changed. Know who reviewed it. Know which version you are using.
            </p>
          </div>

          <div className="overflow-hidden rounded-card border border-hairline bg-surface shadow-panel">
            <div className="flex items-center justify-between gap-4 border-b border-[var(--band-hairline)] bg-[var(--band)] px-5 py-3">
              <p className="t-caption text-[var(--band-ink-muted)]">Illustrative resource timeline</p>
              <span aria-hidden className="flag-stripe h-1 w-10 rounded-full" />
            </div>
            <ol className="px-5 py-2">
              {TIMELINE.map((event, index) => (
                <li key={event.label} className="relative flex gap-4 py-3.5">
                  {index < TIMELINE.length - 1 && (
                    <span aria-hidden className="absolute bottom-0 left-[13px] top-8 w-px bg-[var(--hairline)]" />
                  )}
                  <span
                    aria-hidden
                    className="relative z-10 mt-0.5 grid h-[27px] w-[27px] shrink-0 place-items-center rounded-full text-[10px] font-bold"
                    style={hueStyle([1, 3, 7, 2, 8][index] ?? 1)}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-bold leading-snug text-ink">{event.label}</span>
                    <span className="mt-0.5 block text-[12.5px] leading-relaxed text-ink-muted">{event.note}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ── Who it serves: an eight-entry index, not eight cards ─────────────── */}
      <section aria-labelledby="audience-title" className="bg-surface-2/60">
        <div className="section-y mx-auto max-w-7xl px-5 sm:px-8">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <SectionHeading
                eyebrow="Who it serves"
                title="Supporting the healthcare workforce."
                description="A shared resource environment for professionals involved in healthcare delivery, programme work and institutional training."
              />
            </div>
            <div>
              <ul className="grid border-t border-hairline sm:grid-cols-2 sm:gap-x-10">
                {AUDIENCE.map((item, index) => (
                  <li
                    key={item.title}
                    className="group border-b border-hairline py-4 transition-colors duration-fast hover:bg-surface/60 sm:py-5"
                  >
                    <div className="flex items-baseline gap-3">
                      <span aria-hidden className="t-mono text-[10.5px] font-semibold text-ink-subtle">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <h3 className="text-[14.5px] font-bold leading-snug text-ink">{item.title}</h3>
                      <span
                        aria-hidden
                        className="ml-auto h-1 w-6 shrink-0 rounded-full opacity-70 transition-opacity group-hover:opacity-100"
                        style={{ backgroundColor: `var(--hue-${(index % 10) + 1})` }}
                      />
                    </div>
                    <p className="mt-1.5 pl-7 text-[12.5px] leading-[1.65] text-ink-muted">{item.body}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-5 max-w-[62ch] text-[12.5px] leading-relaxed text-ink-subtle">
                This list is illustrative, not exhaustive. Access depends on the staff directory and assigned role;
                material availability depends on what has been published.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── The region ───────────────────────────────────────────────────────── */}
      <section aria-labelledby="region-title" className="section-y mx-auto max-w-7xl px-5 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
          <div className="space-y-5">
            <figure className="relative m-0 overflow-hidden rounded-card border border-hairline bg-surface p-6 shadow-panel">
              <MapArt />
              <div className="relative mx-auto flex max-w-[15rem] items-center justify-center">
                <UpperWestMap className="h-auto w-full" />
              </div>
              <figcaption className="mt-5 flex items-center gap-2 border-t border-[var(--hairline)] pt-4 text-xs font-semibold text-ink-muted">
                <MapPinned className="h-4 w-4 text-primary" aria-hidden />
                {SITE.authority} · {SITE.regionName} · Ghana
              </figcaption>
            </figure>

            <figure className="m-0">
              <div className="rounded-[var(--radius-hero)] bg-surface p-1.5 shadow-lift ring-1 ring-[var(--hairline)]">
                <div className="relative aspect-[16/9] overflow-hidden rounded-[calc(var(--radius-hero)_-_0.375rem)]">
                  <Image
                    src="/images/stock/health-workers-meeting.jpg"
                    alt="Health workers at a training review meeting."
                    fill
                    sizes="(min-width: 1024px) 560px, 100vw"
                    className="object-cover"
                  />
                </div>
              </div>
              <figcaption className="mt-3 flex items-baseline justify-between gap-4 px-1 text-[11.5px] font-medium text-ink-subtle">
                <span>Health workers at a training review meeting.</span>
                <span className="t-mono shrink-0 text-[10px] uppercase tracking-[0.12em]">Photograph</span>
              </figcaption>
            </figure>
          </div>

          <div>
            <SectionHeading
              eyebrow="Regional identity"
              title={`Serving the ${SITE.regionName}.`}
              description={`The ${SITE.fullName} provides a centralised environment for organising and accessing training resources associated with programmes delivered within the region.`}
            />
            <p className="mt-6 max-w-[62ch] text-[15.5px] leading-[1.7] text-ink-muted">
              The platform supports the management of institutional learning materials, helping healthcare personnel
              access relevant training documents through a structured and reliable digital library.
            </p>
            <div className="mt-8 max-w-[62ch] rounded-card border border-hairline bg-accent-soft px-5 py-4">
              <p className="t-caption text-accent">Institutional scope</p>
              <p className="mt-2 text-[14.5px] font-bold leading-[1.65] text-ink">
                {SITE.institution} · {SITE.authority} · {SITE.tagline}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── The reference sheet ──────────────────────────────────────────────── */}
      <section aria-labelledby="faq-title" className="bg-surface-2/60">
        <div className="section-y mx-auto max-w-7xl px-5 sm:px-8">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <SectionHeading eyebrow="FAQ" title="Answers before you sign in." />
              <p className="mt-4 max-w-[40ch] text-sm text-ink-muted">
                Still stuck? Read the{" "}
                <Link
                  href="/contact"
                  className="font-bold text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                >
                  contact page
                </Link>{" "}
                for who to ask.
              </p>
              <div className="mt-6 max-w-[42ch] rounded-card border border-primary/20 bg-primary-soft px-5 py-4 text-[12.5px] leading-relaxed text-primary">
                Access is issued through the staff directory, not by self-registration alone. Password resets are
                issued by ICT and expire after one hour.
              </div>
            </div>
            <Faq items={FAQ.map((item) => ({ question: item.question, answer: item.answer }))} />
          </div>
        </div>
      </section>

      {/* ── Closing band ─────────────────────────────────────────────────────── */}
      <section aria-labelledby="cta-title" className="px-3 pb-16 pt-4 sm:px-5 sm:pb-20 sm:pt-6">
        <div className="mx-auto max-w-7xl overflow-hidden rounded-[var(--radius-hero)] bg-[var(--band)]">
          <div aria-hidden className="flag-stripe h-1 w-full" />
          <div className="grid gap-10 px-6 py-12 sm:px-10 sm:py-14 lg:grid-cols-[1.4fr_1fr] lg:items-center lg:gap-14">
            <div>
              <h2 id="cta-title" className="t-h2 text-[var(--band-ink)]">
                Your training resources, <span className="text-gold">organised and accessible.</span>
              </h2>
              <p className="mt-4 max-w-[58ch] text-[15px] leading-[1.7] text-[var(--band-ink-muted)]">
                Browse the Programme Areas and Programme Fields configured for the Upper West Regional Health
                Directorate. Open a Programme Field to see the trainings held for it, or sign in — access is for
                authorised Ghana Health Service personnel — to read what came with them.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <Link
                href="/programmes"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-pill)] bg-gold px-6 text-[14.5px] font-bold text-gold-ink transition-transform duration-fast hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
              >
                Explore Programme Areas
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-pill)] border border-[var(--band-hairline)] px-6 text-[14.5px] font-bold text-[var(--band-ink)] transition-colors duration-fast hover:border-[var(--band-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--band-ink)]"
              >
                Sign in to the Library
                <ArrowUpRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
