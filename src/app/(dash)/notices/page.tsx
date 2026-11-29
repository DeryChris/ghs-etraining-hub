import { DataUnavailable } from "@/components/ui/data-unavailable";
import { PageHeader } from "@/components/ui/page-header";
import { NoticeManagementCentre } from "@/components/notices/notice-management-centre";
import type { NoticeHistoryFilters, NoticeHistoryStatus } from "@/lib/server/notice-queries";
import {
  getNoticeOverviewStats,
  listManagedNoticeHistory,
  listNoticeDrafts,
} from "@/lib/server/notice-queries";
import { getNoticeComposerOptions as loadAudienceOptions } from "@/lib/server/notice-audience";
import { requireRole } from "@/lib/server/rbac";
import { mapLimit, withDeadline } from "@/lib/server/page-data";

export const dynamic = "force-dynamic";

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

  const loaded = await withDeadline(
    "notices",
    () => mapLimit([
      () => loadAudienceOptions(session),
      () => getNoticeOverviewStats(session),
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
            ? "Audience options, notice history and drafts exceeded the 8-second response deadline. Nothing was changed."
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
  const [options, stats, sent, drafts] = loaded.data;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Notice Management Centre"
        title="Notices & Announcements"
        description="Create official announcements, reach the right GHS personnel and manage the notices you have sent."
      />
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
