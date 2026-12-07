import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  ClipboardCheck,
  Download,
  Eye,
  FileSpreadsheet,
  Gauge,
  MapPin,
  TrendingUp,
  Users,
} from "lucide-react";
import { AreaChart } from "@/components/charts/area-chart";
import { BarChart } from "@/components/charts/bar-chart";
import { ChartCard, EmptyChart, chartColor } from "@/components/charts/chart-card";
import { DonutChart } from "@/components/charts/donut-chart";
import { KpiCard, KpiGrid } from "@/components/charts/kpi-card";
import { RankBars } from "@/components/charts/rank-bars";
import { AnalyticsFilterBar, analyticsHref, type FilterState } from "@/components/insights/analytics-filter-bar";
import { LiveRefresh } from "@/components/layout/live-refresh";
import { MetricDefinitions } from "@/components/insights/metric-definitions";
import { SectionNav, isInsightsSection, type InsightsSection } from "@/components/insights/section-nav";
import { DataUnavailable } from "@/components/ui/data-unavailable";
import { PageHeader } from "@/components/ui/page-header";
import { buttonClass } from "@/components/ui/button";
import { deriveFindings } from "@/lib/analytics-findings";
import { resolveAnalyticsRange, type AnalyticsRange } from "@/lib/analytics-range";
import { dateKeyInTimeZone } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { MATERIAL_TYPE_COLORS, MATERIAL_TYPE_LABELS } from "@/lib/labels";
import { periodDelta, periodDeltaLabel } from "@/lib/period-delta";
import {
  getAnalyticsFilterOptions,
  getAttendanceAnalytics,
  getFieldReads,
  getOverviewAnalytics,
  getTrainingPerformance,
  type AnalyticsViewer,
} from "@/lib/server/analytics-queries";
import { getInsights, getTypeMix } from "@/lib/server/insights-queries";
import { mapLimit, withDeadline } from "@/lib/server/page-data";
import { programmeGrantsFor } from "@/lib/server/programme-scope";
import { requireRole } from "@/lib/server/rbac";

export const dynamic = "force-dynamic";

export const metadata = { title: "Insights" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuidOrNull(value: string | undefined): string | null {
  return value && UUID.test(value) ? value : null;
}

function number(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : value.toLocaleString("en-GB");
}

/** A comparison chip's change, or `null` when there is nothing honest to compare with. */
function change(current: number, previous: number | null | undefined) {
  if (previous === null || previous === undefined) return { delta: null, deltaLabel: null };
  return { delta: periodDelta(current, previous), deltaLabel: periodDeltaLabel(current, previous) };
}

export default async function InsightsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireRole(["SYSTEM_ADMIN", "FACILITATOR"]);
  const params = await searchParams;
  const single = (key: string): string | undefined => {
    const value = params[key];
    return typeof value === "string" ? value : undefined;
  };

  const section: InsightsSection = isInsightsSection(single("section")) ? (single("section") as InsightsSection) : "overview";
  const range = resolveAnalyticsRange({
    preset: single("range"),
    from: single("from"),
    to: single("to"),
    compare: single("compare"),
    today: dateKeyInTimeZone(),
  });
  const filters: FilterState = {
    areaId: uuidOrNull(single("area")),
    fieldId: uuidOrNull(single("field")),
    districtId: uuidOrNull(single("district")),
  };

  /*
   * Scope comes from the database, on every request, exactly as `/trainings` reads
   * it. A facilitator's figures are their programmes' figures because the SQL says
   * so — not because the page remembered to hide a card.
   */
  const grants = session.role === "FACILITATOR" ? await programmeGrantsFor(session.sub) : undefined;
  const viewer: AnalyticsViewer = {
    id: session.id,
    role: session.role,
    region: session.region,
    directorate: session.directorate,
    grade: session.grade,
    districtId: session.districtId,
    unitHead: session.unitHead,
    grants,
  };

  const admin = session.role === "SYSTEM_ADMIN";
  const reviewer = admin || session.unitHead === true;

  const optionsResult = await withDeadline("insights.options", () => getAnalyticsFilterOptions());
  const options = optionsResult.ok
    ? optionsResult.data
    : { areas: [], fields: [], districts: [] };

  /*
   * The section's figures get the deadline and the honest failure card: a section
   * of charts without its numbers is not a page, it is wallpaper. The filter
   * options above are decoration — if they fail, the page still reports figures
   * for the whole scope and says the filter list is missing.
   */
  const data = await withDeadline(`insights.${section}`, async () => {
    switch (section) {
      case "training": {
        const [overview, performance] = await mapLimit(
          [() => getOverviewAnalytics(viewer, range, filters), () => getTrainingPerformance(viewer, range, filters)],
          2,
        );
        return { kind: "training" as const, overview, performance };
      }
      case "attendance": {
        const [attendance, overview] = await mapLimit(
          [() => getAttendanceAnalytics(viewer, range, filters), () => getOverviewAnalytics(viewer, range, filters)],
          2,
        );
        return { kind: "attendance" as const, attendance, overview };
      }
      case "library": {
        const [overview, insights, typeMix, fieldReads] = await mapLimit(
          [
            () => getOverviewAnalytics(viewer, range, filters),
            () => getInsights(session),
            () => getTypeMix(session),
            () => getFieldReads(viewer, range, filters),
          ],
          4,
        );
        return { kind: "library" as const, overview, insights, typeMix, fieldReads };
      }
      default: {
        const overview = await getOverviewAnalytics(viewer, range, filters);
        return { kind: "overview" as const, overview };
      }
    }
  }, 8_000);

  if (!data.ok) {
    return (
      <DataUnavailable
        title="Insights did not load"
        description="The figures for this section could not be read in time. Nothing is cached, so nothing here is stale or lost — the numbers are recomputed from current records."
        requestId={data.requestId}
        hint={data.hint}
      />
    );
  }

  const hrefFor = (key: InsightsSection) => analyticsHref(key, range, filters);

  return (
    <div className="space-y-6">
      <PageHeader
        title={admin ? "Service insights" : "Programme insights"}
        description={
          admin
            ? "Training activity, reported attendance and Training Material use across the service, in the period you choose. Every figure respects the period, the filters and your permissions."
            : "Training activity, reported attendance and Training Material use within the Programme Areas and Programme Fields you hold, in the period you choose."
        }
        actions={
          <>
            <Link href="/trainings" className={buttonClass({ variant: "secondary" })}>
              Open Trainings
            </Link>
            {reviewer && (
              <Link href="/review" className={buttonClass({ variant: "ghost" })}>
                Review queue
              </Link>
            )}
          </>
        }
      />

      <LiveRefresh label="service insights" seconds={30} status />

      <AnalyticsFilterBar section={section} range={range} filters={filters} options={options} />

      <SectionNav section={section} hrefFor={hrefFor} />

      {!optionsResult.ok && (
        <p className="rounded-control border border-warn/40 bg-warn/10 px-4 py-3 text-sm leading-relaxed text-ink">
          The filter lists did not load, so the figures below cover everything in your scope. Reload to choose a
          Programme Area, Programme Field or district.
        </p>
      )}

      {data.data.kind === "overview" && (
        <OverviewSection data={data.data.overview} range={range} section={section} filters={filters} />
      )}
      {data.data.kind === "training" && <TrainingSection data={data.data} range={range} section={section} filters={filters} />}
      {data.data.kind === "attendance" && (
        <AttendanceSection data={data.data} range={range} section={section} filters={filters} />
      )}
      {data.data.kind === "library" && <LibrarySection data={data.data} range={range} section={section} filters={filters} />}

      <MetricDefinitions items={DEFINITIONS} note={DEFINITION_NOTE} />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Shared pieces                                                               */
/* -------------------------------------------------------------------------- */

function SectionHeading({ title, description, actions }: { title: string; description: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-lg font-bold tracking-tight text-ink">{title}</h2>
        <p className="mt-1 max-w-[72ch] text-sm leading-relaxed text-ink-muted">{description}</p>
      </div>
      {actions}
    </div>
  );
}

function Findings({ items }: { items: ReturnType<typeof deriveFindings> }) {
  return (
    <section aria-labelledby="findings-heading" className="rounded-card border border-hairline bg-surface p-5 shadow-panel">
      <h2 id="findings-heading" className="flex items-center gap-2 text-base font-bold text-ink">
        <Gauge className="h-4 w-4 text-primary" aria-hidden />
        What the figures say
      </h2>
      <p className="mt-1 text-sm text-ink-muted">Each line restates a number below. Nothing here is inferred.</p>
      <ul className="mt-4 space-y-2">
        {items.map((finding) => (
          <li key={finding.text} className="flex items-start gap-2 text-sm leading-relaxed text-ink">
            {finding.tone === "watch" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
            ) : (
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
            )}
            {finding.text}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ExportLink({ section, range, filters }: { section: string; range: AnalyticsRange; filters: FilterState }) {
  const href = analyticsHref(section, range, filters);
  return (
    <a
      href={`/insights/export${href.slice("/insights".length)}`}
      className={buttonClass({ variant: "ghost", size: "sm" })}
      download
    >
      <FileSpreadsheet className="h-4 w-4" aria-hidden />
      Download CSV
    </a>
  );
}

/* -------------------------------------------------------------------------- */
/* Overview                                                                    */
/* -------------------------------------------------------------------------- */

function OverviewSection({
  data,
  range,
  section,
  filters,
}: {
  data: Awaited<ReturnType<typeof getOverviewAnalytics>>;
  range: AnalyticsRange;
  section: string;
  filters: FilterState;
}) {
  const { current, previous } = data;
  const findings = deriveFindings({
    created: current.records,
    held: current.held,
    cancelled: current.cancelled,
    previousCreated: previous ? previous.records : null,
    attendees: current.attendees,
    heldWithoutCount: current.heldWithoutCount,
    publishedWithoutOpens: data.publishedWithoutOpens,
    published: data.published,
    districtsWithoutTraining: data.districtsWithoutTraining,
    fieldsWithoutAnything: data.fieldsWithoutAnything,
  });

  const recordsChange = change(current.records, previous?.records);
  const heldChange = change(current.held, previous?.held);
  const attendeesChange = change(current.attendees, previous?.attendees);
  const opensChange = change(current.opens, previous?.opens);
  const hasTraining = current.records > 0;

  return (
    <>
      <SectionHeading
        title="This period at a glance"
        description={`Training records organised between ${formatDate(range.from)} and ${formatDate(range.to)}, with the figures for the comparison period shown beside them.`}
        actions={<ExportLink section={section} range={range} filters={filters} />}
      />

      <KpiGrid>
        <KpiCard
          icon={ClipboardCheck}
          label="Training records"
          value={current.records}
          hint={`${current.held.toLocaleString("en-GB")} held · ${current.planned.toLocaleString("en-GB")} planned · ${current.cancelled.toLocaleString("en-GB")} cancelled`}
          {...recordsChange}
          color="var(--chart-3)"
        />
        <KpiCard
          icon={CalendarCheck}
          label="Trainings held"
          value={current.held}
          hint="Records marked Held and dated inside the period"
          {...heldChange}
          color="var(--chart-4)"
        />
        <KpiCard
          icon={Users}
          label="Reported attendees"
          value={current.attendees}
          hint="Sum of attendee counts on held records — not unique people"
          {...attendeesChange}
          color="var(--chart-1)"
        />
        <KpiCard
          icon={Eye}
          label="Material opens"
          value={current.opens}
          hint={`${number(current.uniqueReaders)} identified staff opened something · ${current.downloads.toLocaleString("en-GB")} downloads`}
          {...opensChange}
          color="var(--chart-2)"
        />
      </KpiGrid>

      <Findings items={findings} />

      <ChartCard
        title="Training records by status"
        description={`Records organised per ${range.granularity === "week" ? "week" : "month"}, split by whether they were held, planned or cancelled.`}
        series={[
          { label: "Held", color: "var(--chart-4)" },
          { label: "Planned", color: "var(--chart-1)" },
          { label: "Cancelled", color: "var(--chart-2)" },
        ]}
        table={{
          head: ["Period", "Held", "Planned", "Cancelled"],
          rows: data.series.points.map((point, index) => [
            point.label,
            data.series.held[index] ?? 0,
            data.series.planned[index] ?? 0,
            data.series.cancelled[index] ?? 0,
          ]),
        }}
      >
        {hasTraining ? (
          <BarChart
            labels={data.series.points.map((point) => point.label)}
            series={[
              { label: "Held", color: "var(--chart-4)", values: data.series.held },
              { label: "Planned", color: "var(--chart-1)", values: data.series.planned },
              { label: "Cancelled", color: "var(--chart-2)", values: data.series.cancelled },
            ]}
            height={260}
          />
        ) : (
          <EmptyChart message="No training records were organised in this period. Widen the period or clear the filters." />
        )}
      </ChartCard>

      <ChartCard
        title="Material opens and downloads"
        description="Opens from the daily reading ledger, downloads from the file-issue audit trail. Neither is a completion."
        series={[
          { label: "Opens", color: "var(--chart-1)" },
          { label: "Downloads", color: "var(--chart-2)" },
        ]}
        table={{
          head: ["Period", "Opens", "Downloads"],
          rows: data.traffic.points.map((point, index) => [
            point.label,
            data.traffic.opens[index] ?? 0,
            data.traffic.downloads[index] ?? 0,
          ]),
        }}
      >
        {current.opens + current.downloads > 0 ? (
          <AreaChart
            labels={data.traffic.points.map((point) => point.label)}
            series={[
              { label: "Opens", color: "var(--chart-1)", values: data.traffic.opens },
              { label: "Downloads", color: "var(--chart-2)", values: data.traffic.downloads },
            ]}
            height={260}
          />
        ) : (
          <EmptyChart message="Nobody opened or downloaded a Training Material in this period." />
        )}
      </ChartCard>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard
          title="Training by district"
          description="Records organised in each district, highest first. Districts with no record in the period are absent, not zero-barred."
          table={{
            head: ["District", "Records"],
            rows: data.districts.map((row) => [row.label, row.value]),
          }}
        >
          {data.districts.length > 0 ? (
            <RankBars
              unit="records"
              items={data.districts.map((row, index) => ({
                label: row.label,
                value: row.value,
                color: chartColor(index),
              }))}
            />
          ) : (
            <EmptyChart message="No district recorded a training in this period." />
          )}
        </ChartCard>

        <ChartCard
          title="Training by Programme Field"
          description="Records organised under each Programme Field, with the Programme Area above it."
          table={{
            head: ["Programme Area", "Programme Field", "Records"],
            rows: data.fields.map((row) => [row.parent, row.label, row.value]),
          }}
        >
          {data.fields.length > 0 ? (
            <RankBars
              unit="records"
              items={data.fields.map((row, index) => ({
                label: row.label,
                hint: `Programme Area: ${row.parent}`,
                value: row.value,
                color: chartColor(index + 2),
              }))}
            />
          ) : (
            <EmptyChart message="No Programme Field recorded a training in this period." />
          )}
        </ChartCard>
      </div>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Training                                                                    */
/* -------------------------------------------------------------------------- */

function TrainingSection({
  data,
  range,
  section,
  filters,
}: {
  data: {
    overview: Awaited<ReturnType<typeof getOverviewAnalytics>>;
    performance: Awaited<ReturnType<typeof getTrainingPerformance>>;
  };
  range: AnalyticsRange;
  section: string;
  filters: FilterState;
}) {
  const { overview, performance } = data;
  const quality = performance.quality;
  const incomplete = quality.missingAttendees + quality.missingFacility + quality.missingClassification;

  return (
    <>
      <SectionHeading
        title="Training performance"
        description="Records organised in the period, their status, and how complete the record is. A filed date is a paperwork date; an organised date is when the training happened."
        actions={<ExportLink section={section} range={range} filters={filters} />}
      />

      <KpiGrid>
        <KpiCard
          icon={ClipboardCheck}
          label="Records in period"
          value={performance.records}
          hint={`${performance.newlyFiled.toLocaleString("en-GB")} filed during the period, whenever held`}
          {...change(performance.records, overview.previous?.records)}
          color="var(--chart-3)"
        />
        <KpiCard
          icon={CalendarCheck}
          label="Held"
          value={performance.held}
          hint={`${performance.planned.toLocaleString("en-GB")} still planned · ${performance.cancelled.toLocaleString("en-GB")} cancelled`}
          {...change(performance.held, overview.previous?.held)}
          color="var(--chart-4)"
        />
        <KpiCard
          icon={Gauge}
          label="Awaiting review"
          value={performance.awaitingReview}
          hint="Facilitator records waiting for a unit head"
          color="var(--chart-1)"
        />
        <KpiCard
          icon={CalendarCheck}
          label="Average recorded length"
          value={performance.averageDays === null ? "—" : `${performance.averageDays} days`}
          hint={
            performance.averageDays === null
              ? "No held record carries both dates"
              : `Calendar days end to end; longest ${performance.longestDays.toLocaleString("en-GB")}`
          }
          color="var(--chart-2)"
        />
      </KpiGrid>

      <ChartCard
        title="Records by status over time"
        description="Every record is counted once, in the bucket of the date it was organised."
        series={[
          { label: "Held", color: "var(--chart-4)" },
          { label: "Planned", color: "var(--chart-1)" },
          { label: "Cancelled", color: "var(--chart-2)" },
        ]}
        table={{
          head: ["Period", "Held", "Planned", "Cancelled"],
          rows: overview.series.points.map((point, index) => [
            point.label,
            overview.series.held[index] ?? 0,
            overview.series.planned[index] ?? 0,
            overview.series.cancelled[index] ?? 0,
          ]),
        }}
      >
        {performance.records > 0 ? (
          <BarChart
            labels={overview.series.points.map((point) => point.label)}
            series={[
              { label: "Held", color: "var(--chart-4)", values: overview.series.held },
              { label: "Planned", color: "var(--chart-1)", values: overview.series.planned },
              { label: "Cancelled", color: "var(--chart-2)", values: overview.series.cancelled },
            ]}
            height={260}
          />
        ) : (
          <EmptyChart message="No records in this period." />
        )}
      </ChartCard>

      <div className="grid gap-6 xl:grid-cols-2">
        <section aria-labelledby="quality-heading" className="rounded-card border border-hairline bg-surface p-5 shadow-panel">
          <h2 id="quality-heading" className="text-base font-bold text-ink">
            Record completeness
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-muted">
            Counts of records missing a field somebody will later need. These are the gaps that make a figure
            unanswerable, so they are reported rather than hidden.
          </p>
          <dl className="mt-4 divide-y divide-hairline/60 text-sm">
            {[
              { term: "Held without an attendee count", value: quality.missingAttendees },
              { term: "No facility or venue recorded", value: quality.missingFacility },
              { term: "No Programme Area or Field", value: quality.missingClassification },
              { term: "No summary or notes", value: quality.missingDescription },
              { term: "End date before start date", value: quality.reversedDates },
            ].map((row) => (
              <div key={row.term} className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-ink-muted">{row.term}</dt>
                <dd className="shrink-0 font-semibold tabular-nums text-ink">{number(row.value)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-ink-muted">
            {incomplete === 0
              ? "Every record in this period carries the details a report would need."
              : `${incomplete.toLocaleString("en-GB")} of ${performance.records.toLocaleString("en-GB")} records are missing a geography or classification detail.`}
          </p>
        </section>

        <ChartCard
          title="Records by Programme Field"
          description="Records organised under each Programme Field, with the Programme Area above it."
          table={{
            head: ["Programme Area", "Programme Field", "Records"],
            rows: overview.fields.map((row) => [row.parent, row.label, row.value]),
          }}
        >
          {overview.fields.length > 0 ? (
            <RankBars
              unit="records"
              items={overview.fields.map((row, index) => ({
                label: row.label,
                hint: `Programme Area: ${row.parent}`,
                value: row.value,
                color: chartColor(index),
              }))}
            />
          ) : (
            <EmptyChart message="No Programme Field recorded a training in this period." />
          )}
        </ChartCard>
      </div>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Attendance                                                                  */
/* -------------------------------------------------------------------------- */

function AttendanceSection({
  data,
  range,
  section,
  filters,
}: {
  data: {
    attendance: Awaited<ReturnType<typeof getAttendanceAnalytics>>;
    overview: Awaited<ReturnType<typeof getOverviewAnalytics>>;
  };
  range: AnalyticsRange;
  section: string;
  filters: FilterState;
}) {
  const { attendance } = data;
  const coverage = attendance.held > 0 ? Math.round((attendance.heldWithCount / attendance.held) * 100) : null;

  return (
    <>
      <SectionHeading
        title="Attendance and reach"
        description="Three measures that are never added together: the attendee count a register reported, the named roster entries behind it, and the distinct staff those names identify."
        actions={<ExportLink section={section} range={range} filters={filters} />}
      />

      <KpiGrid>
        <KpiCard
          icon={Users}
          label="Reported attendees"
          value={attendance.attendees}
          hint="Sum of counts entered on held records — a total of reports, not of people"
          {...change(attendance.attendees, data.overview.previous?.attendees)}
          color="var(--chart-1)"
        />
        <KpiCard
          icon={Gauge}
          label="Average per held training"
          value={attendance.average === null ? "—" : attendance.average}
          hint={
            attendance.average === null
              ? "No held record in this period carries a count"
              : `Across ${attendance.heldWithCount.toLocaleString("en-GB")} held records with a count`
          }
          color="var(--chart-2)"
        />
        <KpiCard
          icon={ClipboardCheck}
          label="Named roster entries"
          value={attendance.rosterEntries}
          hint="One row per person per training; a roster is never inferred from a count"
          color="var(--chart-3)"
        />
        <KpiCard
          icon={Users}
          label="Distinct staff on a roster"
          value={attendance.rosterPeople}
          hint={`${attendance.facilities.toLocaleString("en-GB")} facilities hosted a training in the period`}
          color="var(--chart-4)"
        />
      </KpiGrid>

      <section aria-labelledby="coverage-heading" className="rounded-card border border-hairline bg-surface p-5 shadow-panel">
        <h2 id="coverage-heading" className="text-base font-bold text-ink">
          How the three measures relate
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-muted">
          A held training can carry a reported count, a named roster, both, or neither. Nothing is copied from one to
          the other: an entry only becomes a name when somebody records the name.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Count and roster", value: attendance.bothRecorded, hint: "Both recorded" },
            { label: "Count only", value: attendance.countOnly, hint: "No names behind the number" },
            { label: "Roster only", value: attendance.rosterOnly, hint: "Names, no reported total" },
            { label: "Neither", value: attendance.neither, hint: "Held with no attendance record" },
          ].map((card) => (
            <div key={card.label} className="rounded-control border border-hairline bg-surface-2 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.11em] text-ink-muted">{card.label}</p>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink">
                {card.value.toLocaleString("en-GB")}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">{card.hint}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-ink-muted">
          {coverage === null
            ? "No held training in this period, so there is no attendance coverage to report."
            : `${coverage}% of held trainings carry a reported attendee count (${attendance.heldWithCount.toLocaleString("en-GB")} of ${attendance.held.toLocaleString("en-GB")}). ${attendance.heldWithoutCount.toLocaleString("en-GB")} carry none.`}
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard
          title="Reported attendees by Programme Field"
          description="Sum of attendee counts on held records, under each Programme Field and its Programme Area."
          table={{
            head: ["Programme Area", "Programme Field", "Reported attendees"],
            rows: attendance.byField.map((row) => [row.parent, row.label, row.value]),
          }}
        >
          {attendance.byField.length > 0 ? (
            <RankBars
              unit="attendees"
              items={attendance.byField.map((row, index) => ({
                label: row.label,
                hint: `Programme Area: ${row.parent}`,
                value: row.value,
                color: chartColor(index),
              }))}
            />
          ) : (
            <EmptyChart message="No held training in this period carries a reported attendee count." />
          )}
        </ChartCard>

        <ChartCard
          title="Reported attendees by district"
          description="The same measure, grouped by the district recorded on the training. Not a count of residents."
          table={{
            head: ["District", "Reported attendees"],
            rows: attendance.byDistrict.map((row) => [row.label, row.value]),
          }}
        >
          {attendance.byDistrict.length > 0 ? (
            <RankBars
              unit="attendees"
              items={attendance.byDistrict.map((row, index) => ({
                label: row.label,
                value: row.value,
                color: chartColor(index + 1),
              }))}
            />
          ) : (
            <EmptyChart message="No district has a held training with a reported count in this period." />
          )}
        </ChartCard>
      </div>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Library                                                                     */
/* -------------------------------------------------------------------------- */

function LibrarySection({
  data,
  range,
  section,
  filters,
}: {
  data: {
    overview: Awaited<ReturnType<typeof getOverviewAnalytics>>;
    insights: Awaited<ReturnType<typeof getInsights>>;
    typeMix: Awaited<ReturnType<typeof getTypeMix>>;
    fieldReads: Awaited<ReturnType<typeof getFieldReads>>;
  };
  range: AnalyticsRange;
  section: string;
  filters: FilterState;
}) {
  const { overview, insights, typeMix, fieldReads } = data;
  const typeTotal = typeMix.reduce((sum, entry) => sum + entry.count, 0);
  const reconciles = typeTotal === insights.library.published;

  return (
    <>
      <SectionHeading
        title="Library engagement"
        description={`Opens and downloads inside the period, alongside what is published today. An open is a material being looked at; a download is a file leaving the library. Neither is reading, completion or learning.`}
        actions={<ExportLink section={section} range={range} filters={filters} />}
      />

      <KpiGrid>
        <KpiCard
          icon={Eye}
          label="Material opens"
          value={overview.current.opens}
          hint="Once per person per day, from the reading ledger"
          {...change(overview.current.opens, overview.previous?.opens)}
          color="var(--chart-1)"
        />
        <KpiCard
          icon={Download}
          label="Downloads"
          value={overview.current.downloads}
          hint="Files issued, from the audit trail"
          {...change(overview.current.downloads, overview.previous?.downloads)}
          color="var(--chart-2)"
        />
        <KpiCard
          icon={Users}
          label="Staff who opened something"
          value={overview.current.uniqueReaders}
          hint="Distinct identified staff; anonymous visits are not counted here"
          color="var(--chart-3)"
        />
        <KpiCard
          icon={TrendingUp}
          label="Published materials"
          value={overview.published}
          hint={`${overview.publishedWithoutOpens.toLocaleString("en-GB")} were not opened in this period · ${insights.library.inReview.toLocaleString("en-GB")} in review`}
          color="var(--chart-4)"
        />
      </KpiGrid>

      <ChartCard
        title="Opens and downloads over time"
        description="The shape of engagement in the period, not its meaning: an open is recorded when a material is displayed."
        series={[
          { label: "Opens", color: "var(--chart-1)" },
          { label: "Downloads", color: "var(--chart-2)" },
        ]}
        table={{
          head: ["Period", "Opens", "Downloads"],
          rows: overview.traffic.points.map((point, index) => [
            point.label,
            overview.traffic.opens[index] ?? 0,
            overview.traffic.downloads[index] ?? 0,
          ]),
        }}
      >
        {overview.current.opens + overview.current.downloads > 0 ? (
          <AreaChart
            labels={overview.traffic.points.map((point) => point.label)}
            series={[
              { label: "Opens", color: "var(--chart-1)", values: overview.traffic.opens },
              { label: "Downloads", color: "var(--chart-2)", values: overview.traffic.downloads },
            ]}
            height={260}
          />
        ) : (
          <EmptyChart message="No Training Material was opened or downloaded in this period." />
        )}
      </ChartCard>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard
          title="Opens by Programme Field"
          description="Which Programme Fields staff reached for in the period, under their parent Programme Area."
          table={{
            head: ["Programme Area", "Programme Field", "Opens"],
            rows: fieldReads.map((row) => [row.parent, row.label, row.value]),
          }}
        >
          {fieldReads.length > 0 ? (
            <RankBars
              unit="opens"
              items={fieldReads.map((row, index) => ({
                label: row.label,
                hint: `Programme Area: ${row.parent}`,
                value: row.value,
                color: chartColor(index),
              }))}
            />
          ) : (
            <EmptyChart message="Nothing was opened in this period within your scope." />
          )}
        </ChartCard>

        <ChartCard
          title="Resource composition"
          description="What is published today, by recorded resource type. A composition of the library, not of the period."
          table={{
            head: ["Resource type", "Published materials"],
            rows: typeMix.map((entry) => [MATERIAL_TYPE_LABELS[entry.type], entry.count]),
          }}
        >
          {insights.library.published === 0 ? (
            <EmptyChart message="No Training Material is published in your scope yet." />
          ) : !reconciles ? (
            <EmptyChart
              message={`Classification is incomplete: ${insights.library.published.toLocaleString("en-GB")} materials are published, but the type categories total ${typeTotal.toLocaleString("en-GB")}. No misleading donut is shown.`}
            />
          ) : (
            <DonutChart
              centreLabel="published"
              slices={typeMix
                .filter((entry) => entry.count > 0)
                .map((entry) => ({
                  label: MATERIAL_TYPE_LABELS[entry.type],
                  value: entry.count,
                  color: MATERIAL_TYPE_COLORS[entry.type],
                }))}
            />
          )}
        </ChartCard>
      </div>

      <section aria-labelledby="library-gaps" className="rounded-card border border-hairline bg-surface p-5 shadow-panel">
        <h2 id="library-gaps" className="flex items-center gap-2 text-base font-bold text-ink">
          <MapPin className="h-4 w-4 text-primary" aria-hidden />
          Programme Areas with nothing published
        </h2>
        {insights.gaps.length === 0 ? (
          <p className="mt-1 text-sm leading-relaxed text-ink-muted">
            Every Programme Area in your scope has at least one published Training Material.
          </p>
        ) : (
          <>
            <p className="mt-1 text-sm leading-relaxed text-ink-muted">
              Published material is missing under {insights.gaps.length.toLocaleString("en-GB")} Programme Area
              {insights.gaps.length === 1 ? "" : "s"} in your scope.
            </p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {insights.gaps.map((gap) => (
                <li
                  key={gap.id}
                  className="rounded-control border border-hairline bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink-muted"
                >
                  {gap.name}
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-4 border-t border-hairline/60 pt-3 text-xs leading-relaxed text-ink-muted">
          Coverage is measured over the whole library, not the chosen period: a Programme Area without a published
          material has no material to open in any period.
        </p>
      </section>
    </>
  );
}

const DEFINITIONS = [
  {
    term: "Training record",
    definition:
      "One entry in the Training register, counted in the period of the date it was organised — when the training took place, not when it was filed.",
  },
  {
    term: "Held",
    definition: "A record whose status is Held. Planned and cancelled records are counted separately and never as held.",
  },
  {
    term: "Reported attendees",
    definition:
      "The sum of the optional attendee counts entered on held records. It is a total of reports: the same person attending twice is counted twice, and a record with no count contributes nothing.",
  },
  {
    term: "Named roster entries",
    definition:
      "Rows in the attendance roster, one per person per training. A roster is recorded by a person; it is never generated from an attendee count, and a count is never expanded into names.",
  },
  {
    term: "Distinct staff on a roster",
    definition:
      "How many different people appear across rosters in the period. This is the only attendance measure that identifies individuals, and only for staff with an account.",
  },
  {
    term: "Material open",
    definition:
      "A material being displayed to a signed-in person, recorded once per person per day, subject to Do Not Track. An open is not reading, completion or learning, and no such claim is made from it.",
  },
  {
    term: "Download",
    definition: "A file issued from the library, from the audit trail. It says a file left, not that anybody studied it.",
  },
  {
    term: "Comparison",
    definition:
      "The previous period of the same length, or the same calendar dates a year earlier, whichever is selected. When the earlier window recorded nothing, a change is reported as new activity rather than as an infinite percentage.",
  },
];

const DEFINITION_NOTE =
  "Every figure above is counted server-side within your permissions and the selected period. Opens, downloads and rosters are never combined into a single engagement or completion figure, and no CPD, assessment or certificate claim is made anywhere in Insights.";
