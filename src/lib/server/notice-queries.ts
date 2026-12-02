import "server-only";
import { and, desc, eq, exists, gt, gte, ilike, isNull, lte, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db/index";
import { auditLogs, districts, noticeDrafts, notifications, users } from "@/db/schema";
import { describeAudience, isAudienceFilter, type AudienceFilter } from "@/lib/notification-audience";
import { can } from "@/lib/rbac/capabilities";
import type { Session } from "@/lib/server/session";
import { noticeAudienceSchema, type NoticeAudience } from "@/lib/notice-audience";
import { countBreakdownForNotice, recipientDetailsForNotice } from "@/lib/server/notice-recipient-queries";
import { sqlTimestamp } from "@/lib/server/sql-time";

export type NoticeHistoryStatus = "all" | "published" | "expired" | "withdrawn";

export interface NoticeHistoryFilters {
  q?: string;
  type?: string;
  priority?: string;
  status?: NoticeHistoryStatus;
  from?: string;
  to?: string;
  page?: number;
}

export interface ManagedNoticeRow {
  id: string;
  title: string;
  body: string;
  type: string;
  priority: string;
  audience: string;
  audienceFilter: unknown;
  audienceSummary: string;
  recipientCount: number | null;
  senderId: string | null;
  senderName: string | null;
  senderRole: string | null;
  publishedAt: Date;
  expiresAt: Date | null;
  withdrawnAt: Date | null;
  withdrawnById: string | null;
  status: "published" | "expired" | "withdrawn";
}

export interface NoticeOverviewStats {
  total: number;
  published: number;
  drafts: number;
  expiringSoon: number;
}

export interface NoticeDraftRow {
  id: string;
  title: string;
  body: string;
  type: string;
  priority: string;
  expiresInDays: number | null;
  audienceRules: NoticeAudience;
  createdById: string;
  createdByName: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const NOTICE_PAGE_SIZE = 25;

function broadcastAuditExists(userId?: string) {
  return db
    .select({ one: sql`1` })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.entity, "notification"),
        eq(auditLogs.action, "NOTIFICATION_BROADCAST"),
        sql`${auditLogs.entityId} = ${notifications.id}::text`,
        userId ? eq(auditLogs.userId, userId) : undefined,
      ),
    );
}

function managedNoticeFilter(session: Session) {
  const official = or(isNotNullSenderId(), exists(broadcastAuditExists()));
  if (session.role === "SYSTEM_ADMIN") return official;
  return and(
    official,
    or(eq(notifications.senderId, session.sub), exists(broadcastAuditExists(session.sub))),
  );
}

function isNotNullSenderId() {
  return sql`${notifications.senderId} is not null`;
}

function draftOwnerFilter(session: Session) {
  return eq(noticeDrafts.createdById, session.sub);
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

function validDate(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

function statusFilter(status: NoticeHistoryStatus | undefined) {
  const now = new Date();
  if (status === "published") return and(isNull(notifications.withdrawnAt), or(isNull(notifications.expiresAt), gt(notifications.expiresAt, now)));
  if (status === "expired") return and(isNull(notifications.withdrawnAt), lte(notifications.expiresAt, now));
  if (status === "withdrawn") return sql`${notifications.withdrawnAt} is not null`;
  return undefined;
}

function whereForHistory(session: Session, filters: NoticeHistoryFilters) {
  const term = filters.q?.trim();
  const pattern = term ? `%${escapeLike(term)}%` : null;
  const from = validDate(filters.from);
  const to = validDate(filters.to);
  const nextDay = to ? new Date(to.getTime() + 24 * 60 * 60 * 1000) : null;

  return and(
    managedNoticeFilter(session),
    statusFilter(filters.status),
    filters.type ? eq(notifications.type, filters.type as typeof notifications.$inferSelect.type) : undefined,
    filters.priority ? eq(notifications.priority, filters.priority as typeof notifications.$inferSelect.priority) : undefined,
    pattern
      ? or(
          ilike(notifications.title, pattern),
          ilike(notifications.body, pattern),
          ilike(notifications.audienceSummary, pattern),
          sql`${notifications.audienceFilter}::text ilike ${pattern}`,
        )
      : undefined,
    from ? gte(notifications.publishedAt, from) : undefined,
    nextDay ? lt(notifications.publishedAt, nextDay) : undefined,
  );
}

function currentStatus(row: { withdrawnAt: Date | null; expiresAt: Date | null }, now = Date.now()): ManagedNoticeRow["status"] {
  if (row.withdrawnAt) return "withdrawn";
  if (row.expiresAt && row.expiresAt.getTime() <= now) return "expired";
  return "published";
}

export async function listManagedNoticeHistory(
  session: Session,
  filters: NoticeHistoryFilters = {},
): Promise<{ items: ManagedNoticeRow[]; total: number; page: number; pageCount: number }> {
  const page = Math.max(1, Math.trunc(filters.page ?? 1));
  const where = whereForHistory(session, filters);
  const sender = alias(users, "notice_sender");
  const auditActor = alias(users, "notice_audit_actor");
  const broadcastAudit = alias(auditLogs, "notice_broadcast_audit");

  const [rows, districtRows] = await Promise.all([
    db
      .select({
        /**
         * The total comes back with the page.
         *
         * `count(*) over ()` is evaluated before LIMIT, so this is the same
         * number the separate `count(*)` produced — for one round trip instead of
         * two. On this screen every round trip is a Neon hop, and the screen is
         * the one that was timing out.
         */
        total: sql<number>`count(*) over ()::int`,
        id: notifications.id,
        title: notifications.title,
        body: notifications.body,
        type: notifications.type,
        priority: notifications.priority,
        audience: notifications.audience,
        audienceFilter: notifications.audienceFilter,
        audienceSummary: notifications.audienceSummary,
        recipientCount: notifications.recipientCount,
        senderId: sql<string | null>`coalesce(${notifications.senderId}, ${broadcastAudit.userId})`,
        senderName: sql<string | null>`coalesce(${sender.fullName}, ${auditActor.fullName})`,
        senderRole: sql<string | null>`coalesce(${sender.role}::text, ${auditActor.role}::text)`,
        publishedAt: notifications.publishedAt,
        expiresAt: notifications.expiresAt,
        withdrawnAt: notifications.withdrawnAt,
        withdrawnById: notifications.withdrawnById,
      })
      .from(notifications)
      .leftJoin(sender, eq(sender.id, notifications.senderId))
      .leftJoin(
        broadcastAudit,
        and(
          eq(broadcastAudit.entity, "notification"),
          eq(broadcastAudit.action, "NOTIFICATION_BROADCAST"),
          sql`${broadcastAudit.entityId} = ${notifications.id}::text`,
        ),
      )
      .leftJoin(auditActor, eq(auditActor.id, broadcastAudit.userId))
      .where(where)
      .orderBy(desc(notifications.publishedAt))
      .limit(NOTICE_PAGE_SIZE)
      .offset((page - 1) * NOTICE_PAGE_SIZE),
    db.select({ id: districts.id, name: districts.name }).from(districts),
  ]);

  const districtNames = new Map(districtRows.map((row) => [row.id, row.name]));
  const now = Date.now();
  const items = rows.map(({ total: _pageTotal, ...row }) => {
    const filter = row.audienceFilter;
    const legacyLabel = isAudienceFilter(filter)
      ? describeAudience(filter as AudienceFilter, districtNames)
      : row.audience === "USER_IDS"
        ? "Selected eligible staff"
        : "Everyone (legacy audience)";
    void _pageTotal; // the page's own total is read from `rows[0]` below
    return {
      ...row,
      audienceSummary: row.audienceSummary?.trim() || legacyLabel,
      status: currentStatus(row, now),
    };
  });
  const total = rows[0]?.total ?? 0;
  return {
    items,
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / NOTICE_PAGE_SIZE)),
  };
}

export async function getNoticeOverviewStats(session: Session): Promise<NoticeOverviewStats> {
  const now = new Date();
  const inSevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  /*
   * One statement for the four figures. The draft count is a scalar subquery
   * rather than a second round trip: the overview is a strip of numbers, and it
   * is not worth four Neon hops to fill it.
   */
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      published: sql<number>`count(*) filter (where ${notifications.withdrawnAt} is null and (${notifications.expiresAt} is null or ${notifications.expiresAt} > ${sqlTimestamp(now)}))::int`,
      expiringSoon: sql<number>`count(*) filter (where ${notifications.withdrawnAt} is null and ${notifications.expiresAt} > ${sqlTimestamp(now)} and ${notifications.expiresAt} <= ${sqlTimestamp(inSevenDays)})::int`,
      drafts: sql<number>`(select count(*)::int from ${noticeDrafts} where ${noticeDrafts.createdById} = ${session.sub} and ${noticeDrafts.deletedAt} is null and ${noticeDrafts.publishedAt} is null)`,
    })
    .from(notifications)
    .where(managedNoticeFilter(session));

  return {
    total: row?.total ?? 0,
    published: row?.published ?? 0,
    drafts: row?.drafts ?? 0,
    expiringSoon: row?.expiringSoon ?? 0,
  };
}

export async function listNoticeDrafts(session: Session): Promise<NoticeDraftRow[]> {
  const owner = alias(users, "notice_draft_owner");
  const rows = await db
    .select({
      id: noticeDrafts.id,
      title: noticeDrafts.title,
      body: noticeDrafts.body,
      type: noticeDrafts.type,
      priority: noticeDrafts.priority,
      expiresInDays: noticeDrafts.expiresInDays,
      audienceRules: noticeDrafts.audienceRules,
      createdById: noticeDrafts.createdById,
      createdByName: owner.fullName,
      createdAt: noticeDrafts.createdAt,
      updatedAt: noticeDrafts.updatedAt,
    })
    .from(noticeDrafts)
    .leftJoin(owner, eq(owner.id, noticeDrafts.createdById))
    .where(and(draftOwnerFilter(session), isNull(noticeDrafts.deletedAt), isNull(noticeDrafts.publishedAt)))
    .orderBy(desc(noticeDrafts.updatedAt))
    .limit(100);

  return rows.map((row) => {
    const parsed = noticeAudienceSchema.safeParse(row.audienceRules);
    return { ...row, audienceRules: parsed.success ? parsed.data : { groups: [] } };
  });
}

export interface ManagedNoticeAccess {
  id: string;
  title: string;
  body: string;
  type: string;
  priority: string;
  audience: string;
  audienceFilter: unknown;
  audienceSummary: string | null;
  recipientCount: number | null;
  senderId: string | null;
  publishedAt: Date;
  expiresAt: Date | null;
  withdrawnAt: Date | null;
  withdrawnById: string | null;
}

/** Return a managed notice only to its publisher or a system administrator. */
export async function getManagedNoticeForActor(
  session: Session,
  notificationId: string,
): Promise<ManagedNoticeAccess | null> {
  const [row] = await db
    .select({
      id: notifications.id,
      title: notifications.title,
      body: notifications.body,
      type: notifications.type,
      priority: notifications.priority,
      audience: notifications.audience,
      audienceFilter: notifications.audienceFilter,
      audienceSummary: notifications.audienceSummary,
      recipientCount: notifications.recipientCount,
      senderId: notifications.senderId,
      publishedAt: notifications.publishedAt,
      expiresAt: notifications.expiresAt,
      withdrawnAt: notifications.withdrawnAt,
      withdrawnById: notifications.withdrawnById,
    })
    .from(notifications)
    .where(eq(notifications.id, notificationId))
    .limit(1);
  if (!row) return null;
  if (row.senderId)
    return session.role === "SYSTEM_ADMIN" || row.senderId === session.sub ? row : null;

  const [legacyBroadcast] = await db
    .select({ userId: auditLogs.userId })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.entity, "notification"),
        eq(auditLogs.entityId, notificationId),
        eq(auditLogs.action, "NOTIFICATION_BROADCAST"),
      ),
    )
    .limit(1);
  if (!legacyBroadcast) return null;
  return session.role === "SYSTEM_ADMIN" || legacyBroadcast.userId === session.sub ? row : null;
}

export async function getManagedNoticeRecipientSummary(
  session: Session,
  notificationId: string,
): Promise<{
  ok: boolean;
  message?: string;
  snapshotAvailable?: boolean;
  recipientCount?: number | null;
  districts?: Array<{ label: string; count: number }>;
  categories?: Array<{ label: string; count: number }>;
  recipients?: Array<{ id: string; fullName: string; staffId: string; districtName: string | null; grade: string | null }> | null;
  recipientsTruncated?: boolean;
  canViewRecipientNames?: boolean;
}> {
  const notice = await getManagedNoticeForActor(session, notificationId);
  if (!notice) return { ok: false, message: "That notice is not available in your authorised history." };
  if (notice.audience !== "USER_IDS") {
    return {
      ok: true,
      snapshotAvailable: false,
      recipientCount: notice.recipientCount,
      districts: [],
      categories: [],
      recipients: null,
      recipientsTruncated: false,
      canViewRecipientNames: can(session.role, "user.read_pii"),
    };
  }
  const [breakdown, recipients] = await Promise.all([
    countBreakdownForNotice(notificationId),
    can(session.role, "user.read_pii") ? recipientDetailsForNotice(notificationId) : Promise.resolve(null),
  ]);
  return {
    ok: true,
    snapshotAvailable: true,
    recipientCount: notice.recipientCount ?? breakdown.recipientCount,
    districts: breakdown.districts,
    categories: breakdown.categories,
    recipients: recipients?.items ?? null,
    recipientsTruncated: recipients?.truncated ?? false,
    canViewRecipientNames: can(session.role, "user.read_pii"),
  };
}
