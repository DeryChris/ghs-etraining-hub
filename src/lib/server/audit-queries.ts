import "server-only";
import { and, asc, count, desc, eq, gte, ilike, lte, or, type SQL } from "drizzle-orm";
import { db } from "@/db/index";
import { auditLogs, users } from "@/db/schema";

export const AUDIT_PAGE_SIZE = 30;

export interface AuditFilter {
  q: string;
  action: string | null;
  entity: string | null;
  actor: string | null;
  /** `YYYY-MM-DD`, inclusive, read as the start and end of a day in Accra. */
  from: string | null;
  to: string | null;
}

export const EMPTY_AUDIT_FILTER: AuditFilter = { q: "", action: null, entity: null, actor: null, from: null, to: null };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The filter a URL asks for, with anything unrecognisable dropped. */
export function parseAuditFilter(params: Record<string, string | undefined>): AuditFilter {
  const text = (value: string | undefined, max = 80) => (value ?? "").trim().slice(0, max);
  return {
    q: text(params.q),
    action: params.action ? text(params.action) : null,
    entity: params.entity ? text(params.entity) : null,
    actor: params.actor ? text(params.actor) : null,
    from: params.from && DATE.test(params.from) ? params.from : null,
    to: params.to && DATE.test(params.to) ? params.to : null,
  };
}

export function auditFilterIsSet(filter: AuditFilter): boolean {
  return Boolean(filter.q || filter.action || filter.entity || filter.actor || filter.from || filter.to);
}

function whereFor(filter: AuditFilter): SQL | undefined {
  const clauses: (SQL | undefined)[] = [];
  if (filter.q) {
    const needle = `%${filter.q}%`;
    clauses.push(
      or(
        ilike(auditLogs.action, needle),
        ilike(auditLogs.entity, needle),
        ilike(auditLogs.entityId, needle),
        ilike(users.fullName, needle),
      ),
    );
  }
  if (filter.action) clauses.push(eq(auditLogs.action, filter.action));
  if (filter.entity) clauses.push(eq(auditLogs.entity, filter.entity));
  if (filter.actor) clauses.push(eq(auditLogs.userId, filter.actor));
  if (filter.from) clauses.push(gte(auditLogs.createdAt, new Date(`${filter.from}T00:00:00Z`)));
  if (filter.to) clauses.push(lte(auditLogs.createdAt, new Date(`${filter.to}T23:59:59.999Z`)));
  return clauses.length ? and(...clauses) : undefined;
}

export interface AuditEntryRow {
  id: string;
  action: string;
  entity: string;
  entityId: string;
  createdAt: Date;
  actorName: string | null;
  actorStaffId: string | null;
}

export interface AuditPage {
  rows: AuditEntryRow[];
  total: number;
  page: number;
  pageCount: number;
}

/** One page of the trail, newest first. */
export async function listAuditEntries(filter: AuditFilter, page = 1): Promise<AuditPage> {
  const where = whereFor(filter);
  const safePage = Math.max(1, Math.trunc(page));

  const [rows, totals] = await Promise.all([
    db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entity: auditLogs.entity,
        entityId: auditLogs.entityId,
        createdAt: auditLogs.createdAt,
        actorName: users.fullName,
        actorStaffId: users.ghsStaffId,
      })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.userId))
      .where(where)
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(AUDIT_PAGE_SIZE)
      .offset((safePage - 1) * AUDIT_PAGE_SIZE),
    db
      .select({ total: count() })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.userId))
      .where(where),
  ]);

  const total = Number(totals[0]?.total ?? 0);
  return { rows, total, page: safePage, pageCount: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)) };
}

export interface AuditEntryDetail extends AuditEntryRow {
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  hash: string | null;
  prevHash: string | null;
}

/** One entry, as the detail panel shows it. */
export async function getAuditEntry(id: string): Promise<AuditEntryDetail | null> {
  const [row] = await db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      entity: auditLogs.entity,
      entityId: auditLogs.entityId,
      createdAt: auditLogs.createdAt,
      actorName: users.fullName,
      actorStaffId: users.ghsStaffId,
      metadata: auditLogs.metadata,
      ipAddress: auditLogs.ipAddress,
      userAgent: auditLogs.userAgent,
      hash: auditLogs.hash,
      prevHash: auditLogs.prevHash,
    })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.userId))
    .where(eq(auditLogs.id, id))
    .limit(1);
  return row ?? null;
}

export interface AuditFacet {
  value: string;
  total: number;
}

/**
 * The actions and entities that actually occur, with their counts.
 *
 * Read from the trail rather than from a list in the code: a filter built from
 * guesses is one that offers values nobody can find and misses the ones they
 * came for.
 */
export async function auditFacets(): Promise<{ actions: AuditFacet[]; entities: AuditFacet[] }> {
  const [actions, entities] = await Promise.all([
    db
      .select({ value: auditLogs.action, total: count() })
      .from(auditLogs)
      .groupBy(auditLogs.action)
      .orderBy(desc(count()), asc(auditLogs.action))
      .limit(40),
    db
      .select({ value: auditLogs.entity, total: count() })
      .from(auditLogs)
      .groupBy(auditLogs.entity)
      .orderBy(desc(count()), asc(auditLogs.entity))
      .limit(40),
  ]);
  return {
    actions: actions.map((row) => ({ value: row.value, total: Number(row.total) })),
    entities: entities.map((row) => ({ value: row.value, total: Number(row.total) })),
  };
}

/** For the actor select: the people who actually appear in the trail. */
export async function auditActors(): Promise<{ id: string; name: string; total: number }[]> {
  const rows = await db
    .select({ id: auditLogs.userId, name: users.fullName, total: count() })
    .from(auditLogs)
    .innerJoin(users, eq(users.id, auditLogs.userId))
    .groupBy(auditLogs.userId, users.fullName)
    .orderBy(desc(count()), asc(users.fullName))
    .limit(40);
  return rows.flatMap((row) =>
    row.id ? [{ id: row.id, name: row.name ?? "Unknown", total: Number(row.total) }] : [],
  );
}
