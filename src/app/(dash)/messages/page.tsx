import {
  MessagesCentre,
  type InboxItem,
  type MessageContact,
  type SelectedThread,
} from "@/components/messages/messages-centre";
import type { ComplaintCardData } from "@/components/complaints/complaint-card";
import { DataUnavailable } from "@/components/ui/data-unavailable";
import { isUuid } from "@/lib/ids";
import { COMPLAINT_ISSUE_LABELS, ROLE_LABELS } from "@/lib/labels";
import {
  getThread,
  listConversations,
  listDirectory,
  searchConversations,
} from "@/lib/server/messaging-queries";
import {
  complaintMessagesMatchingSearch,
  complaintsMatchingSearch,
  latestMessagesByComplaint,
  listComplaints,
  messagesByComplaint,
  openComplaintCount,
} from "@/lib/server/complaint-queries";
import { requireSession } from "@/lib/server/rbac";
import { districtScopeOf } from "@/lib/server/district-scope";
import { mapLimit, withDeadline } from "@/lib/server/page-data";

export const metadata = { title: "Messages" };

function parseBefore(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function inboxPreview(value: string): string {
  const singleLine = value.replace(/\s+/g, " ").trim();
  return singleLine.length > 160
    ? `${singleLine.slice(0, 157).trimEnd()}…`
    : singleLine;
}

type Show = "ALL" | "MESSAGES" | "COMPLAINTS";

/**
 * Messages and complaint records share one recency-sorted inbox, while each
 * keeps its own IDs, history and existing authorized reply workflow.
 */
export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{
    with?: string;
    before?: string;
    show?: string;
    complaint?: string;
    q?: string;
  }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const withParam = params.with;
  const before = parseBefore(params.before);
  const query = (params.q ?? "").trim().slice(0, 120);
  const normalizedQuery = query.toLocaleLowerCase();
  const show: Show =
    params.show === "messages"
      ? "MESSAGES"
      : params.show === "complaints"
        ? "COMPLAINTS"
        : "ALL";
  const activeId = isUuid(withParam) ? withParam : null;
  const activeComplaintId = isUuid(params.complaint) ? params.complaint : null;

  // Match the existing complaints desk rules: members of staff have no complaint queue;
  // District HR is constrained to its district by listComplaints itself.
  const districtScope = districtScopeOf(session);
  const complaintBoundary = districtScope.scoped
    ? districtScope.districtId
    : undefined;
  const mayHandleComplaints = session.role !== "LEARNER";

  const loaded = await withDeadline(
    "messages",
    () =>
      mapLimit([
        () => listConversations(session.sub),
        () => listDirectory(session.sub),
        () =>
          mayHandleComplaints
            ? listComplaints("ALL", complaintBoundary)
            : Promise.resolve([]),
        () =>
          mayHandleComplaints
            ? openComplaintCount(complaintBoundary)
            : Promise.resolve(0),
        () =>
          query ? searchConversations(session.sub, query) : Promise.resolve([]),
      ]),
    8_000,
  );
  if (!loaded.ok) {
    return (
      <DataUnavailable
        title="Messages did not load"
        description="Conversations, complaints and the staff directory could not be read in time. Nothing was changed."
        requestId={loaded.requestId}
      />
    );
  }
  const [
    recentConversations,
    directoryRows,
    complaintRows,
    openComplaints,
    matchedConversations,
  ] = loaded.data;

  // Complaint IDs are taken from the already-scoped queue before searching its
  // original submissions or public-facing history. Search cannot widen access.
  const complaintIds = complaintRows.map((row) => row.id);
  const complaintData = await withDeadline(
    "messages.complaint_activity",
    () =>
      Promise.all([
        latestMessagesByComplaint(complaintIds),
        query
          ? complaintsMatchingSearch(complaintIds, query)
          : Promise.resolve([]),
        query
          ? complaintMessagesMatchingSearch(complaintIds, query)
          : Promise.resolve([]),
      ]),
    8_000,
  );
  if (!complaintData.ok) {
    return (
      <DataUnavailable
        title="Messages did not load"
        description="Complaint activity could not be read safely. Nothing was changed. Try again in a moment."
        requestId={complaintData.requestId}
      />
    );
  }
  const [
    latestComplaintMessages,
    matchingComplaintFields,
    matchingComplaintReplies,
  ] = complaintData.data;
  const complaintSearchIds = new Set([
    ...matchingComplaintFields,
    ...matchingComplaintReplies,
  ]);

  const conversationById = new Map(
    recentConversations.map((conversation) => [
      conversation.counterpartId,
      conversation,
    ]),
  );
  for (const conversation of matchedConversations)
    conversationById.set(conversation.counterpartId, conversation);
  const conversations = [...conversationById.values()];
  const directory: MessageContact[] = directoryRows.map((person) => ({
    id: person.id,
    name: person.fullName,
    role: person.role,
    staffId: person.staffId,
    facility: person.facility,
  }));

  const listParams = new URLSearchParams({ show: show.toLowerCase() });
  if (query) listParams.set("q", query);
  const listHref = `/messages?${listParams.toString()}`;

  const items: InboxItem[] = [
    ...conversations.map(
      (conversation): InboxItem => ({
        id: conversation.counterpartId,
        type: "message",
        title: conversation.counterpartName,
        subtitle: `${ROLE_LABELS[conversation.counterpartRole as keyof typeof ROLE_LABELS] ?? conversation.counterpartRole}${conversation.facility ? ` · ${conversation.facility}` : ""}`,
        preview: inboxPreview(conversation.lastBody),
        activityAt: conversation.lastAt.toISOString(),
        unreadCount: conversation.unread,
        href: `${listHref}&with=${encodeURIComponent(conversation.counterpartId)}`,
        counterpartId: conversation.counterpartId,
        matchedQuery: matchedConversations.some(
          (match) => match.counterpartId === conversation.counterpartId,
        )
          ? normalizedQuery
          : undefined,
      }),
    ),
    ...complaintRows.map((row): InboxItem => {
      const latestMessage = latestComplaintMessages.get(row.id);
      const latestDate = latestMessage?.createdAt;
      const activityAt =
        latestDate && latestDate.getTime() > row.updatedAt.getTime()
          ? latestDate
          : row.updatedAt;
      return {
        id: row.id,
        type: "complaint",
        title: row.subject,
        subtitle: row.fullName,
        preview: inboxPreview(
          latestMessage?.body ?? row.response ?? row.description,
        ),
        activityAt: activityAt.toISOString(),
        unreadCount: 0,
        status: row.status,
        reference: row.reference,
        href: `${listHref}&complaint=${encodeURIComponent(row.id)}`,
        matchedQuery: complaintSearchIds.has(row.id)
          ? normalizedQuery
          : undefined,
      };
    }),
  ].sort(
    (a, b) =>
      new Date(b.activityAt).getTime() - new Date(a.activityAt).getTime(),
  );

  let selected: SelectedThread | null = null;
  let thread: Awaited<ReturnType<typeof getThread>> = null;
  if (activeId) {
    const threadLoad = await withDeadline(
      "messages.thread",
      () => getThread(session.sub, activeId, { before }),
      8_000,
    );
    if (!threadLoad.ok) {
      return (
        <DataUnavailable
          title="Conversation did not load"
          description="This conversation could not be read right now. Nothing was changed. Try again in a moment."
          requestId={threadLoad.requestId}
        />
      );
    }
    thread = threadLoad.data;
  }
  if (thread) {
    const counterpart = thread.counterpart;
    const beforeHref =
      thread.hasMore && thread.oldestAt
        ? `${listHref}&with=${encodeURIComponent(counterpart.id)}&before=${encodeURIComponent(thread.oldestAt.toISOString())}`
        : undefined;
    selected = {
      kind: "message",
      title: counterpart.fullName,
      subtitle: `${ROLE_LABELS[counterpart.role as keyof typeof ROLE_LABELS] ?? counterpart.role}${counterpart.facility ? ` · ${counterpart.facility}` : ""}`,
      counterpartId: counterpart.id,
      messages: thread.messages.map((message) => ({
        id: message.id,
        senderId: message.senderId,
        body: message.body,
        createdAt: message.createdAt.toISOString(),
      })),
      mayReply: counterpart.isActive,
      historyHref: beforeHref,
    };
  }

  const activeComplaint = activeComplaintId
    ? complaintRows.find((row) => row.id === activeComplaintId)
    : undefined;
  if (!selected && activeComplaint) {
    const historyLoad = await withDeadline(
      "messages.complaint_thread",
      () => messagesByComplaint([activeComplaint.id]),
      8_000,
    );
    if (!historyLoad.ok) {
      return (
        <DataUnavailable
          title="Complaint history did not load"
          description="The complaint and its existing reply history could not be read. Nothing was changed. Try again in a moment."
          requestId={historyLoad.requestId}
        />
      );
    }
    const messages = historyLoad.data.get(activeComplaint.id) ?? [];
    const complaint: ComplaintCardData = {
      id: activeComplaint.id,
      reference: activeComplaint.reference,
      staffId: activeComplaint.staffId,
      fullName: activeComplaint.fullName,
      email: activeComplaint.email,
      phone: activeComplaint.phone,
      region: activeComplaint.region,
      facility: activeComplaint.facility,
      issueType: activeComplaint.issueType,
      trainingTitle: activeComplaint.trainingTitle,
      subject: activeComplaint.subject,
      description: activeComplaint.description,
      status: activeComplaint.status,
      response: activeComplaint.response,
      createdAt: activeComplaint.createdAt.toISOString(),
      resolvedAt: activeComplaint.resolvedAt?.toISOString() ?? null,
      messages: messages.map((message) => ({
        id: message.id,
        authorRole: message.authorRole,
        authorName: message.authorName,
        body: message.body,
        createdAt: message.createdAt.toISOString(),
      })),
    };
    selected = {
      kind: "complaint",
      title: activeComplaint.subject,
      subtitle: `${activeComplaint.reference} · ${COMPLAINT_ISSUE_LABELS[activeComplaint.issueType]}`,
      messages: [],
      complaintId: activeComplaint.id,
      complaintReference: activeComplaint.reference,
      complaintStatus: activeComplaint.status,
      complaintDetails: activeComplaint.description,
      complaint,
      mayReply: false,
    };
  }

  return (
    <MessagesCentre
      items={items}
      selected={selected}
      viewerId={session.sub}
      directory={directory}
      canCompose={true}
      canHandleComplaints={mayHandleComplaints}
      openComplaintCount={openComplaints}
      filter={show.toLowerCase() as "all" | "messages" | "complaints"}
      query={query}
    />
  );
}
