import "server-only";
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { db } from "@/db/index";
import { directMessages, users } from "@/db/schema";

export const MAX_CONVERSATIONS = 50;
const MAX_SEARCH_CONVERSATIONS = 500;
export const THREAD_PAGE_SIZE = 50;

export interface ConversationSummary {
  counterpartId: string;
  counterpartName: string;
  counterpartRole: string;
  facility: string | null;
  lastBody: string;
  lastAt: Date;
  unread: number;
}

export async function listConversations(
  userId: string,
): Promise<ConversationSummary[]> {
  const messages = await db
    .select({
      senderId: directMessages.senderId,
      recipientId: directMessages.recipientId,
      body: directMessages.body,
      createdAt: directMessages.createdAt,
    })
    .from(directMessages)
    .where(
      or(
        eq(directMessages.senderId, userId),
        eq(directMessages.recipientId, userId),
      ),
    )
    .orderBy(desc(directMessages.createdAt))
    // The inbox is a recency list, not an archive: the newest 300 messages cover
    // far more threads than the 50 shown, and both sides of the thread are indexed.
    .limit(300);

  const counterpartIds = [
    ...new Set(
      messages.map((m) => (m.senderId === userId ? m.recipientId : m.senderId)),
    ),
  ];
  if (counterpartIds.length === 0) return [];

  const people = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      role: users.role,
      facility: users.facility,
    })
    .from(users)
    .where(inArray(users.id, counterpartIds));
  const byId = new Map(people.map((p) => [p.id, p]));
  const unreadRows = await db
    .select({ counterpartId: directMessages.senderId, unread: count() })
    .from(directMessages)
    .where(
      and(
        eq(directMessages.recipientId, userId),
        eq(directMessages.isRead, false),
        inArray(directMessages.senderId, counterpartIds),
      ),
    )
    .groupBy(directMessages.senderId);
  const unreadById = new Map(
    unreadRows.map((row) => [row.counterpartId, row.unread]),
  );

  // Messages arrive newest-first, so insertion order is recency order.
  const summaries = new Map<string, ConversationSummary>();
  for (const m of messages) {
    const counterpartId = m.senderId === userId ? m.recipientId : m.senderId;
    const person = byId.get(counterpartId);
    if (!person || summaries.has(counterpartId)) continue;
    summaries.set(counterpartId, {
      counterpartId,
      counterpartName: person.fullName,
      counterpartRole: person.role,
      facility: person.facility,
      lastBody: m.body,
      lastAt: m.createdAt,
      unread: unreadById.get(counterpartId) ?? 0,
    });
  }
  return [...summaries.values()].slice(0, MAX_CONVERSATIONS);
}

/**
 * The newest page of a conversation. `before` walks backwards through history so
 * a long thread is never sent in one response; the page is rendered oldest-first.
 */
export async function getThread(
  userId: string,
  counterpartId: string,
  options: { before?: Date } = {},
) {
  const [person] = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      role: users.role,
      facility: users.facility,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.id, counterpartId))
    .limit(1);
  if (!person) return null;

  const rows = await db
    .select({
      id: directMessages.id,
      senderId: directMessages.senderId,
      body: directMessages.body,
      isRead: directMessages.isRead,
      createdAt: directMessages.createdAt,
    })
    .from(directMessages)
    .where(
      and(
        or(
          and(
            eq(directMessages.senderId, userId),
            eq(directMessages.recipientId, counterpartId),
          ),
          and(
            eq(directMessages.senderId, counterpartId),
            eq(directMessages.recipientId, userId),
          ),
        ),
        options.before
          ? lt(directMessages.createdAt, options.before)
          : undefined,
      ),
    )
    .orderBy(desc(directMessages.createdAt))
    .limit(THREAD_PAGE_SIZE + 1);

  const hasMore = rows.length > THREAD_PAGE_SIZE;
  const messages = rows.slice(0, THREAD_PAGE_SIZE).reverse();
  return {
    counterpart: person,
    messages,
    hasMore,
    oldestAt: messages[0]?.createdAt ?? null,
  };
}

/**
 * Conversations matched by a person field or any message in the viewer's own
 * threads. The participant predicate is present on every message query; a search
 * term never becomes a way to discover another person's conversations.
 */
export async function searchConversations(
  userId: string,
  term: string,
): Promise<ConversationSummary[]> {
  const query = term.trim();
  if (!query) return [];
  const pattern = `%${query}%`;
  const participant = or(
    eq(directMessages.senderId, userId),
    eq(directMessages.recipientId, userId),
  );
  const counterpartExpr = sql<string>`case when ${directMessages.senderId} = ${userId} then ${directMessages.recipientId} else ${directMessages.senderId} end`;

  const matchingMessages = await db
    .selectDistinctOn([counterpartExpr], {
      counterpartId: counterpartExpr,
      createdAt: directMessages.createdAt,
      id: directMessages.id,
    })
    .from(directMessages)
    .where(and(participant, sql`${directMessages.body} ilike ${pattern}`))
    .orderBy(
      counterpartExpr,
      desc(directMessages.createdAt),
      desc(directMessages.id),
    )
    .limit(500);

  const matchingPeople = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        ne(users.id, userId),
        sql`(${users.fullName} ilike ${pattern} or ${users.facility} ilike ${pattern} or ${users.ghsStaffId} ilike ${pattern})`,
      ),
    )
    .limit(300);

  const counterpartIds = new Set(
    matchingMessages.map((message) => message.counterpartId),
  );
  const matchingPersonIds = matchingPeople.map((person) => person.id);
  if (matchingPersonIds.length > 0) {
    const existingThreads = await db
      .select({ counterpartId: counterpartExpr })
      .from(directMessages)
      .where(and(participant, inArray(counterpartExpr, matchingPersonIds)))
      .groupBy(counterpartExpr);
    for (const thread of existingThreads)
      counterpartIds.add(thread.counterpartId);
  }

  const ids = [...counterpartIds];
  if (ids.length === 0) return [];

  const latestMessages = await db
    .selectDistinctOn([counterpartExpr], {
      counterpartId: counterpartExpr,
      body: directMessages.body,
      createdAt: directMessages.createdAt,
      id: directMessages.id,
    })
    .from(directMessages)
    .where(and(participant, inArray(counterpartExpr, ids)))
    .orderBy(
      counterpartExpr,
      desc(directMessages.createdAt),
      desc(directMessages.id),
    );
  const unreadRows = await db
    .select({ counterpartId: directMessages.senderId, unread: count() })
    .from(directMessages)
    .where(
      and(
        eq(directMessages.recipientId, userId),
        eq(directMessages.isRead, false),
        inArray(directMessages.senderId, ids),
      ),
    )
    .groupBy(directMessages.senderId);
  const people = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      role: users.role,
      facility: users.facility,
    })
    .from(users)
    .where(inArray(users.id, ids));
  const byId = new Map(people.map((person) => [person.id, person]));
  const unreadById = new Map(
    unreadRows.map((row) => [row.counterpartId, row.unread]),
  );

  return latestMessages
    .flatMap((message) => {
      const person = byId.get(message.counterpartId);
      if (!person) return [];
      return [
        {
          counterpartId: message.counterpartId,
          counterpartName: person.fullName,
          counterpartRole: person.role,
          facility: person.facility,
          lastBody: message.body,
          lastAt: message.createdAt,
          unread: unreadById.get(message.counterpartId) ?? 0,
        },
      ];
    })
    .sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime())
    .slice(0, MAX_SEARCH_CONVERSATIONS);
}

export async function countUnreadMessages(userId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(directMessages)
    .where(
      and(
        eq(directMessages.recipientId, userId),
        eq(directMessages.isRead, false),
      ),
    );
  return row?.n ?? 0;
}

/** Active colleagues the user may message (everyone except themselves). */
export async function listDirectory(excludeUserId: string) {
  return db
    .select({
      id: users.id,
      fullName: users.fullName,
      role: users.role,
      facility: users.facility,
      staffId: users.ghsStaffId,
    })
    .from(users)
    .where(and(eq(users.isActive, true), ne(users.id, excludeUserId)))
    .orderBy(asc(users.fullName))
    .limit(300);
}
