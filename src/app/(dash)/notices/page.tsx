import { DataUnavailable } from "@/components/ui/data-unavailable";
import { PageHeader } from "@/components/ui/page-header";
import { NoticeManagementCentre } from "@/components/notices/notice-management-centre";
import type { NoticeHistoryFilters, NoticeHistoryStatus } from "@/lib/server/notice-queries";
import {
  getNoticeOverviewStats,
  listManagedNoticeHistory,
  listNoticeDrafts,
} from "@/lib/server/notice-queries";
import {
  getNoticeComposerOptions as loadAudienceOptions,
  type NoticeComposerOptions,
} from "@/lib/server/notice-audience";
import type { NoticeOverviewStats } from "@/lib/server/notice-queries";
import { requireRole } from "@/lib/server/rbac";
import { LIVE_REGION } from "@/lib/ghs-constants";
import { mapLimit, withDeadline } from "@/lib/server/page-data";
import { withinOr } from "@/lib/server/deadline";

export const metadata = { title: "Notices" };

export const dynamic = "force-dynamic";

/**
 * What the composer shows when its reference data could not be read in time.
 *
 * Deliberately empty rather than guessed: an audience list that failed to load
 * must not become an audience list that silently reaches the wrong staff. The
 * page says so and the reader can reload.
 */
const EMPTY_OPTIONS: NoticeComposerOptions = {
  regionName: LIVE_REGION.name,
  districts: [],
  grades: [],
  directorates: [],
  programmeFields: [],
  facilities: [],
  subDistricts: [],
  units: [],
  trainings: [],
  canPickIndividuals: false,
  limitations: [],
};

const EMPTY_STATS: NoticeOverviewStats = { total: 0, published: 0, drafts: 0, expiringSoon: 0 };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseHistoryFilters(params: Record<string, string | string[] | undefined>): NoticeHistoryFilters {
  const status = first(params.status);
  const page = Number.parseInt(first(params.page) ?? "1", 10);
  const allowedStatuses: readonly NoticeHistoryStatus[] = ["all", "published", "expired", "withdrawn"];
  const type = first(params.type);
  const allowedTypes = ["MATERIAL_UPDATE", "SYSTEM_MAINTENANCE", "TRAINING_PUBLISHED"];
  const priority = first(params.priority);
  const allowedPriorities = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
  const date = (value: string | undefined) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
  return {
    q: (first(params.q) ?? "").trim().slice(0, 120) || undefined,
    type: type && allowedTypes.includes(type) ? type : undefined,
    priority: priority && allowedPriorities.includes(priority) ? priority : undefined,
    status: status && allowedStatuses.includes(status as NoticeHistoryStatus) ? status as NoticeHistoryStatus : "all",
    from: date(first(params.from)),
    to: date(first(params.to)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 10_000) : 1,
  };
}

function selectedTab(value: string | undefined): "overview" | "create" | "sent" | "drafts" {
  return value === "create" || value === "sent" || value === "drafts" ? value : "overview";
}

export default async function NoticesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireRole(["SYSTEM_ADMIN", "FACILITATOR", "DISTRICT_HR"]);
  const params = await searchParams;
  const filters = parseHistoryFilters(params);

  /*
   * Two tiers of work.
   *
   * History and drafts are the screen: if they cannot be read, there is nothing
   * honest to show and the page fails with a retry card. Audience options and
   * the summary strip are supporting cast — they get their own deadline and a
   * fallback, so a slow reference scan costs a banner, not the whole page.
   *
   * They are started first so they overlap the history instead of queueing
   * behind it; both run with a shorter deadline than the page's own.
   */
  const optionsWork = withinOr("notices.options", loadAudienceOptions(session), EMPTY_OPTIONS);
  const statsWork = withinOr("notices.stats", getNoticeOverviewStats(session), EMPTY_STATS);

  const loaded = await withDeadline(
    "notices",
    () => mapLimit([
      () => listManagedNoticeHistory(session, filters),
      () => listNoticeDrafts(session),
    ]),
    8_000,
  );
  if (!loaded.ok) {
    return (
      <DataUnavailable
        title="Notice Management Centre did not load"
        description={
          loaded.reason === "timeout"
            ? "Notice history and drafts exceeded the 8-second response deadline. Nothing was changed."
            : loaded.hint === "drift"
              ? "This deployment and the database schema do not agree. Nothing was changed."
              : loaded.hint === "database"
                ? "The database connection failed while loading notice data. Nothing was changed."
                : "The server could not read the notice data. Nothing was changed; share the request reference below with support."
        }
        requestId={loaded.requestId}
        hint={loaded.hint ?? "unknown"}
      />
    );
  }
  const [sent, drafts] = loaded.data;
  const [options, stats] = await Promise.all([optionsWork, statsWork]);
  const degraded = options === EMPTY_OPTIONS || stats === EMPTY_STATS;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Notice Management Centre"
        title="Notices & Announcements"
        description="Create official announcements, reach the right GHS personnel and manage the notices you have sent."
      />
      {degraded && (
        <p className="rounded-control border border-hairline bg-surface-2 px-4 py-3 text-sm leading-relaxed text-ink-muted">
          Part of this page took too long to read, so the audience picker or the summary
          figures may be incomplete. The notice history below is current and nothing was
          changed — reload to try the rest again.
        </p>
      )}
      <NoticeManagementCentre
        role={session.role}
        senderName={session.name}
        options={options}
        stats={stats}
        sent={sent}
        drafts={drafts}
        historyFilters={filters}
        initialTab={selectedTab(first(params.tab))}
      />
    </div>
  );
}
