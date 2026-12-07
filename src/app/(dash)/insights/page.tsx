import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileSpreadsheet,
  Gauge,
  Info,
  Layers,
  Library,
  MapPin,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { ActivityHeatmap } from "@/components/charts/activity-heatmap";
import { StatTile, StatTileGrid } from "@/components/charts/stat-tile";
import { ChartFrame } from "@/components/charts/chart-frame";
import { ActivityChart } from "@/components/charts/recharts/activity-chart";
import { EngagementDonut } from "@/components/charts/recharts/engagement-donut";
import { KpiTrendCard } from "@/components/charts/recharts/kpi-trend-card";
import { RankBarChart } from "@/components/charts/recharts/rank-bar-chart";
import { AnalyticsToolbar, analyticsHref, type FilterState } from "@/components/insights/analytics-filter-bar";
import { MetricDefinitions } from "@/components/insights/metric-definitions";
import { SectionNav, isInsightsSection, type InsightsSection } from "@/components/insights/section-nav";
import { LiveRefresh } from "@/components/layout/live-refresh";
import { buttonClass } from "@/components/ui/button";
import { DataUnavailable } from "@/components/ui/data-unavailable";
import { PageHeader } from "@/components/ui/page-header";
import { deriveFindings, type Finding } from "@/lib/analytics-findings";
import { resolveAnalyticsRange, type AnalyticsRange } from "@/lib/analytics-range";
import { categoryColor, SERIES } from "@/lib/analytics-palette";
import { dateKeyInTimeZone } from "@/lib/dates";
import { withOtherSlices } from "@/lib/donut";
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
import { cn } from "@/lib/utils";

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

/**
 * A ratio, only when it is really a subset.
 *
 * Two of these figures can exceed their denominator in edge cases (a deactivated
 * account that read something, a grant that lets a training be visible while its
 * Field is not countable). "14 of 12" is not a rounding problem, it is a wrong
 * statement — so in that case no bar is drawn and the context line stands on its
 * own.
 */
function shareOf(value: number, total: number | null | undefined): { value: number; total: number } | undefined {
  return typeof total === "number" && total > 0 && value <= total ? { value, total } : undefined;
}

function rangeChip(range: { from: string; to: string }): string {
  return `${formatDate(range.from)} – ${formatDate(range.to)}`;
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
  const options = optionsResult.ok ? optionsResult.data : { areas: [], fields: [], districts: [] };

  /*
   * The section's figures get the deadline and the honest failure card: a page of
   * charts without its numbers is wallpaper. The filter options above are
   * decoration — if they fail, the figures still cover the whole scope and the
   * page says the filter lists are missing.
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
  const exportHref = `/insights/export${analyticsHref(section, range, filters).slice("/insights".length)}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title={admin ? "Insights & analytics" : "Programme insights"}
        description={
          admin
            ? "A live picture of training delivery, staff reach and library engagement across Upper West — in the period you choose, and within your permissions."
            : "A live picture of training delivery, staff reach and library engagement within the Programme Areas and Programme Fields you hold."
        }
        actions={
          <>
            <a href={exportHref} download className={buttonClass({ variant: "secondary" })}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden />
              Export CSV
            </a>
            {reviewer && (
              <Link href="/review" className={buttonClass({ variant: "ghost" })}>
                Review queue
              </Link>
            )}
          </>
        }
      />

      <LiveRefresh label="service insights" seconds={30} status />

      <AnalyticsToolbar section={section} range={range} filters={filters} options={options} />

      <SectionNav section={section} hrefFor={hrefFor} />

      {!optionsResult.ok && (
        <p className="rounded-control border border-warn/40 bg-warn/10 px-4 py-3 text-sm leading-relaxed text-ink">
          The filter lists did not load, so the figures below cover everything in your scope. Reload to choose a
          Programme Area, Programme Field or district.
        </p>
      )}

      {data.data.kind === "overview" && (
        <OverviewSection data={data.data.overview} range={range} admin={admin} />
      )}
      {data.data.kind === "training" && (
        <TrainingSection data={data.data} range={range} section={section} filters={filters} />
      )}
      {data.data.kind === "attendance" && (
        <AttendanceSection data={data.data} range={range} section={section} filters={filters} />
      )}
      {data.data.kind === "library" && (
        <LibrarySection data={data.data} range={range} section={section} filters={filters} />
      )}

      <MetricDefinitions items={DEFINITIONS} note={DEFINITION_NOTE} />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Shared pieces                                                               */
/* -------------------------------------------------------------------------- */

function ExportLink({ section, range, filters }: { section: string; range: AnalyticsRange; filters: FilterState }) {
  const href = analyticsHref(section, range, filters).replace("/insights", "/insights/export");
  return (
    <a href={href} download className={buttonClass({ variant: "ghost", size: "sm" })}>
      <FileSpreadsheet className="h-4 w-4" aria-hidden />
      CSV
    </a>
  );
}

const TONE = {
  good: { icon: CheckCircle2, ring: "border-primary/25", wash: "bg-primary/[0.06]", ink: "text-primary" },
  watch: { icon: AlertTriangle, ring: "border-warn/30", wash: "bg-warn/10", ink: "text-warn" },
  neutral: { icon: Info, ring: "border-hairline", wash: "bg-surface-2", ink: "text-ink-muted" },
} as const;

/**
 * The short, data-derived observations.
 *
 * Every line is a restatement of a figure on the page — never an interpretation
 * of one. "3 published materials were not opened" is a fact; "staff are not
 * engaging with clinical care" would be a story. The panel exists so an
 * administrator knows where to look first, not so the page has a conclusion.
 */
function InsightPanel({ findings, nextHref }: { findings: Finding[]; nextHref: string }) {
  return (
    <section
      aria-labelledby="findings-heading"
      className="rounded-card border border-hairline bg-surface p-5 shadow-panel"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="findings-heading" className="flex items-center gap-2 text-base font-bold tracking-tight text-ink">
            <Gauge className="h-4 w-4 text-primary" aria-hidden />
            Insights worth attention
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Each line restates a number on this page. Nothing here is inferred from it.
          </p>
        </div>
        <Link href={nextHref} className={buttonClass({ variant: "secondary", size: "sm" })}>
          View detailed analysis
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>

      <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {findings.map((finding) => {
          const tone = TONE[finding.tone];
          const Icon = tone.icon;
          return (
            <li
              key={finding.text}
              className={cn("flex items-start gap-3 rounded-control border p-3.5", tone.ring, tone.wash)}
            >
              <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", tone.ink)} aria-hidden />
              <p className="text-sm leading-relaxed text-ink">{finding.text}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Overview                                                                    */
/* -------------------------------------------------------------------------- */

function OverviewSection({
  data,
  range,
  admin,
}: {
  data: Awaited<ReturnType<typeof getOverviewAnalytics>>;
  range: AnalyticsRange;
  admin: boolean;
}) {
  const { current, previous } = data;
  const comparedWith = range.compare === "previous-year" ? "the same period last year" : "the previous period";
  const chip = rangeChip(range);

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

  const areaSlices = withOtherSlices(
    data.areaOpens.map((row) => ({ label: row.label, value: row.value })),
    5,
    "Other Programme Areas",
  ).map((slice, index) => ({ ...slice, color: categoryColor(index) }));

  return (
    <>
      <KpiRow>
        <KpiTrendCard
          icon="records"
          label="Training records"
          definition="Training records organised in the period, whatever their status. Counted by the date the training happened, not the date it was filed."
          value={current.records}
          hint={`${number(current.held)} held · ${number(current.planned)} planned · ${number(current.cancelled)} cancelled`}
          {...change(current.records, previous?.records)}
          comparedWith={comparedWith}
          spark={data.series.records}
          color={SERIES.records}
        />
        <KpiTrendCard
          icon="held"
          label="Trainings held"
          definition="Records marked Held whose organised date falls in the period. Planned and cancelled records are counted separately."
          value={current.held}
          hint="Dated inside the period, marked held"
          {...change(current.held, previous?.held)}
          comparedWith={comparedWith}
          spark={data.series.held}
          color={SERIES.held}
        />
        <KpiTrendCard
          icon="attendees"
          label="Reported attendees"
          definition="The sum of the optional attendee counts entered on held records. A total of reports, not of people: the same person attending twice counts twice."
          value={current.attendees}
          hint="Sum of counts — not unique people"
          {...change(current.attendees, previous?.attendees)}
          comparedWith={comparedWith}
          spark={data.series.attendees}
          color={SERIES.attendees}
        />
        <KpiTrendCard
          icon="opens"
          label="Material opens"
          definition="A Training Material being displayed to a signed-in person, recorded once per person per day. An open is not reading, completion or learning."
          value={current.opens}
          hint={`${number(current.uniqueReaders)} staff opened something`}
          {...change(current.opens, previous?.opens)}
          comparedWith={comparedWith}
          spark={data.traffic.opens}
          color={SERIES.opens}
        />
        <KpiTrendCard
          icon="downloads"
          label="Downloads"
          definition="Files issued from the library, counted from the audit trail. It says a file left, not that anybody studied it."
          value={current.downloads}
          hint="Files issued, from the audit trail"
          {...change(current.downloads, previous?.downloads)}
          comparedWith={comparedWith}
          spark={data.traffic.downloads}
          color={SERIES.downloads}
        />
      </KpiRow>

      {/*
        * The second rank of figures: each one a ratio with its denominator, not a
        * bare count that invites a wrong conclusion. Workforce tiles appear only
        * for an administrator — a facilitator cannot count the service's staff,
        * and showing them a partial number would be worse than showing none.
        */}
      <StatTileGrid>
        <StatTile
          icon={Library}
          label="Published materials"
          value={data.published}
          context={`${number(data.publishedThisPeriod)} published this period · ${number(data.inReview)} in review`}
          color={SERIES.library}
          definition="Training Materials marked published and visible to you right now — stock, not period flow. The period figure beside it counts versions published inside the window."
        />
        <StatTile
          icon={Eye}
          label="Staff who opened something"
          value={current.uniqueReaders}
          context={
            admin && data.activeStaff
              ? `of ${data.activeStaff.toLocaleString("en-GB")} active accounts`
              : "identified staff in your scope"
          }
          color={SERIES.opens}
          ratio={admin ? shareOf(current.uniqueReaders, data.activeStaff) : undefined}
          definition="Distinct signed-in people with at least one recorded open in the period. Anonymous visits are not counted, and an open is not a completion."
        />
        {admin && data.activeStaff !== null && (
          <StatTile
            icon={UserCheck}
            label="Active staff accounts"
            value={data.activeStaff}
            context={`${number(data.staffSignedIn)} last signed in during this period`}
            color={SERIES.planned}
            ratio={shareOf(data.staffSignedIn ?? 0, data.activeStaff)}
            definition="Accounts not deactivated. A sign-in is the most recent one recorded for that account, so it undercounts people who have also signed in since the period ended."
          />
        )}
        <StatTile
          icon={Layers}
          label="Programme Fields with activity"
          value={data.fieldsWithActivity}
          context={`of ${data.totalFields.toLocaleString("en-GB")} active Fields in scope`}
          color={SERIES.held}
          ratio={shareOf(data.fieldsWithActivity, data.totalFields)}
          definition="Programme Fields with at least one training record in the period, against every active Field in your scope."
        />
        <StatTile
          icon={ClipboardCheck}
          label="Attendance captured"
          value={current.heldWithCount}
          context={
            current.held > 0
              ? `${Math.round((current.heldWithCount / current.held) * 100)}% of ${number(current.held)} held records carry a count`
              : "No held records in this period"
          }
          color={SERIES.attendees}
          ratio={shareOf(current.heldWithCount, current.held)}
          definition="Held records with an attendee count entered. Counts are optional, so this says how complete the register is, not how many people attended."
        />
        <StatTile
          icon={Users}
          label="Named rosters"
          value={data.heldWithRoster}
          context={
            current.held > 0
              ? `${Math.round((data.heldWithRoster / current.held) * 100)}% of held records carry names`
              : "No held records in this period"
          }
          color={SERIES.records}
          ratio={shareOf(data.heldWithRoster, current.held)}
          definition="Held trainings with at least one named person on the roster. Rosters are recorded by a person and never generated from an attendee count."
        />
      </StatTileGrid>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <ChartFrame
          title="Training activity over time"
          description="Records organised each period, by status. Held, planned and cancelled are drawn as three lines because they are three different outcomes."
          rangeLabel={chip}
          accent={SERIES.records}
          legend={[
            { label: "Held", color: SERIES.held },
            { label: "Planned", color: SERIES.planned },
            { label: "Cancelled", color: SERIES.cancelled },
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
          {current.records > 0 ? (
            <ActivityChart
              points={data.series.points}
              series={[
                { key: "held", label: "Held", color: SERIES.held, values: data.series.held },
                { key: "planned", label: "Planned", color: SERIES.planned, values: data.series.planned },
                { key: "cancelled", label: "Cancelled", color: SERIES.cancelled, values: data.series.cancelled },
              ]}
              height={312}
            />
          ) : (
            <EmptyChart message="No training records were organised in this period. Widen the period or clear the filters." />
          )}
        </ChartFrame>

        <ChartFrame
          title="Where the opens came from"
          description="Material opens by Programme Area. One measure, one unit — a share of opens, not a mix of reads and downloads."
          rangeLabel={chip}
          accent={SERIES.opens}
          table={{
            head: ["Programme Area", "Opens"],
            rows: data.areaOpens.map((row) => [row.label, row.value]),
          }}
          footnote="An open is a material being displayed to a signed-in person, once per person per day. It is not reading, completion or learning."
        >
          {current.opens > 0 && areaSlices.length > 0 ? (
            <EngagementDonut slices={areaSlices} centreLabel="opens" unit="opens" height={220} />
          ) : (
            <EmptyChart message="Nobody opened a Training Material in this period." />
          )}
        </ChartFrame>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <ChartFrame
          title="Programme activity"
          description="Training records by Programme Area — the parent in the hierarchy, so a busy Field is not lost among its siblings."
          rangeLabel={chip}
          accent={SERIES.records}
          table={{
            head: ["Programme Area", "Records"],
            rows: data.areas.map((row) => [row.label, row.value]),
          }}
        >
          {data.areas.length > 0 ? (
            <RankBarChart
              unit="records"
              items={data.areas.map((row, index) => ({ ...row, color: categoryColor(index) }))}
            />
          ) : (
            <EmptyChart message="No Programme Area recorded a training in this period." />
          )}
        </ChartFrame>

        <ChartFrame
          title="Staff reach by district"
          description="Reported attendance by district, from the counts entered on held records."
          rangeLabel={chip}
          accent={SERIES.attendees}
          table={{
            head: ["District", "Reported attendees"],
            rows: data.districtAttendance.map((row) => [row.label, row.value]),
          }}
          footnote="Reported attendees are a sum of counts, not a count of distinct people: the same person attending twice appears twice."
        >
          {data.districtAttendance.length > 0 ? (
            <RankBarChart
              unit="attendees"
              items={data.districtAttendance.map((row, index) => ({ ...row, color: categoryColor(index) }))}
            />
          ) : (
            <EmptyChart message="No district has a held training with a reported count in this period." />
          )}
        </ChartFrame>
      </div>

      <ChartFrame
        title="Activity heatmap"
        description="Where the training records are concentrated, district against period. Colour is relative to the busiest cell in this period; every cell carries its own figure."
        rangeLabel={chip}
        accent={SERIES.held}
        table={{
          head: ["District", ...data.heatmap.columns],
          rows: data.heatmap.rows.map((row) => [row.label, ...row.values]),
        }}
        footnote="Districts with no record in this period are absent rather than shown as zero rows."
      >
        {data.heatmap.rows.length > 0 ? (
          <ActivityHeatmap columns={data.heatmap.columns} rows={data.heatmap.rows} />
        ) : (
          <EmptyChart message="No district recorded a training in this period, so there is nothing to shade." />
        )}
      </ChartFrame>

      <InsightPanel
        findings={findings}
        nextHref={analyticsHref("training", range, { areaId: null, fieldId: null, districtId: null })}
      />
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
  const comparedWith = range.compare === "previous-year" ? "the same period last year" : "the previous period";
  const chip = rangeChip(range);
  const incomplete = quality.missingAttendees + quality.missingFacility + quality.missingClassification;

  return (
    <>
      <SectionHeading
        title="Training performance"
        description="Status over time, the filing backlog, and how complete the records are."
        action={<ExportLink section={section} range={range} filters={filters} />}
      />

      <KpiRow>
        <KpiTrendCard
          icon="records"
          label="Records in period"
          value={performance.records}
          hint={`${number(performance.newlyFiled)} filed during the period, whenever held`}
          {...change(performance.records, overview.previous?.records)}
          comparedWith={comparedWith}
          color={SERIES.records}
        />
        <KpiTrendCard
          icon="held"
          label="Held"
          value={performance.held}
          hint={`${number(performance.planned)} still planned · ${number(performance.cancelled)} cancelled`}
          {...change(performance.held, overview.previous?.held)}
          comparedWith={comparedWith}
          color={SERIES.held}
        />
        <KpiTrendCard
          icon="recorded"
          label="Awaiting review"
          value={performance.awaitingReview}
          hint="Facilitator records waiting for a unit head"
          color={SERIES.planned}
        />
        <KpiTrendCard
          icon="attendees"
          label="Average length"
          value={performance.averageDays ?? 0}
          valueText={performance.averageDays === null ? "—" : `${performance.averageDays} d`}
          hint={
            performance.averageDays === null
              ? "No held record carries both dates"
              : `Calendar days end to end; longest ${performance.longestDays.toLocaleString("en-GB")}`
          }
          color={SERIES.downloads}
        />
      </KpiRow>

      <ChartFrame
        title="Records by status over time"
        description="Every record is counted once, in the bucket of the date it was organised."
        rangeLabel={chip}
        accent={SERIES.records}
        legend={[
          { label: "Held", color: SERIES.held },
          { label: "Planned", color: SERIES.planned },
          { label: "Cancelled", color: SERIES.cancelled },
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
          <ActivityChart
            points={overview.series.points}
            series={[
              { key: "held", label: "Held", color: SERIES.held, values: overview.series.held },
              { key: "planned", label: "Planned", color: SERIES.planned, values: overview.series.planned },
              { key: "cancelled", label: "Cancelled", color: SERIES.cancelled, values: overview.series.cancelled },
            ]}
            height={280}
          />
        ) : (
          <EmptyChart message="No records in this period." />
        )}
      </ChartFrame>

      <div className="grid gap-5 xl:grid-cols-2">
        <ChartFrame
          title="Record completeness"
          description="The gaps that make a figure unanswerable, counted rather than hidden."
          rangeLabel={chip}
          accent={SERIES.cancelled}
          table={{
            head: ["Gap", "Records"],
            rows: [
              ["Held without an attendee count", quality.missingAttendees],
              ["No facility or venue", quality.missingFacility],
              ["No Programme Area or Field", quality.missingClassification],
              ["No summary or notes", quality.missingDescription],
              ["End date before start date", quality.reversedDates],
            ],
          }}
        >
          <ul className="space-y-3">
            {[
              { label: "Held without an attendee count", value: quality.missingAttendees },
              { label: "No facility or venue", value: quality.missingFacility },
              { label: "No Programme Area or Field", value: quality.missingClassification },
              { label: "No summary or notes", value: quality.missingDescription },
              { label: "End date before start date", value: quality.reversedDates },
            ].map((row) => {
              const share = performance.records > 0 ? (row.value / performance.records) * 100 : 0;
              return (
                <li key={row.label} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="text-ink">{row.label}</span>
                    <span className="shrink-0 font-semibold tabular-nums text-ink">{number(row.value)}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                    <div
                      className="h-full rounded-full transition-[width] duration-slow ease-out-quint"
                      style={{ width: `${Math.min(100, share)}%`, backgroundColor: SERIES.cancelled, opacity: 0.75 }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 border-t border-hairline/60 pt-3 text-xs leading-relaxed text-ink-muted">
            {incomplete === 0
              ? "Every record in this period carries the details a report would need."
              : `${incomplete.toLocaleString("en-GB")} of ${performance.records.toLocaleString("en-GB")} records are missing a geography or classification detail.`}
          </p>
        </ChartFrame>

        <ChartFrame
          title="Records by Programme Field"
          description="Under the Programme Area that owns them."
          rangeLabel={chip}
          accent={SERIES.records}
          table={{
            head: ["Programme Area", "Programme Field", "Records"],
            rows: overview.fields.map((row) => [row.parent, row.label, row.value]),
          }}
        >
          {overview.fields.length > 0 ? (
            <RankBarChart
              unit="records"
              items={overview.fields.map((row, index) => ({
                label: row.label,
                hint: row.parent,
                value: row.value,
                color: categoryColor(index),
              }))}
            />
          ) : (
            <EmptyChart message="No Programme Field recorded a training in this period." />
          )}
        </ChartFrame>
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
  const comparedWith = range.compare === "previous-year" ? "the same period last year" : "the previous period";
  const chip = rangeChip(range);
  const coverage = attendance.held > 0 ? Math.round((attendance.heldWithCount / attendance.held) * 100) : null;

  return (
    <>
      <SectionHeading
        title="Attendance and reach"
        description="Three measures that are never added together: the count a register reported, the names behind it, and the distinct staff those names identify."
        action={<ExportLink section={section} range={range} filters={filters} />}
      />

      <KpiRow>
        <KpiTrendCard
          icon="attendees"
          label="Reported attendees"
          value={attendance.attendees}
          hint="Sum of counts on held records — a total of reports, not of people"
          {...change(attendance.attendees, data.overview.previous?.attendees)}
          comparedWith={comparedWith}
          spark={data.overview.series.attendees}
          color={SERIES.attendees}
        />
        <KpiTrendCard
          icon="average"
          label="Average per training"
          value={attendance.average ?? 0}
          valueText={attendance.average === null ? "—" : undefined}
          hint={
            attendance.average === null
              ? "No held record carries a count"
              : `Across ${attendance.heldWithCount.toLocaleString("en-GB")} held records with a count`
          }
          color={SERIES.held}
        />
        <KpiTrendCard
          icon="records"
          label="Named roster entries"
          value={attendance.rosterEntries}
          hint="One row per person per training; never inferred from a count"
          color={SERIES.records}
        />
        <KpiTrendCard
          icon="attendees"
          label="Distinct staff on a roster"
          value={attendance.rosterPeople}
          hint={`${attendance.facilities.toLocaleString("en-GB")} facilities hosted a training`}
          color={SERIES.opens}
        />
      </KpiRow>

      <ChartFrame
        title="How the three measures relate"
        description="A held training can carry a reported count, a named roster, both, or neither. Nothing is copied from one to the other."
        rangeLabel={chip}
        accent={SERIES.attendees}
        table={{
          head: ["Recording", "Held trainings"],
          rows: [
            ["Count and roster", attendance.bothRecorded],
            ["Count only", attendance.countOnly],
            ["Roster only", attendance.rosterOnly],
            ["Neither", attendance.neither],
          ],
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Count and roster", value: attendance.bothRecorded, hint: "Both recorded", color: SERIES.held },
            { label: "Count only", value: attendance.countOnly, hint: "No names behind the number", color: SERIES.attendees },
            { label: "Roster only", value: attendance.rosterOnly, hint: "Names, no reported total", color: SERIES.records },
            { label: "Neither", value: attendance.neither, hint: "Held with no attendance record", color: SERIES.cancelled },
          ].map((card) => (
            <div key={card.label} className="rounded-control border border-hairline bg-surface-2 p-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.11em] text-ink-muted">{card.label}</p>
              <p className="mt-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold tabular-nums text-ink">
                  {card.value.toLocaleString("en-GB")}
                </span>
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: card.color }} aria-hidden />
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
      </ChartFrame>

      <div className="grid gap-5 xl:grid-cols-2">
        <ChartFrame
          title="Reported attendees by Programme Field"
          description="Under the Programme Area that owns each Field."
          rangeLabel={chip}
          accent={SERIES.held}
          table={{
            head: ["Programme Area", "Programme Field", "Reported attendees"],
            rows: attendance.byField.map((row) => [row.parent, row.label, row.value]),
          }}
        >
          {attendance.byField.length > 0 ? (
            <RankBarChart
              unit="attendees"
              items={attendance.byField.map((row, index) => ({
                label: row.label,
                hint: row.parent,
                value: row.value,
                color: categoryColor(index),
              }))}
            />
          ) : (
            <EmptyChart message="No held training in this period carries a reported attendee count." />
          )}
        </ChartFrame>

        <ChartFrame
          title="Reported attendees by district"
          description="The same measure, grouped by the district recorded on the training. Not a count of residents."
          rangeLabel={chip}
          accent={SERIES.downloads}
          table={{
            head: ["District", "Reported attendees"],
            rows: attendance.byDistrict.map((row) => [row.label, row.value]),
          }}
        >
          {attendance.byDistrict.length > 0 ? (
            <RankBarChart
              unit="attendees"
              items={attendance.byDistrict.map((row, index) => ({ ...row, color: categoryColor(index) }))}
            />
          ) : (
            <EmptyChart message="No district has a held training with a reported count in this period." />
          )}
        </ChartFrame>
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
  const comparedWith = range.compare === "previous-year" ? "the same period last year" : "the previous period";
  const chip = rangeChip(range);
  const typeTotal = typeMix.reduce((sum, entry) => sum + entry.count, 0);
  const reconciles = typeTotal === insights.library.published;

  return (
    <>
      <SectionHeading
        title="Library engagement"
        description="Opens and downloads in the period, alongside what is published today. An open is a material being displayed; a download is a file leaving. Neither is reading or completion."
        action={<ExportLink section={section} range={range} filters={filters} />}
      />

      <KpiRow>
        <KpiTrendCard
          icon="opens"
          label="Material opens"
          value={overview.current.opens}
          hint="Once per person per day, from the reading ledger"
          {...change(overview.current.opens, overview.previous?.opens)}
          comparedWith={comparedWith}
          spark={overview.traffic.opens}
          color={SERIES.opens}
        />
        <KpiTrendCard
          icon="downloads"
          label="Downloads"
          value={overview.current.downloads}
          hint="Files issued, from the audit trail"
          {...change(overview.current.downloads, overview.previous?.downloads)}
          comparedWith={comparedWith}
          spark={overview.traffic.downloads}
          color={SERIES.downloads}
        />
        <KpiTrendCard
          icon="attendees"
          label="Staff who opened something"
          value={overview.current.uniqueReaders}
          hint="Distinct identified staff; anonymous visits excluded"
          color={SERIES.attendees}
        />
        <KpiTrendCard
          icon="library"
          label="Published materials"
          value={overview.published}
          hint={`${number(overview.publishedWithoutOpens)} not opened this period · ${number(insights.library.inReview)} in review`}
          color={SERIES.library}
        />
      </KpiRow>

      <StatTileGrid>
        <StatTile
          icon={TrendingUp}
          label="Published this period"
          value={overview.publishedThisPeriod}
          context="Material versions published inside the window"
          color={SERIES.library}
          definition="Distinct materials whose current version was published inside the period. Throughput, not stock — the published total beside it is what exists now."
        />
        <StatTile
          icon={Eye}
          label="Published but not opened"
          value={overview.publishedWithoutOpens}
          context={
            overview.published > 0
              ? `of ${overview.published.toLocaleString("en-GB")} published materials`
              : "Nothing is published in your scope"
          }
          color={SERIES.downloads}
          ratio={shareOf(overview.publishedWithoutOpens, overview.published)}
          definition="Published materials with no recorded open inside the period. A material published yesterday has had no chance, so this is a prompt to look, not a verdict."
        />
        <StatTile
          icon={Gauge}
          label="In the review queue"
          value={insights.library.inReview}
          context="Materials waiting for a reviewer, as things stand now"
          color={SERIES.planned}
          definition="Materials in review right now. A stock figure: it does not belong to the chosen period."
        />
      </StatTileGrid>

      <ChartFrame
        title="Opens and downloads over time"
        description="The shape of engagement, not its meaning: an open is recorded when a material is displayed."
        rangeLabel={chip}
        accent={SERIES.opens}
        legend={[
          { label: "Opens", color: SERIES.opens },
          { label: "Downloads", color: SERIES.downloads },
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
          <ActivityChart
            points={overview.traffic.points}
            series={[
              { key: "opens", label: "Opens", color: SERIES.opens, values: overview.traffic.opens },
              { key: "downloads", label: "Downloads", color: SERIES.downloads, values: overview.traffic.downloads },
            ]}
            height={280}
          />
        ) : (
          <EmptyChart message="No Training Material was opened or downloaded in this period." />
        )}
      </ChartFrame>

      <div className="grid gap-5 xl:grid-cols-2">
        <ChartFrame
          title="Opens by Programme Field"
          description="Which Fields staff reached for in the period, under their parent Programme Area."
          rangeLabel={chip}
          accent={SERIES.opens}
          table={{
            head: ["Programme Area", "Programme Field", "Opens"],
            rows: fieldReads.map((row) => [row.parent, row.label, row.value]),
          }}
        >
          {fieldReads.length > 0 ? (
            <RankBarChart
              unit="opens"
              items={fieldReads.map((row, index) => ({
                label: row.label,
                hint: row.parent,
                value: row.value,
                color: categoryColor(index),
              }))}
            />
          ) : (
            <EmptyChart message="Nothing was opened in this period within your scope." />
          )}
        </ChartFrame>

        <ChartFrame
          title="Resource composition"
          description="What is published today, by recorded resource type. A composition of the library, not of the period."
          rangeLabel={chip}
          accent={SERIES.library}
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
            <EngagementDonut
              centreLabel="published"
              slices={typeMix
                .filter((entry) => entry.count > 0)
                .map((entry) => ({
                  label: MATERIAL_TYPE_LABELS[entry.type],
                  value: entry.count,
                  color: MATERIAL_TYPE_COLORS[entry.type],
                }))}
              height={220}
            />
          )}
        </ChartFrame>
      </div>

      <ChartFrame
        title="Programme Areas with nothing published"
        description="Coverage over the whole library, not the chosen period: an Area without a published material has nothing to open in any period."
        accent={SERIES.cancelled}
        table={{
          head: ["Programme Area"],
          rows: insights.gaps.map((gap) => [gap.name]),
        }}
      >
        {insights.gaps.length === 0 ? (
          <p className="flex items-center gap-2 text-sm leading-relaxed text-ink-muted">
            <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden />
            Every Programme Area in your scope has at least one published Training Material.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {insights.gaps.map((gap) => (
              <li
                key={gap.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-warn/30 bg-warn/10 px-3 py-1 text-xs font-semibold text-ink"
              >
                <MapPin className="h-3 w-3 text-warn" aria-hidden />
                {gap.name}
              </li>
            ))}
          </ul>
        )}
      </ChartFrame>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Layout helpers                                                              */
/* -------------------------------------------------------------------------- */

function KpiRow({ children }: { children: React.ReactNode }) {
  return (
    <section aria-label="Headline numbers" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {children}
    </section>
  );
}

function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-lg font-bold tracking-tight text-ink">{title}</h2>
        <p className="mt-1 max-w-[72ch] text-sm leading-relaxed text-ink-muted">{description}</p>
      </div>
      {action}
    </div>
  );
}

/** Nothing to draw: say what is missing and what to do, rather than an empty axis. */
function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-control border border-dashed border-hairline bg-surface-2 px-6 py-10 text-center">
      <TrendingUp className="h-5 w-5 text-ink-muted" aria-hidden />
      <p className="max-w-sm text-sm leading-relaxed text-ink-muted">{message}</p>
    </div>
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
