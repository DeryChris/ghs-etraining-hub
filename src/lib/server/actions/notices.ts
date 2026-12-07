"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/index";
import { auditLogs, noticeDrafts, notificationRecipients, notifications, users } from "@/db/schema";
import { noticeAudienceSchema } from "@/lib/notice-audience";
import { can } from "@/lib/rbac/capabilities";
import { checkCapability } from "@/lib/server/rbac";
import { logAudit } from "@/lib/server/audit";
import { log } from "@/lib/server/logger";
import {
  getManagedNoticeForActor,
  getManagedNoticeRecipientSummary,
} from "@/lib/server/notice-queries";
import {
  getSelectedNoticeRecipients,
  resolveNoticeAudience,
  searchNoticeRecipients,
  type NoticeAudiencePreview,
} from "@/lib/server/notice-audience";

const NOTICE_TYPES = ["MATERIAL_UPDATE", "SYSTEM_MAINTENANCE", "TRAINING_PUBLISHED"] as const;
const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
const MAX_RECIPIENTS_PER_INSERT = 500;

export interface NoticeActionResult {
  ok: boolean;
  message: string | null;
  draftId?: string;
  notificationId?: string;
  recipientCount?: number;
  previousRecipientCount?: number | null;
  confirmationRequired?: boolean;
}

const draftPayloadSchema = z
  .object({
    draftId: z.string().uuid(),
    title: z.string().trim().max(160).default(""),
    body: z.string().trim().max(2000).default(""),
    type: z.enum(NOTICE_TYPES).default("MATERIAL_UPDATE"),
    priority: z.enum(PRIORITIES).default("MEDIUM"),
    expiresInDays: z.number().int().min(0).max(365).nullable().default(null),
    audience: noticeAudienceSchema.default({ groups: [] }),
  })
  .strict();

const publishPayloadSchema = z
  .object({
    draftId: z.string().uuid(),
    title: z.string().trim().min(5, "Give the notice a title of at least 5 characters.").max(160),
    body: z.string().trim().min(10, "Write at least a sentence so people know what to do.").max(2000),
    type: z.enum(NOTICE_TYPES),
    priority: z.enum(PRIORITIES).default("MEDIUM"),
    expiresInDays: z.number().int().min(0).max(365).nullable().default(null),
    audience: noticeAudienceSchema,
    /** The last server-resolved count the sender explicitly reviewed. */
    previewCount: z.number().int().min(0).max(1_000_000).nullable().default(null),
  })
  .strict();

function actorFor(session: { sub: string; role: string; name: string; staffId: string }) {
  return { sub: session.sub, role: session.role, name: session.name, staffId: session.staffId };
}

function toPreview(result: Extract<Awaited<ReturnType<typeof resolveNoticeAudience>>, { ok: true }>): NoticeAudiencePreview {
  return {
    recipientCount: result.recipientCount,
    audienceSummary: result.audienceSummary,
    districts: result.districts,
    categories: result.categories,
    recipients: result.recipients,
    recipientsTruncated: result.recipientsTruncated,
    canViewRecipientNames: result.canViewRecipientNames,
  };
}

/** Resolve an audience for an estimate; recipient IDs never leave the server. */
export async function resolveNoticeAudienceAction(
  rawAudience: unknown,
  includeRecipientDetails = false,
): Promise<{ ok: true; preview: NoticeAudiencePreview } | { ok: false; message: string }> {
  const guard = await checkCapability("notification.broadcast");
  if (!guard.ok) return { ok: false, message: guard.message };
  const parsed = noticeAudienceSchema.safeParse(rawAudience);
  if (!parsed.success) return { ok: false, message: "Review the audience selections and try again." };
  try {
    const resolved = await resolveNoticeAudience(guard.session, parsed.data, includeRecipientDetails);
    return resolved.ok ? { ok: true, preview: toPreview(resolved) } : resolved;
  } catch (error) {
    log.error({ event: "notice.audience_preview_failed", userId: guard.session.sub, err: String(error) });
    return { ok: false, message: "The audience could not be resolved. Nothing was published." };
  }
}

/** Search only within the authenticated sender's actual directory scope. */
export async function searchNoticeRecipientsAction(
  search: string,
): Promise<{ ok: true; items: Awaited<ReturnType<typeof searchNoticeRecipients>> } | { ok: false; message: string }> {
  const guard = await checkCapability("notification.broadcast");
  if (!guard.ok) return { ok: false, message: guard.message };
  if (typeof search !== "string" || search.length > 120)
    return { ok: false, message: "Enter a shorter search term." };
  try {
    return { ok: true, items: await searchNoticeRecipients(guard.session, search) };
  } catch (error) {
    log.error({ event: "notice.recipient_search_failed", userId: guard.session.sub, err: String(error) });
    return { ok: false, message: "Staff search is temporarily unavailable." };
  }
}

/** Resolve saved individual IDs again before displaying their names to a sender. */
export async function getSelectedNoticeRecipientsAction(ids: unknown) {
  const guard = await checkCapability("notification.broadcast");
  if (!guard.ok) return { ok: false as const, message: guard.message };
  const parsed = z.array(z.string().uuid()).max(500).safeParse(ids);
  if (!parsed.success) return { ok: false as const, message: "Those saved recipients could not be loaded." };
  try {
    return await getSelectedNoticeRecipients(guard.session, parsed.data);
  } catch (error) {
    log.error({ event: "notice.saved_recipient_load_failed", userId: guard.session.sub, err: String(error) });
    return { ok: false as const, message: "Saved recipient details are temporarily unavailable." };
  }
}

/** Create or update a private draft. Draft writes never create notification rows. */
export async function saveNoticeDraftAction(rawInput: unknown): Promise<NoticeActionResult> {
  const guard = await checkCapability("notification.broadcast");
  if (!guard.ok) return { ok: false, message: guard.message };
  const parsed = draftPayloadSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the draft and try again." };
  const input = parsed.data;
  const now = new Date();

  try {
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(noticeDrafts).where(eq(noticeDrafts.id, input.draftId)).limit(1).for("update");
      if (existing) {
        if (existing.createdById !== guard.session.sub)
          return { ok: false, message: "That draft is not available in your workspace." };
        if (existing.deletedAt)
          return { ok: false, message: "That draft was deleted. Start a new draft to continue." };
        if (existing.publishedAt)
          return { ok: false, message: "A published notice cannot be edited as a draft." };
        await tx
          .update(noticeDrafts)
          .set({
            title: input.title,
            body: input.body,
            type: input.type,
            priority: input.priority,
            expiresInDays: input.expiresInDays,
            audienceRules: input.audience,
            updatedAt: now,
          })
          .where(eq(noticeDrafts.id, input.draftId));
        await logAudit(
          {
            actor: actorFor(guard.session),
            action: "NOTICE_DRAFT_UPDATED",
            entity: "notice_draft",
            entityId: input.draftId,
            metadata: {
              title: input.title,
              type: input.type,
              priority: input.priority,
              audienceGroupCount: input.audience.groups.length,
            },
          },
          tx,
        );
      } else {
        await tx.insert(noticeDrafts).values({
          id: input.draftId,
          createdById: guard.session.sub,
          title: input.title,
          body: input.body,
          type: input.type,
          priority: input.priority,
          expiresInDays: input.expiresInDays,
          audienceRules: input.audience,
          createdAt: now,
          updatedAt: now,
        });
        await logAudit(
          {
            actor: actorFor(guard.session),
            action: "NOTICE_DRAFT_CREATED",
            entity: "notice_draft",
            entityId: input.draftId,
            metadata: {
              title: input.title,
              type: input.type,
              priority: input.priority,
              audienceGroupCount: input.audience.groups.length,
            },
          },
          tx,
        );
      }
      return { ok: true, message: "Draft saved. It has not been sent." , draftId: input.draftId };
    });
    if (result.ok) revalidatePath("/notices");
    return result;
  } catch (error) {
    log.error({ event: "notice.draft_save_failed", userId: guard.session.sub, err: String(error) });
    return { ok: false, message: "The draft could not be saved. Nothing was published." };
  }
}

/**
 * Re-resolve and publish using one database transaction. A count change returns
 * for explicit confirmation; a failed recipient insert rolls back the notice,
 * recipient snapshot, draft state and audit entry together.
 */
export async function publishNoticeAction(rawInput: unknown): Promise<NoticeActionResult> {
  const guard = await checkCapability("notification.broadcast");
  if (!guard.ok) return { ok: false, message: guard.message };
  const parsed = publishPayloadSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the notice and try again." };
  const input = parsed.data;
  const publishedAt = new Date();
  const expiresAt = input.expiresInDays && input.expiresInDays > 0
    ? new Date(publishedAt.getTime() + input.expiresInDays * 24 * 60 * 60 * 1000)
    : null;

  try {
    const outcome = await db.transaction(async (tx) => {
      const [existingDraft] = await tx.select().from(noticeDrafts).where(eq(noticeDrafts.id, input.draftId)).limit(1).for("update");
      if (existingDraft) {
        if (existingDraft.createdById !== guard.session.sub)
          return { ok: false as const, message: "That draft is not available in your workspace." };
        if (existingDraft.deletedAt)
          return { ok: false as const, message: "That draft was deleted. Start a new draft to continue." };
        if (existingDraft.publishedNotificationId) {
          const [published] = await tx
            .select({ recipientCount: notifications.recipientCount })
            .from(notifications)
            .where(eq(notifications.id, existingDraft.publishedNotificationId))
            .limit(1);
          return {
            ok: true as const,
            message: `This notice was already published to ${published?.recipientCount ?? 0} eligible staff inboxes.`,
            draftId: input.draftId,
            notificationId: existingDraft.publishedNotificationId,
            recipientCount: published?.recipientCount ?? 0,
          };
        }
        if (existingDraft.publishedAt)
          return { ok: false as const, message: "This draft has already been published and cannot be sent again." };
      }

      const resolved = await resolveNoticeAudience(guard.session, input.audience, false, tx);
      if (!resolved.ok) return { ok: false as const, message: resolved.message };
      if (resolved.recipientCount === 0)
        return { ok: false as const, message: "This audience has no eligible active recipients. Adjust the audience before publishing." };
      if (input.previewCount === null || input.previewCount !== resolved.recipientCount) {
        return {
          ok: false as const,
          confirmationRequired: true,
          previousRecipientCount: input.previewCount,
          recipientCount: resolved.recipientCount,
          message: "The eligible audience changed since your last preview. Review the updated count before confirming publication.",
        };
      }

      if (!existingDraft) {
        await tx.insert(noticeDrafts).values({
          id: input.draftId,
          createdById: guard.session.sub,
          title: input.title,
          body: input.body,
          type: input.type,
          priority: input.priority,
          expiresInDays: input.expiresInDays,
          audienceRules: resolved.audience,
          createdAt: publishedAt,
          updatedAt: publishedAt,
        });
      }

      const [notice] = await tx
        .insert(notifications)
        .values({
          title: input.title,
          body: input.body,
          type: input.type,
          priority: input.priority,
          linkUrl: "/notifications",
          audience: "USER_IDS",
          audienceFilter: resolved.audience,
          senderId: guard.session.sub,
          audienceSummary: resolved.audienceSummary,
          recipientCount: resolved.recipientCount,
          publishedAt,
          expiresAt,
        })
        .returning({ id: notifications.id });
      if (!notice) throw new Error("The notice record was not created.");

      let insertedCount = 0;
      for (let offset = 0; offset < resolved.recipientSnapshots.length; offset += MAX_RECIPIENTS_PER_INSERT) {
        const snapshots = resolved.recipientSnapshots.slice(offset, offset + MAX_RECIPIENTS_PER_INSERT);
        const inserted = await tx
          .insert(notificationRecipients)
          .values(snapshots.map((snapshot) => ({
            notificationId: notice.id,
            userId: snapshot.userId,
            districtIdSnapshot: snapshot.districtId,
            districtNameSnapshot: snapshot.districtName,
            gradeSnapshot: snapshot.grade,
            directorateSnapshot: snapshot.directorate,
          })))
          .onConflictDoNothing()
          .returning({ id: notificationRecipients.id });
        insertedCount += inserted.length;
      }
      if (insertedCount !== resolved.recipientCount)
        throw new Error("The recipient snapshot was incomplete; publication was rolled back.");

      await tx
        .update(noticeDrafts)
        .set({
          title: input.title,
          body: input.body,
          type: input.type,
          priority: input.priority,
          expiresInDays: input.expiresInDays,
          audienceRules: resolved.audience,
          publishedNotificationId: notice.id,
          publishedAt,
          updatedAt: publishedAt,
        })
        .where(eq(noticeDrafts.id, input.draftId));

      await logAudit(
        {
          actor: actorFor(guard.session),
          action: "NOTIFICATION_BROADCAST",
          entity: "notification",
          entityId: notice.id,
          metadata: {
            title: input.title,
            type: input.type,
            priority: input.priority,
            audienceSummary: resolved.audienceSummary,
            audienceGroupCount: resolved.audience.groups.length,
            recipientCount: insertedCount,
            expiresAt: expiresAt?.toISOString() ?? null,
          },
        },
        tx,
      );

      return {
        ok: true as const,
        message: `Notice published to ${insertedCount} eligible staff notification inboxes.`,
        draftId: input.draftId,
        notificationId: notice.id,
        recipientCount: insertedCount,
      };
    });

    if (outcome.ok && outcome.notificationId) {
      revalidatePath("/", "layout");
      revalidatePath("/notifications");
      revalidatePath("/notices");
    }
    return outcome;
  } catch (error) {
    log.error({ event: "notice.publish_failed", userId: guard.session.sub, err: String(error) });
    return { ok: false, message: "The notice was not published. Recipient records were not partially written; try again." };
  }
}

/** Delete is a soft-delete: the draft and its audit entries remain preserved. */
export async function deleteNoticeDraftAction(draftId: string): Promise<NoticeActionResult> {
  const guard = await checkCapability("notification.broadcast");
  if (!guard.ok) return { ok: false, message: guard.message };
  if (!z.string().uuid().safeParse(draftId).success) return { ok: false, message: "That draft could not be found." };
  const deletedAt = new Date();
  try {
    const outcome = await db.transaction(async (tx) => {
      const [draft] = await tx.select().from(noticeDrafts).where(eq(noticeDrafts.id, draftId)).limit(1).for("update");
      if (!draft || draft.deletedAt || draft.publishedAt)
        return { ok: false, message: "That unpublished draft is no longer available." };
      if (draft.createdById !== guard.session.sub)
        return { ok: false, message: "That draft is not available in your workspace." };
      const [deletedDraft] = await tx
        .update(noticeDrafts)
        .set({ deletedAt, deletedById: guard.session.sub, updatedAt: deletedAt })
        .where(and(eq(noticeDrafts.id, draftId), isNull(noticeDrafts.deletedAt), isNull(noticeDrafts.publishedAt)))
        .returning({ id: noticeDrafts.id });
      if (!deletedDraft) return { ok: false, message: "That draft changed before it could be deleted. Refresh and try again." };
      await logAudit(
        {
          actor: actorFor(guard.session),
          action: "NOTICE_DRAFT_DELETED",
          entity: "notice_draft",
          entityId: draftId,
          metadata: { title: draft.title },
        },
        tx,
      );
      return { ok: true, message: "Draft deleted. Its audit history is retained.", draftId };
    });
    if (outcome.ok) revalidatePath("/notices");
    return outcome;
  } catch (error) {
    log.error({ event: "notice.draft_delete_failed", userId: guard.session.sub, err: String(error) });
    return { ok: false, message: "The draft could not be deleted." };
  }
}

/** Withdraw without deleting the record or recipient read-state history. */
export async function withdrawNoticeAction(notificationId: string): Promise<NoticeActionResult> {
  const guard = await checkCapability("notification.broadcast");
  if (!guard.ok) return { ok: false, message: guard.message };
  if (!z.string().uuid().safeParse(notificationId).success) return { ok: false, message: "That notice could not be found." };
  const withdrawnAt = new Date();

  try {
    const outcome = await db.transaction(async (tx) => {
      const [notice] = await tx.select().from(notifications).where(eq(notifications.id, notificationId)).limit(1).for("update");
      if (!notice) return { ok: false, message: "That notice could not be found." };
      let legacyOwnerId: string | null = null;
      if (!notice.senderId) {
        const [legacyAudit] = await tx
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
        legacyOwnerId = legacyAudit?.userId ?? null;
      }
      const ownerId = notice.senderId ?? legacyOwnerId;
      if (!ownerId) return { ok: false, message: "That notice is not available in the authorised notice history." };
      if (guard.session.role !== "SYSTEM_ADMIN" && ownerId !== guard.session.sub)
        return { ok: false, message: "That notice is not available in your authorised history." };
      if (notice.withdrawnAt) return { ok: true, message: "This notice was already withdrawn.", notificationId };

      const [updated] = await tx
        .update(notifications)
        .set({ withdrawnAt, withdrawnById: guard.session.sub })
        .where(and(eq(notifications.id, notificationId), isNull(notifications.withdrawnAt)))
        .returning({ id: notifications.id });
      if (!updated) return { ok: false, message: "The notice changed before it could be withdrawn. Refresh and try again." };
      await logAudit(
        {
          actor: actorFor(guard.session),
          action: "NOTICE_WITHDRAWN",
          entity: "notification",
          entityId: notificationId,
          metadata: { title: notice.title, recipientCount: notice.recipientCount },
        },
        tx,
      );
      return { ok: true, message: "Notice withdrawn. Its record and recipient history are preserved.", notificationId };
    });
    if (outcome.ok) {
      revalidatePath("/", "layout");
      revalidatePath("/notifications");
      revalidatePath("/notices");
    }
    return outcome;
  } catch (error) {
    log.error({ event: "notice.withdraw_failed", userId: guard.session.sub, err: String(error) });
    return { ok: false, message: "The notice could not be withdrawn." };
  }
}

/** Delivery summary and recipient details are protected by sender scope and PII capability. */
export async function getNoticeRecipientSummaryAction(notificationId: string) {
  const guard = await checkCapability("notification.broadcast");
  if (!guard.ok) return { ok: false as const, message: guard.message };
  if (!z.string().uuid().safeParse(notificationId).success)
    return { ok: false as const, message: "That notice could not be found." };
  try {
    return await getManagedNoticeRecipientSummary(guard.session, notificationId);
  } catch (error) {
    log.error({ event: "notice.delivery_summary_failed", userId: guard.session.sub, err: String(error) });
    return { ok: false as const, message: "The recipient summary is temporarily unavailable." };
  }
}

/** Audit history is exposed only to roles with audit_log.read and notice scope. */
export async function getNoticeAuditHistoryAction(notificationId: string) {
  const guard = await checkCapability("notification.broadcast");
  if (!guard.ok) return { ok: false as const, message: guard.message };
  if (!can(guard.session.role, "audit_log.read"))
    return { ok: false as const, message: "Your role cannot view audit history." };
  if (!z.string().uuid().safeParse(notificationId).success)
    return { ok: false as const, message: "That notice could not be found." };
  try {
    const notice = await getManagedNoticeForActor(guard.session, notificationId);
    if (!notice) return { ok: false as const, message: "That notice is not available in your authorised history." };
    const events = await db
      .select({
        action: auditLogs.action,
        actorName: users.fullName,
        createdAt: auditLogs.createdAt,
        metadata: auditLogs.metadata,
      })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.userId))
      .where(and(eq(auditLogs.entity, "notification"), eq(auditLogs.entityId, notificationId)))
      .orderBy(desc(auditLogs.createdAt))
      .limit(25);
    return { ok: true as const, events };
  } catch (error) {
    log.error({ event: "notice.audit_history_failed", userId: guard.session.sub, err: String(error) });
    return { ok: false as const, message: "Audit history is temporarily unavailable." };
  }
}
