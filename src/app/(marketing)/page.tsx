import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, MapPinned } from "lucide-react";
import { UpperWestMap } from "@/components/brand/illustrations";
import { Faq } from "@/components/marketing/faq";
import { Reveal } from "@/components/marketing/reveal";
import { SectionHeading } from "@/components/marketing/section-heading";
import { ProgrammeIndexRow } from "@/components/programme/programme-tile";
import { FieldTileIcon } from "@/components/ui/field-tile-icon";
import { SITE } from "@/lib/site";
import { getPublicStatsCached } from "@/lib/server/public-queries";
import { listPublicAreas } from "@/lib/server/public-browse";

export const metadata: Metadata = {
  title: { absolute: `${SITE.name} | Ghana Health Service` },
  description: SITE.description,
};

/*
 * The public landing page is set as an institutional document: a ruled band of
 * identity at the top, an editorial opening with the live catalogue beside a
 * captioned plate, then numbered parts separated by hairlines rather than by
 * coloured bands. Every sentence, count, caveat and link is the same as before —
 * what changed is the material: serif display type, one green, one ochre, no
 * gradients, no floating cards, no shadows.
 */

const GUTTER = "mx-auto w-full max-w-[1200px] px-5 sm:px-6";
const PART = "border-t border-hairline";
const PART_INNER = "py-16 sm:py-20";
const LEDGER_LINK =
  "inline-flex items-center gap-1.5 border-b border-accent/60 pb-0.5 text-[13.5px] font-semibold text-primary transition-colors duration-fast hover:border-accent";

const PRIMARY_CTA =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-5 text-[14.5px] font-semibold text-primary-ink transition-colors duration-fast hover:bg-[var(--primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const SECONDARY_CTA =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-hairline bg-surface px-5 text-[14.5px] font-semibold text-ink transition-colors duration-fast hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

// Platform capabilities (7.5)

const FEATURES: { title: string; body: string }[] = [
  {
    title: "Centralised Resource Management",
    body: "Bring institutional training materials together in one organised digital environment. Find resources through their associated Programme Areas and Programme Fields.",
  },
  {
    title: "Structured Programme Organisation",
    body: "Navigate a clear hierarchy of Programme Areas, their respective Programme Fields and associated training materials.",
  },
  {
    title: "Document Version Control",
    body: "Maintain previous editions of training documents while clearly identifying the latest approved version.",
  },
  {
    title: "Review and Approval",
    body: "Support an organised review process that allows designated personnel to examine and approve submitted resources before publication.",
  },
  {
    title: "Resource Accountability",
    body: "Maintain records of resource submissions, reviews, approvals, updates and other supported activities.",
  },
  {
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

/** The five events of the illustrative timeline, in order. */
const TIMELINE: { label: string; note: string }[] = [
  { label: "Resource submitted", note: "Upload details recorded" },
  { label: "Review completed", note: "Reviewer identified" },
  { label: "Resource approved", note: "Approved for publication" },
  { label: "New version published", note: "Version number increased" },
  { label: "Previous version retained", note: "Remains readable and marked" },
];

/** The scattered-copies / organised-library comparison, row for row. */
const COMPARISON: { scattered: string; organised: string }[] = [
  { scattered: "Unversioned files", organised: "Programme Area" },
  { scattered: "Hard to find later", organised: "Programme Field" },
  { scattered: "Which copy is current?", organised: "Training Material" },
];

export default async function LandingPage() {
  const [stats, areas] = await Promise.all([getPublicStatsCached(), listPublicAreas()]);
  // `undefined` means the database did not answer: the section is omitted rather
  // than shown with empty numbers. `[]` is a real answer and gets the empty state.
  const previewAreas = Array.isArray(areas) ? areas.slice(0, 6) : null;
  /*
   * A counter reading "0" is not a fact about the library, it is the absence of
   * one: nothing published yet, or nothing filed in that shape. Showing it
   * makes a seeded install look broken, so a zero is dropped and the row sizes
   * itself to what is left. All zero means there is nothing to glance at.
   */
  const statCards = (
    stats
      ? [
          { value: stats.programmeAreas, label: "Programme Areas" },
          { value: stats.programmeFields, label: "Programme Fields" },
          { value: stats.files, label: "Files attached to trainings" },
          { value: stats.trainings, label: "Training Sessions" },
        ]
      : []
  ).filter((stat) => stat.value > 0);

  return (
    <>
      {/* Opening — the statement, the way in, the living numbers, the plate. */}
      <section aria-labelledby="hero-title" className="border-b border-hairline">
        <div className="mx-auto grid w-full max-w-[1200px] items-start gap-12 px-5 pb-14 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16 lg:pb-20 lg:pt-20 xl:grid-cols-[minmax(0,1fr)_25rem]">
          <div>
            <Reveal>
              {/* A bare institutional line, not a badge above the headline. */}
              <p className="t-caption mb-6 flex items-center gap-2.5 text-ink-subtle">
                <span aria-hidden className="h-px w-8 bg-accent" />
                {SITE.institution} · {SITE.regionName}
              </p>
              <h1 id="hero-title" className="t-display text-ink">
                Knowledge organised.{" "}
                <span className="block text-primary">Training resources within reach.</span>
              </h1>
            </Reveal>

            <Reveal delay={0.05}>
              <p className="mt-7 max-w-xl text-[16.5px] leading-relaxed text-ink-muted">
                The {SITE.fullName} keeps a record of the trainings GHS runs in the {SITE.regionName} and the files
                attached to them. Browse Programme Areas and Programme Fields; a published training and its files appear
                under the field it was filed in.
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

            {/* Live catalogue ledger. The figures sit under the CTAs the way a
                stock line sits under a masthead: same size, same weight, ruled. */}
            {statCards.length > 0 && (
              <Reveal delay={0.1}>
                <section aria-labelledby="stats-title" className="mt-12 border-t border-hairline pt-6">
                  <h2 id="stats-title" className="t-caption text-ink-subtle">
                    The library at a glance.
                  </h2>
                  <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4 sm:gap-x-0">
                    {statCards.map((stat) => (
                      <div
                        key={stat.label}
                        className="flex flex-col-reverse border-t border-hairline pt-3 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0 sm:first:border-l-0 sm:first:pl-0"
                      >
                        <dt className="mt-2 text-[12px] leading-snug text-ink-muted">{stat.label}</dt>
                        <dd className="t-mono text-[26px] font-semibold leading-none text-ink">
                          {stat.value.toLocaleString("en-GB")}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-5 max-w-xl text-[12px] leading-relaxed text-ink-subtle">
                    Counts are drawn from publicly visible taxonomy, the files attached to published Training Sessions,
                    and those sessions themselves, recorded for the Upper West Region.
                  </p>
                </section>
              </Reveal>
            )}
          </div>

          <Reveal delay={0.06}>
            <figure className="m-0">
              <div className="relative aspect-[4/3] overflow-hidden rounded-plate border border-hairline bg-surface-2">
                <Image
                  src="/images/stock/health-workers.jpg"
                  alt="Health workers in a hospital corridor."
                  fill
                  priority
                  sizes="(min-width: 1024px) 400px, 100vw"
                  className="object-cover"
                />
              </div>
              <figcaption className="mt-3 flex items-baseline justify-between gap-4 border-t border-hairline-soft pt-2 text-[11.5px] text-ink-subtle">
                <span>Health workers in a hospital corridor.</span>
                <span className="t-mono shrink-0 text-[10.5px] uppercase tracking-[0.1em]">Photograph</span>
              </figcaption>
            </figure>
          </Reveal>
        </div>
      </section>

      {/* Part 1 — why the library exists, with the comparison ruled beside it. */}
      <section aria-labelledby="problem-title" className={PART}>
        <div className={`${GUTTER} ${PART_INNER}`}>
          <div className="grid gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-20">
            <div>
              <SectionHeading
                title="Training knowledge should never get lost."
                description="Training resources are essential to continuous professional development and effective healthcare delivery. However, materials shared through messaging platforms and informal channels can become difficult to retrieve, organise and maintain. Important documents may get buried in conversations, and outdated copies can continue circulating long after newer versions have been introduced."
              />
              <p className="mt-6 text-[15.5px] leading-relaxed text-ink-muted">
                The {SITE.name} provides a structured digital environment where training resources are organised under
                their respective Programme Areas and Programme Fields. Every resource can be associated with its version
                history, upload details and review information, making institutional learning materials easier to
                locate, maintain and reference.
              </p>
              <Link href="/programmes" className={`${LEDGER_LINK} mt-7`}>
                Explore the library
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>

            {/* A comparison is a table. Two columns, the same three rows, so the
                contrast is read across rather than guessed at. */}
            <div aria-hidden className="self-start border-t border-hairline">
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">Scattered copies compared with the organised library</caption>
                <thead>
                  <tr>
                    <th scope="col" className="t-caption w-1/2 border-b border-hairline py-3 pr-4 text-ink-subtle">
                      Scattered copies
                    </th>
                    <th scope="col" className="t-caption w-1/2 border-b border-hairline py-3 pl-4 text-primary">
                      Organised library
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON.map((row) => (
                    <tr key={row.scattered}>
                      <td className="border-b border-hairline-soft py-3.5 pr-4 align-top text-[13.5px] text-ink-subtle line-through decoration-hairline">
                        {row.scattered}
                      </td>
                      <td className="border-b border-hairline-soft py-3.5 pl-4 align-top text-[13.5px] font-semibold text-ink">
                        {row.organised}
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td className="py-3.5 pr-4 align-top text-[13.5px] text-ink-subtle">—</td>
                    <td className="py-3.5 pl-4 align-top">
                      <span className="flex items-center gap-1.5 text-[13px] font-semibold text-accent">
                        Version control · review · audit history
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Part 2 — six capabilities, as an index rather than six cards. */}
      <section aria-labelledby="features-title" className={PART}>
        <div className={`${GUTTER} ${PART_INNER}`}>
          <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <SectionHeading
              title="Everything organised in one place."
              description="A structured approach to managing training resources, from initial submission to approved publication and future reference."
            />
          </div>

          <ul className="mt-12 grid border-t border-hairline sm:grid-cols-2 sm:gap-x-12">
            {FEATURES.map((feature, index) => (
              <li
                key={feature.title}
                className="flex gap-4 border-b border-hairline-soft py-5 sm:py-6"
              >
                <span aria-hidden className="t-mono w-6 shrink-0 pt-0.5 text-[12px] font-semibold text-accent">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="text-[15.5px] font-semibold leading-snug text-ink">{feature.title}</h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-muted">{feature.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Part 3 — the lifecycle, as one ruled strip rather than a gradient line. */}
      <section aria-labelledby="how-title" className={PART}>
        <div className={`${GUTTER} ${PART_INNER}`}>
          <SectionHeading
            title="From resource submission to easy access."
            description="The library provides a structured approach to managing institutional training materials throughout their lifecycle."
          />
          <ol className="mt-12 grid border-t border-hairline md:grid-cols-4">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="border-b border-hairline-soft py-5 md:border-b-0 md:border-l md:border-hairline-soft md:py-6 md:pl-6 md:first:border-l-0 md:first:pl-0"
              >
                <span aria-hidden className="t-mono block text-[12px] font-semibold text-accent">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-2 text-[15.5px] font-semibold text-ink">{step.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Part 4 — the catalogue. Codes in mono, figures in a column, rules between. */}
      {previewAreas !== null && (
        <section aria-labelledby="areas-title" className={PART}>
          <div className={`${GUTTER} ${PART_INNER}`}>
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              <SectionHeading
                title="Explore our Programme Areas."
                description="Browse the Programme Areas configured for the Upper West Regional Health Directorate. Open a Programme Area to view its Programme Fields; listings for published Training Materials appear under the relevant Programme Field when available."
              />
              <Link href="/programmes" className={`${LEDGER_LINK} shrink-0 sm:mb-1`}>
                All Programme Areas
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>

            {previewAreas.length === 0 ? (
              <div className="mt-10 border-t border-hairline pt-8">
                <p className="text-sm font-semibold text-ink">No Programme Areas are available yet.</p>
                <p className="mt-1.5 text-sm text-ink-muted">
                  Programme Areas appear here once they have been configured for public browsing.
                </p>
              </div>
            ) : (
              <Reveal className="mt-10">
                <ul className="border-t border-hairline">
                  {previewAreas.map((area) => {
                    const figures = [
                      `${area.areaCount} ${area.areaCount === 1 ? "Programme Field" : "Programme Fields"}`,
                      `${area.fileCount} ${area.fileCount === 1 ? "file" : "files"}`,
                      typeof area.trainingCount === "number"
                        ? `${area.trainingCount} ${area.trainingCount === 1 ? "Training Session" : "Training Sessions"}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ");

                    return (
                      <li key={area.id} className="list-none">
                        <ProgrammeIndexRow
                          code={area.code}
                          name={area.name}
                          description={area.description}
                          href={`/programmes/${area.code}`}
                          figures={figures}
                          cta="Open"
                          icon={<FieldTileIcon code={area.code} size={34} />}
                        />
                      </li>
                    );
                  })}
                </ul>
              </Reveal>
            )}
          </div>
        </section>
      )}

      {/* Part 5 — what a version history actually records. */}
      <section aria-labelledby="history-title" className={PART}>
        <div className={`${GUTTER} ${PART_INNER}`}>
          <div className="grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-20">
            <div>
              <SectionHeading
                title="Version history for published materials."
                description="Knowing which version is current and how a document changed helps authorised staff manage published training materials."
              />
              <p className="mt-6 text-[15.5px] leading-relaxed text-ink-muted">
                When a material is published, its version and review details are recorded. The library keeps previous
                versions available to authorised users according to the material&apos;s access rules.
              </p>
              <p className="mt-6 border-l-2 border-accent pl-5 text-[15px] font-semibold leading-relaxed text-ink">
                Know what changed. Know who reviewed it. Know which version you are using.
              </p>
            </div>

            <div className="self-start">
              <p className="t-caption flex items-center justify-between gap-4 border-b border-hairline pb-2 text-ink-subtle">
                <span>Illustrative resource timeline</span>
                <span className="t-mono text-[10.5px] tracking-[0.1em]">01—05</span>
              </p>
              <ol>
                {TIMELINE.map((event, index) => (
                  <li
                    key={event.label}
                    className="flex items-baseline gap-4 border-b border-hairline-soft py-3.5 last:border-b-0"
                  >
                    <span aria-hidden className="t-mono w-6 shrink-0 text-[11.5px] font-semibold text-accent">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[14px] font-semibold text-ink">{event.label}</span>
                      <span className="mt-0.5 block text-[12.5px] text-ink-muted">{event.note}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* Part 6 — who it serves, as a role index rather than eight cards. */}
      <section aria-labelledby="audience-title" className={PART}>
        <div className={`${GUTTER} ${PART_INNER}`}>
          <SectionHeading
            title="Supporting the healthcare workforce."
            description="A shared resource environment for professionals involved in healthcare delivery, programme work and institutional training."
          />
          <ul className="mt-10 grid border-t border-hairline sm:grid-cols-2 sm:gap-x-12">
            {AUDIENCE.map((item) => (
              <li key={item.title} className="flex items-baseline gap-4 border-b border-hairline-soft py-4">
                <span aria-hidden className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent" />
                <div>
                  <h3 className="text-[14.5px] font-semibold text-ink">{item.title}</h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{item.body}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-6 max-w-3xl text-[12.5px] leading-relaxed text-ink-subtle">
            This list is illustrative, not exhaustive. Access depends on the staff directory and assigned role; material
            availability depends on what has been published.
          </p>
        </div>
      </section>

      {/* Part 7 — the region, with the map as a plate and the second photograph. */}
      <section aria-labelledby="region-title" className={PART}>
        <div className={`${GUTTER} ${PART_INNER}`}>
          <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
            <div className="space-y-6">
              <figure className="m-0">
                <div className="flex items-center justify-center rounded-plate border border-hairline bg-surface px-6 py-10">
                  <UpperWestMap className="h-auto w-full max-w-[15rem]" />
                </div>
                <figcaption className="mt-3 flex items-baseline justify-between gap-4 border-t border-hairline-soft pt-2 text-[11.5px] text-ink-subtle">
                  <span className="flex items-center gap-1.5">
                    <MapPinned className="h-3.5 w-3.5 text-accent" aria-hidden />
                    {SITE.authority} · {SITE.regionName} · Ghana
                  </span>
                  <span className="t-mono shrink-0 text-[10.5px] uppercase tracking-[0.1em]">Map</span>
                </figcaption>
              </figure>

              <figure className="m-0">
                <div className="relative aspect-[16/9] overflow-hidden rounded-plate border border-hairline bg-surface-2">
                  <Image
                    src="/images/stock/health-workers-meeting.jpg"
                    alt="Health workers at a training review meeting."
                    fill
                    sizes="(min-width: 1024px) 560px, 100vw"
                    className="object-cover"
                  />
                </div>
                <figcaption className="mt-3 flex items-baseline justify-between gap-4 border-t border-hairline-soft pt-2 text-[11.5px] text-ink-subtle">
                  <span>Health workers at a training review meeting.</span>
                  <span className="t-mono shrink-0 text-[10.5px] uppercase tracking-[0.1em]">Photograph</span>
                </figcaption>
              </figure>
            </div>

            <div>
              <SectionHeading
                title={`Serving the ${SITE.regionName}.`}
                description={`The ${SITE.fullName} provides a centralised environment for organising and accessing training resources associated with programmes delivered within the region.`}
              />
              <p className="mt-6 text-[15.5px] leading-relaxed text-ink-muted">
                The platform supports the management of institutional learning materials, helping healthcare personnel
                access relevant training documents through a structured and reliable digital library.
              </p>
              <div className="mt-8 border-t border-hairline pt-4">
                <p className="t-caption text-ink-subtle">Institutional scope</p>
                <p className="mt-2 text-[14.5px] font-semibold leading-relaxed text-ink">
                  {SITE.institution} · {SITE.authority} · {SITE.tagline}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Part 8 — the reference sheet. */}
      <section aria-labelledby="faq-title" className={PART}>
        <div className={`${GUTTER} ${PART_INNER}`}>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <SectionHeading title="Answers before you sign in." />
              <p className="mt-4 text-[14px] text-ink-muted">
                Still stuck? Read the{" "}
                <Link
                  href="/contact"
                  className="font-semibold text-primary underline decoration-accent/60 underline-offset-4 hover:decoration-accent"
                >
                  contact page
                </Link>{" "}
                for who to ask.
              </p>
              <p className="mt-6 border-t border-hairline pt-4 text-[12px] leading-relaxed text-ink-subtle">
                Access is issued through the staff directory, not by self-registration alone. Password resets are
                issued by ICT and expire after one hour.
              </p>
            </div>
            <div>
              <Faq items={FAQ.map((item) => ({ question: item.question, answer: item.answer }))} />
            </div>
          </div>
        </div>
      </section>

      {/* Closing — a solid band, the way an institutional document ends. The band
          carries its own ink token so it stays a dark forest block in both themes
          rather than turning pale in dark mode. */}
      <section aria-labelledby="cta-title" className="border-t border-hairline px-5 py-14 sm:px-6 sm:py-16">
        <div className="mx-auto max-w-[1200px]">
          <div className="grid gap-8 rounded-card bg-[var(--band)] px-6 py-10 sm:px-10 sm:py-12 lg:grid-cols-[1.5fr_1fr] lg:items-center lg:gap-14">
            <div>
              <h2 id="cta-title" className="t-h2 text-[var(--band-ink)]">
                Your training resources, organised and accessible.
              </h2>
              <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[var(--band-ink-muted)]">
                Browse the Programme Areas and Programme Fields configured for the Upper West Regional Health
                Directorate. Open a Programme Field to see the trainings held for it, or sign in — access is for
                authorised Ghana Health Service personnel — to read what came with them.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <Link
                href="/programmes"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-[var(--band-ink)] px-5 text-[14.5px] font-semibold text-[var(--band)] transition-opacity duration-fast hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--band-ink)]"
              >
                Explore Programme Areas
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-[var(--band-hairline)] px-5 text-[14.5px] font-semibold text-[var(--band-ink)] transition-colors duration-fast hover:border-[var(--band-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--band-ink)]"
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
