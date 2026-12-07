import { resolveAnalyticsRange } from "@/lib/analytics-range";
import { dateKeyInTimeZone } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import {
  getAttendanceAnalytics,
  getOverviewAnalytics,
  getTrainingPerformance,
  type AnalyticsFilters,
  type AnalyticsViewer,
} from "@/lib/server/analytics-queries";
import { programmeGrantsFor } from "@/lib/server/programme-scope";
import { requireSession } from "@/lib/server/rbac";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuidOrNull(value: string | null): string | null {
  return value && UUID.test(value) ? value : null;
}

/**
 * The same figures the page showed, as a CSV the reader can check in a spreadsheet.
 *
 * Two rules make the file trustworthy: it runs the same queries with the same
 * server-side scope as the page (an export must never contain a row the person
 * could not see on screen), and it carries its own period in the header, so a
 * file found on a shared drive in six months still says which window it described.
 *
 * Opens and downloads are written as two separate columns and never summed.
 */
function cell(value: string | number | null): string {
  if (value === null) return "";
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function rowsToCsv(rows: (string | number | null)[][]): string {
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}

export async function GET(request: Request) {
  const session = await requireSession();
  // A download link is not a place to bounce somebody to an HTML login page: an
  // unauthorised request gets a plain refusal, and nothing else.
  if (session.role !== "SYSTEM_ADMIN" && session.role !== "FACILITATOR") {
    return new Response("Forbidden", { status: 403, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  const url = new URL(request.url);
  const section = url.searchParams.get("section") ?? "overview";

  const range = resolveAnalyticsRange({
    preset: url.searchParams.get("range"),
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
    compare: url.searchParams.get("compare"),
    today: dateKeyInTimeZone(),
  });

  const filters: AnalyticsFilters = {
    areaId: uuidOrNull(url.searchParams.get("area")),
    fieldId: uuidOrNull(url.searchParams.get("field")),
    districtId: uuidOrNull(url.searchParams.get("district")),
  };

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

  const overview = await getOverviewAnalytics(viewer, range, filters);
  const rows: (string | number | null)[][] = [
    ["Insights export"],
    ["Section", section],
    ["Period from", range.from],
    ["Period to", range.to],
    ["Period label", `${formatDate(range.from)} – ${formatDate(range.to)}`],
    ["Compared with from", range.comparison?.from ?? ""],
    ["Compared with to", range.comparison?.to ?? ""],
    ["Scope", session.role === "SYSTEM_ADMIN" ? "Whole service" : "Your Programme Areas and Fields"],
    ["Generated", new Date().toISOString()],
    [],
    ["Measure", "This period", "Comparison period / denominator"],
    ["Training records", overview.current.records, overview.previous?.records ?? ""],
    ["Trainings held", overview.current.held, overview.previous?.held ?? ""],
    ["Trainings planned", overview.current.planned, overview.previous?.planned ?? ""],
    ["Trainings cancelled", overview.current.cancelled, overview.previous?.cancelled ?? ""],
    ["Reported attendees (sum of counts)", overview.current.attendees, overview.previous?.attendees ?? ""],
    ["Material opens", overview.current.opens, overview.previous?.opens ?? ""],
    ["Downloads (files issued)", overview.current.downloads, overview.previous?.downloads ?? ""],
    ["Distinct staff who opened something", overview.current.uniqueReaders, overview.previous?.uniqueReaders ?? ""],
    ["Published materials (as at export)", overview.published, ""],
    ["Published materials not opened in period", overview.publishedWithoutOpens, ""],
    ["Material versions published in period", overview.publishedThisPeriod, ""],
    ["Materials in review (as at export)", overview.inReview, ""],
    ["Programme Fields with training activity", overview.fieldsWithActivity, overview.totalFields],
    ["Held trainings with a named roster", overview.heldWithRoster, overview.current.held],
  ];

  /*
   * Workforce figures only for somebody who can see the whole service; the same
   * rule the page uses, applied to the file so an export cannot leak a count the
   * screen withheld.
   */
  if (session.role === "SYSTEM_ADMIN") {
    rows.push([
      "Active staff accounts",
      overview.activeStaff ?? "",
      overview.staffSignedIn ?? "",
    ]);
  }

  if (section === "attendance") {
    const attendance = await getAttendanceAnalytics(viewer, range, filters);
    rows.push(
      [],
      ["Attendance — three separate measures", "Value", "Never summed with the others"],
      ["Named roster entries", attendance.rosterEntries, ""],
      ["Distinct staff on a roster", attendance.rosterPeople, ""],
      ["Held trainings with a reported count", attendance.heldWithCount, ""],
      ["Held trainings with no reported count", attendance.heldWithoutCount, ""],
      ["Held trainings with count and roster", attendance.bothRecorded, ""],
      ["Held trainings with count only", attendance.countOnly, ""],
      ["Held trainings with roster only", attendance.rosterOnly, ""],
      ["Held trainings with neither", attendance.neither, ""],
      [],
      ["Programme Area", "Programme Field", "Reported attendees"],
      ...attendance.byField.map((row) => [row.parent, row.label, row.value] as (string | number)[]),
      [],
      ["District", "Reported attendees"],
      ...attendance.byDistrict.map((row) => [row.label, row.value] as (string | number)[]),
    );
  }

  if (section === "training") {
    const performance = await getTrainingPerformance(viewer, range, filters);
    rows.push(
      [],
      ["Training completeness", "Records", ""],
      ["Held without an attendee count", performance.quality.missingAttendees, ""],
      ["No facility or venue", performance.quality.missingFacility, ""],
      ["No Programme Area or Field", performance.quality.missingClassification, ""],
      ["No summary or notes", performance.quality.missingDescription, ""],
      ["End date before start date", performance.quality.reversedDates, ""],
      ["Records filed during the period", performance.newlyFiled, ""],
      ["Awaiting review", performance.awaitingReview, ""],
      ["Average recorded length (calendar days)", performance.averageDays ?? "", ""],
    );
  }

  rows.push(
    [],
    ["District", "Training records"],
    ...overview.districts.map((row) => [row.label, row.value] as (string | number)[]),
    [],
    ["Programme Area", "Programme Field", "Training records"],
    ...overview.fields.map((row) => [row.parent, row.label, row.value] as (string | number)[]),
  );

  const filename = `ghs-insights-${section}-${range.from}-to-${range.to}.csv`;

  return new Response(rowsToCsv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
}
