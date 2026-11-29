"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useActionState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  ArrowLeft,
  CircleAlert,
  MessageCircle,
  MessageSquarePlus,
  Search,
  Send,
  X,
} from "lucide-react";
import {
  ComplaintCard,
  type ComplaintCardData,
} from "@/components/complaints/complaint-card";
import { cn } from "@/lib/utils";
import { Select } from "@/components/ui/select";
import { ROLE_LABELS } from "@/lib/labels";
import {
  markThreadReadAction,
  sendMessageAction,
  type MessageActionState,
} from "@/lib/server/actions/messages";

export type MessageContact = {
  id: string;
  name: string;
  role: string;
  staffId: string | null;
  facility: string | null;
};
export type MessageRow = {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
};
export type InboxItem = {
  id: string;
  type: "message" | "complaint";
  title: string;
  subtitle: string;
  preview: string;
  activityAt: string;
  unreadCount: number;
  status?: "SUBMITTED" | "IN_PROGRESS" | "RESOLVED";
  reference?: string;
  href: string;
  counterpartId?: string;
  /** Search matched an older message or another server-side field for this query. */
  matchedQuery?: string;
};
export type SelectedThread = {
  kind: "message" | "complaint";
  title: string;
  subtitle: string;
  messages: MessageRow[];
  counterpartId?: string;
  complaintId?: string;
  complaintReference?: string;
  complaintStatus?: "SUBMITTED" | "IN_PROGRESS" | "RESOLVED";
  complaintDetails?: string;
  complaint?: ComplaintCardData;
  mayReply: boolean;
  historyHref?: string;
};

type Filter = "all" | "messages" | "complaints";
const INITIAL_MESSAGE_STATE: MessageActionState = { ok: false, message: null };
const filters: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "messages", label: "Messages" },
  { key: "complaints", label: "Complaints" },
];

function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "?"
  );
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}
function formatTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}
function sameDay(a: string, b: string) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}
function complaintStatusLabel(status: NonNullable<InboxItem["status"]>) {
  if (status === "RESOLVED") return "Resolved";
  if (status === "IN_PROGRESS") return "In progress";
  return "Open";
}

export function MessagesCentre({
  items,
  selected,
  viewerId,
  directory,
  canCompose,
  canHandleComplaints,
  openComplaintCount,
  filter: initialFilter,
  query: initialQuery,
}: {
  items: InboxItem[];
  selected: SelectedThread | null;
  viewerId: string;
  directory: MessageContact[];
  canCompose: boolean;
  canHandleComplaints: boolean;
  openComplaintCount: number;
  filter: Filter;
  query: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [queryState, setQueryState] = useState(() => ({
    source: initialQuery,
    value: initialQuery,
  }));
  if (queryState.source !== initialQuery)
    setQueryState({ source: initialQuery, value: initialQuery });
  const query = queryState.value;
  const [filterState, setFilterState] = useState(() => ({
    source: initialFilter,
    value: initialFilter,
  }));
  if (filterState.source !== initialFilter)
    setFilterState({ source: initialFilter, value: initialFilter });
  const filter = filterState.value;
  const activeCounterpartId =
    selected?.kind === "message" ? selected.counterpartId : undefined;
  const [threadDraftState, setThreadDraftState] = useState(() => ({
    counterpartId: activeCounterpartId,
    body: "",
  }));
  if (threadDraftState.counterpartId !== activeCounterpartId) {
    setThreadDraftState({ counterpartId: activeCounterpartId, body: "" });
  }
  const threadDraft = threadDraftState.body;
  const [threadFeedbackState, setThreadFeedbackState] = useState(() => ({
    counterpartId: activeCounterpartId,
    visible: false,
  }));
  if (threadFeedbackState.counterpartId !== activeCounterpartId) {
    setThreadFeedbackState({
      counterpartId: activeCounterpartId,
      visible: false,
    });
  }
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeRecipient, setComposeRecipient] = useState("");
  const [draft, setDraft] = useState("");
  const [toast, setToast] = useState("");
  const mobileThread = Boolean(selected);
  const [isSearchPending, startSearchTransition] = useTransition();
  const composeHeaderButtonRef = useRef<HTMLButtonElement>(null);
  const composeFloatingButtonRef = useRef<HTMLButtonElement>(null);
  const composeDialogRef = useRef<HTMLElement>(null);
  const conversationHistoryRef = useRef<HTMLDivElement>(null);
  const conversationScrollRef = useRef<{
    threadKey: string | null;
    cursor: string;
    firstMessageId: string | null;
    lastMessageId: string | null;
    messageCount: number;
  } | null>(null);
  const nearBottomRef = useRef(true);
  const toastTimerRef = useRef<number | null>(null);
  const composeSucceededRef = useRef(false);
  const threadSucceededRef = useRef(false);

  const announce = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null)
      window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(""), 3200);
  }, []);

  const submitThread = useCallback(
    async (previous: MessageActionState, formData: FormData) => {
      const recipientId = String(formData.get("recipientId") ?? "");
      const result = await sendMessageAction(previous, formData);
      threadSucceededRef.current = result.ok;
      setThreadFeedbackState({ counterpartId: recipientId, visible: true });
      if (result.ok) {
        setThreadDraftState({ counterpartId: activeCounterpartId, body: "" });
        announce("Message sent");
        router.refresh();
      }
      return result;
    },
    [activeCounterpartId, announce, router],
  );
  const [threadState, threadAction, threadPending] = useActionState(
    submitThread,
    INITIAL_MESSAGE_STATE,
  );

  const submitCompose = useCallback(
    async (previous: MessageActionState, formData: FormData) => {
      const result = await sendMessageAction(previous, formData);
      composeSucceededRef.current = result.ok;
      if (result.ok) {
        const recipientId = String(formData.get("recipientId") ?? "");
        setComposeOpen(false);
        setComposeRecipient("");
        setDraft("");
        announce("Message sent");
        const params = new URLSearchParams({ show: "all" });
        if (recipientId) params.set("with", recipientId);
        router.push(`/messages?${params.toString()}`, { scroll: false });
        router.refresh();
      }
      return result;
    },
    [announce, router],
  );
  const [composeState, composeAction, composePending] = useActionState(
    submitCompose,
    INITIAL_MESSAGE_STATE,
  );

  const counterpartId =
    selected?.kind === "message" ? selected.counterpartId : undefined;
  const threadMessages = selected?.messages ?? [];
  const historyMessages =
    selected?.kind === "complaint"
      ? (selected.complaint?.messages ?? [])
      : threadMessages;
  const threadKey = selected
    ? selected.kind === "message"
      ? `message:${selected.counterpartId ?? ""}`
      : `complaint:${selected.complaintId ?? ""}`
    : null;
  const historyCursor = searchParams.get("before") ?? "";
  const firstMessageId = historyMessages[0]?.id ?? null;
  const lastMessageId = historyMessages[historyMessages.length - 1]?.id ?? null;

  useEffect(() => {
    if (counterpartId) void markThreadReadAction(counterpartId);
  }, [counterpartId]);

  useEffect(() => {
    const scroller = conversationHistoryRef.current;
    const previous = conversationScrollRef.current;
    if (!scroller || !selected) {
      conversationScrollRef.current = {
        threadKey,
        cursor: historyCursor,
        firstMessageId,
        lastMessageId,
        messageCount: historyMessages.length,
      };
      return;
    }

    const pageChanged =
      !previous ||
      previous.threadKey !== threadKey ||
      previous.cursor !== historyCursor;
    const messagesChanged =
      !previous ||
      previous.firstMessageId !== firstMessageId ||
      previous.lastMessageId !== lastMessageId ||
      previous.messageCount !== historyMessages.length;

    // Start a newly opened thread at the latest message. On refresh, only follow
    // new activity when the reader was already near the bottom; paging older
    // history moves to the end of that page instead of losing the conversation.
    if (pageChanged || (messagesChanged && nearBottomRef.current)) {
      scroller.scrollTop = scroller.scrollHeight;
      nearBottomRef.current = true;
    }
    conversationScrollRef.current = {
      threadKey,
      cursor: historyCursor,
      firstMessageId,
      lastMessageId,
      messageCount: historyMessages.length,
    };
  }, [
    firstMessageId,
    historyCursor,
    historyMessages.length,
    lastMessageId,
    selected,
    threadKey,
  ]);

  useEffect(() => {
    const normalized = query.trim().slice(0, 120);
    if (normalized === initialQuery) return;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (normalized) params.set("q", normalized);
      else params.delete("q");
      startSearchTransition(() =>
        router.replace(`/messages?${params.toString()}`, { scroll: false }),
      );
    }, 280);
    return () => window.clearTimeout(timer);
  }, [initialQuery, query, router, searchParams]);

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null)
        window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (!composeOpen) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const fallbackFocus = [
      composeFloatingButtonRef.current,
      composeHeaderButtonRef.current,
    ];
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    composeDialogRef.current
      ?.querySelector<HTMLButtonElement>('[role="combobox"]')
      ?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
      else fallbackFocus.find((button) => button?.isConnected)?.focus();
    };
  }, [composeOpen]);

  const matchingItems = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return items;
    return items.filter((item) => {
      if (item.matchedQuery === normalized) return true;
      return [
        item.title,
        item.subtitle,
        item.preview,
        item.reference ?? "",
      ].some((part) => part.toLocaleLowerCase().includes(normalized));
    });
  }, [items, query]);

  const visibleItems = useMemo(
    () =>
      matchingItems.filter((item) => {
        if (filter === "messages" && item.type !== "message") return false;
        if (filter === "complaints" && item.type !== "complaint") return false;
        return true;
      }),
    [filter, matchingItems],
  );

  const messageCount = matchingItems.filter(
    (item) => item.type === "message",
  ).length;
  const complaintCount = matchingItems.filter(
    (item) => item.type === "complaint",
  ).length;
  const listCount =
    filter === "messages"
      ? messageCount
      : filter === "complaints"
        ? complaintCount
        : matchingItems.length;
  const normalizedSearch = query.trim();
  const searchLoading =
    isSearchPending || normalizedSearch.slice(0, 120) !== initialQuery;
  const emptyTitle = normalizedSearch
    ? "No matching conversations"
    : filter === "complaints"
      ? "No complaints here"
      : items.length === 0
        ? "No conversations yet"
        : "Nothing in this filter";
  const emptyDescription = normalizedSearch
    ? "Try another name, keyword or complaint reference."
    : filter === "complaints"
      ? "Complaints you can access will appear here."
      : items.length === 0
        ? "Start a conversation with a colleague or check back when someone contacts you."
        : "Choose another filter to see more of your inbox.";

  function paramsForList() {
    const params = new URLSearchParams();
    params.set("show", filter);
    if (normalizedSearch) params.set("q", normalizedSearch.slice(0, 120));
    return params;
  }

  function itemHref(item: InboxItem) {
    const params = paramsForList();
    if (item.type === "message" && item.counterpartId)
      params.set("with", item.counterpartId);
    else if (item.type === "complaint") params.set("complaint", item.id);
    return `/messages?${params.toString()}`;
  }

  function returnToInbox() {
    router.push(`/messages?${paramsForList().toString()}`, { scroll: false });
  }

  function changeFilter(next: Filter) {
    setFilterState({ source: initialFilter, value: next });
    const params = new URLSearchParams(searchParams.toString());
    params.set("show", next);
    startSearchTransition(() =>
      router.replace(`/messages?${params.toString()}`, { scroll: false }),
    );
  }

  function handleDialogKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      if (composeDialogRef.current?.querySelector('[role="listbox"]')) return;
      event.preventDefault();
      setComposeOpen(false);
      return;
    }
    if (event.key !== "Tab") return;
    const controls = composeDialogRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), select:not([disabled]), textarea:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    );
    if (!controls?.length) return;
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-[1500px] flex-col px-3 pb-4 pt-4 sm:px-6 sm:pt-6 lg:px-8">
      <header className="mb-4 flex items-end justify-between gap-3 sm:mb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Your workspace
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Messages &amp; Complaints
          </h1>
          <p className="mt-1 hidden text-sm text-ink-muted sm:block">
            Stay connected with colleagues and follow up on complaints in one
            place.
          </p>
        </div>
        {canHandleComplaints && openComplaintCount > 0 && (
          <p className="hidden text-xs font-semibold text-danger sm:block">
            {openComplaintCount} open{" "}
            {openComplaintCount === 1 ? "complaint" : "complaints"}
          </p>
        )}
        {canCompose && (
          <button
            ref={composeHeaderButtonRef}
            type="button"
            onClick={() => setComposeOpen(true)}
            className="hidden h-10 shrink-0 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-ink shadow-sm transition-colors hover:bg-primary/90 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:inline-flex"
          >
            <MessageSquarePlus className="h-4 w-4" aria-hidden />
            New conversation
          </button>
        )}
      </header>

      <div className="grid min-h-[clamp(360px,calc(100dvh-15rem),820px)] grid-cols-1 overflow-hidden rounded-card border border-hairline bg-surface shadow-panel md:min-h-[clamp(360px,calc(100dvh-13rem),820px)] md:grid-cols-[minmax(280px,36%)_minmax(0,1fr)] lg:grid-cols-[minmax(340px,36%)_minmax(0,1fr)]">
        <aside
          className={cn(
            "flex min-h-0 flex-col border-hairline md:border-r",
            mobileThread ? "hidden md:flex" : "flex",
          )}
          aria-label="Inbox"
        >
          <div className="border-b border-hairline p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-ink">Messages</h2>
              <span
                className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-muted"
                aria-label={`${listCount} ${listCount === 1 ? "conversation" : "conversations"}`}
              >
                {listCount}
              </span>
            </div>
            <label className="mt-3 flex h-10 items-center gap-2 rounded-control border border-hairline bg-surface px-3 text-ink-muted focus-within:ring-2 focus-within:ring-primary">
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="sr-only">
                Search people, messages and complaint references
              </span>
              <input
                value={query}
                maxLength={120}
                onChange={(event) =>
                  setQueryState({
                    source: initialQuery,
                    value: event.target.value,
                  })
                }
                placeholder="Search messages, people or complaint reference…"
                className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
              />
              {query && (
                <button
                  aria-label="Clear search"
                  type="button"
                  onClick={() =>
                    setQueryState({ source: initialQuery, value: "" })
                  }
                  className="rounded-full p-1 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              )}
            </label>
            <div
              className="mt-3 flex gap-1 rounded-control bg-surface-2 p-1"
              role="group"
              aria-label="Filter inbox"
            >
              {filters.map((option) => {
                const count =
                  option.key === "all"
                    ? matchingItems.length
                    : option.key === "messages"
                      ? messageCount
                      : complaintCount;
                return (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={filter === option.key}
                    onClick={() => changeFilter(option.key)}
                    className={cn(
                      "flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors motion-reduce:transition-none",
                      filter === option.key
                        ? "bg-surface text-ink shadow-sm"
                        : "text-ink-muted hover:text-ink",
                    )}
                  >
                    {option.label}
                    <span className="ml-1.5 text-[10px] font-medium text-ink-muted">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            <p
              className="mt-2 min-h-4 text-[11px] text-ink-muted"
              aria-live="polite"
            >
              {searchLoading
                ? "Searching your inbox…"
                : normalizedSearch
                  ? `${listCount} matching ${listCount === 1 ? "conversation" : "conversations"}`
                  : ""}
            </p>
          </div>
          <div
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
            aria-busy={searchLoading}
          >
            {visibleItems.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-surface-2 text-ink-muted">
                  <MessageCircle className="h-5 w-5" aria-hidden />
                </div>
                <p className="mt-4 text-sm font-semibold text-ink">
                  {emptyTitle}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                  {emptyDescription}
                </p>
                {canCompose && !normalizedSearch && (
                  <button
                    type="button"
                    onClick={() => setComposeOpen(true)}
                    className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-4 py-2 text-sm font-semibold text-primary-ink transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <MessageSquarePlus className="h-4 w-4" aria-hidden />
                    Start a conversation
                  </button>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-hairline">
                {visibleItems.map((item) => {
                  const isActive =
                    selected?.kind === item.type &&
                    (item.type === "message"
                      ? selected.counterpartId === item.counterpartId
                      : selected.complaintId === item.id);
                  return (
                    <li key={`${item.type}-${item.id}`}>
                      <Link
                        href={itemHref(item)}
                        scroll={false}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "flex min-h-[88px] gap-3 px-4 py-3 transition-colors motion-reduce:transition-none hover:bg-surface-2/70 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary",
                          isActive && "bg-primary/10",
                        )}
                      >
                        <div
                          className={cn(
                            "relative mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-full text-xs font-bold",
                            item.type === "complaint"
                              ? "bg-warn-soft text-warn"
                              : "bg-primary/10 text-primary",
                          )}
                          aria-hidden="true"
                        >
                          {item.type === "complaint" ? (
                            <CircleAlert className="h-5 w-5" />
                          ) : (
                            initials(item.title)
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="truncate text-sm font-semibold text-ink">
                              {item.title}
                            </p>
                            <time
                              className="shrink-0 pt-0.5 text-[11px] text-ink-muted"
                              dateTime={item.activityAt}
                            >
                              {formatTime(item.activityAt)}
                            </time>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide",
                                item.type === "complaint"
                                  ? "bg-warn-soft text-warn"
                                  : "bg-primary/10 text-primary",
                              )}
                            >
                              {item.type}
                            </span>
                            <p className="truncate text-xs text-ink-muted">
                              {item.subtitle}
                            </p>
                            {item.reference && (
                              <span className="truncate font-mono text-[10px] text-ink-muted">
                                · {item.reference}
                              </span>
                            )}
                            {item.type === "complaint" && item.status && (
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[9px] font-semibold",
                                  item.status === "RESOLVED"
                                    ? "bg-primary/10 text-primary"
                                    : "bg-warn-soft text-warn",
                                )}
                              >
                                {complaintStatusLabel(item.status)}
                              </span>
                            )}
                            {item.unreadCount > 0 && (
                              <span
                                aria-label={`${item.unreadCount} unread messages`}
                                className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-ink"
                              >
                                {item.unreadCount > 99
                                  ? "99+"
                                  : item.unreadCount}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 truncate text-xs text-ink-muted">
                            {item.preview}
                          </p>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className="border-t border-hairline px-4 py-2 text-xs text-ink-muted">
            Showing {visibleItems.length}{" "}
            {filter === "messages"
              ? "message threads"
              : filter === "complaints"
                ? "complaint records"
                : "inbox items"}
          </div>
        </aside>

        <section
          className={cn(
            "min-h-0 min-w-0",
            mobileThread ? "flex" : "hidden md:flex",
          )}
          aria-label="Conversation"
        >
          {!selected ? (
            <div className="hidden h-full w-full flex-col items-center justify-center p-8 text-center md:flex">
              <div className="grid h-16 w-16 place-items-center rounded-3xl bg-primary/10 text-primary">
                <MessageCircle className="h-7 w-7" aria-hidden />
              </div>
              <h2 className="mt-5 text-lg font-semibold text-ink">
                Choose a conversation
              </h2>
              <p className="mt-1 max-w-sm text-sm text-ink-muted">
                Open a message or complaint from the inbox to see its full
                history.
              </p>
              {canCompose && (
                <button
                  type="button"
                  onClick={() => setComposeOpen(true)}
                  className="mt-4 inline-flex items-center gap-2 rounded-control border border-hairline px-3 py-2 text-sm font-semibold text-ink hover:bg-surface-2 motion-reduce:transition-none"
                >
                  <MessageSquarePlus className="h-4 w-4" aria-hidden />
                  Start a message
                </button>
              )}
            </div>
          ) : (
            <div className="flex min-h-0 w-full flex-col">
              <header className="flex min-h-[72px] items-center gap-3 border-b border-hairline px-3 py-3 sm:px-5">
                <button
                  type="button"
                  onClick={returnToInbox}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-surface-2 md:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  aria-label="Back to inbox"
                >
                  <ArrowLeft className="h-5 w-5" aria-hidden />
                </button>
                <div
                  className={cn(
                    "grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-bold",
                    selected.kind === "complaint"
                      ? "bg-warn-soft text-warn"
                      : "bg-primary/10 text-primary",
                  )}
                  aria-hidden="true"
                >
                  {selected.kind === "complaint" ? (
                    <CircleAlert className="h-5 w-5" />
                  ) : (
                    initials(selected.title)
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-semibold text-ink sm:text-base">
                    {selected.title}
                  </h2>
                  <p className="truncate text-xs text-ink-muted">
                    {selected.subtitle}
                  </p>
                </div>
                <span
                  className={cn(
                    "hidden rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wide sm:inline-flex",
                    selected.kind === "complaint"
                      ? "bg-warn-soft text-warn"
                      : "bg-primary/10 text-primary",
                  )}
                >
                  {selected.kind}
                </span>
              </header>
              {selected.kind === "complaint" && (
                <div className="border-b border-hairline bg-surface-2/50 px-4 py-3 sm:px-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink">
                      {selected.complaintReference}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-1 text-[10px] font-bold",
                        selected.complaintStatus === "RESOLVED"
                          ? "bg-primary/10 text-primary"
                          : "bg-warn-soft text-warn",
                      )}
                    >
                      {selected.complaintStatus
                        ? complaintStatusLabel(selected.complaintStatus)
                        : "Open"}
                    </span>
                    <span className="text-xs text-ink-muted">
                      Original submission
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                    {selected.complaintDetails}
                  </p>
                </div>
              )}
              <div
                ref={conversationHistoryRef}
                aria-label="Conversation history"
                className="min-h-0 flex-1 overflow-y-auto bg-surface-2/40 px-3 py-4 sm:px-6 sm:py-6"
                aria-live="polite"
                onScroll={(event) => {
                  const element = event.currentTarget;
                  nearBottomRef.current =
                    element.scrollHeight -
                      element.scrollTop -
                      element.clientHeight <
                    80;
                }}
              >
                {selected.kind === "complaint" && selected.complaint ? (
                  <ul className="mx-auto max-w-3xl">
                    <ComplaintCard complaint={selected.complaint} />
                  </ul>
                ) : selected.kind === "message" &&
                  threadMessages.length === 0 ? (
                  <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center">
                    <p className="text-sm font-medium text-ink-muted">
                      This is the beginning of your conversation.
                    </p>
                  </div>
                ) : (
                  <ol className="mx-auto flex max-w-3xl flex-col gap-3">
                    {selected.historyHref && (
                      <li className="py-2 text-center">
                        <Link
                          href={selected.historyHref}
                          scroll={false}
                          className="rounded-full border border-hairline bg-surface px-3 py-1.5 text-xs font-semibold text-primary hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          Load earlier messages
                        </Link>
                      </li>
                    )}
                    {threadMessages.map((message, index) => {
                      const previous = threadMessages[index - 1];
                      const showDate =
                        !previous ||
                        !sameDay(previous.createdAt, message.createdAt);
                      const mine = message.senderId === viewerId;
                      return (
                        <li key={message.id}>
                          {showDate && (
                            <div className="my-3 flex items-center gap-3">
                              <span className="h-px flex-1 bg-hairline" />
                              <time
                                className="rounded-full border border-hairline bg-surface px-3 py-1 text-[10px] font-medium text-ink-muted"
                                dateTime={message.createdAt}
                              >
                                {formatDate(message.createdAt)}
                              </time>
                              <span className="h-px flex-1 bg-hairline" />
                            </div>
                          )}
                          <div
                            className={cn(
                              "flex",
                              mine ? "justify-end" : "justify-start",
                            )}
                          >
                            <article
                              className={cn(
                                "max-w-[88%] rounded-2xl px-3.5 py-2.5 shadow-sm sm:max-w-[75%]",
                                mine
                                  ? "rounded-br-md bg-primary text-primary-ink"
                                  : "rounded-bl-md border border-hairline bg-surface text-ink",
                              )}
                            >
                              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                                {message.body}
                              </p>
                              <time
                                className={cn(
                                  "mt-1 block text-right text-[10px]",
                                  mine
                                    ? "text-primary-ink/75"
                                    : "text-ink-muted",
                                )}
                                dateTime={message.createdAt}
                              >
                                {formatTime(message.createdAt)}
                              </time>
                            </article>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
              {selected.kind === "message" && selected.mayReply ? (
                <form
                  action={threadAction}
                  onSubmit={() => {
                    threadSucceededRef.current = false;
                    setThreadFeedbackState({
                      counterpartId: activeCounterpartId,
                      visible: false,
                    });
                  }}
                  onReset={(event) => {
                    if (!threadSucceededRef.current) event.preventDefault();
                  }}
                  className="border-t border-hairline bg-surface p-3 sm:px-5 sm:py-4"
                >
                  <input
                    type="hidden"
                    name="recipientId"
                    value={selected.counterpartId ?? ""}
                  />
                  <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-hairline bg-surface p-2 focus-within:ring-2 focus-within:ring-primary">
                    <label className="sr-only" htmlFor="thread-message">
                      Write a message
                    </label>
                    <textarea
                      id="thread-message"
                      name="body"
                      rows={1}
                      maxLength={4000}
                      required
                      value={threadDraft}
                      onChange={(event) =>
                        setThreadDraftState({
                          counterpartId: activeCounterpartId,
                          body: event.target.value,
                        })
                      }
                      placeholder="Write a message…"
                      className="max-h-32 min-h-10 flex-1 resize-y bg-transparent px-2 py-2 text-sm text-ink outline-none placeholder:text-ink-muted"
                      onKeyDown={(event) => {
                        if (
                          event.key === "Enter" &&
                          !event.shiftKey &&
                          !event.nativeEvent.isComposing
                        ) {
                          event.preventDefault();
                          event.currentTarget.form?.requestSubmit();
                        }
                      }}
                    />
                    <button
                      type="submit"
                      disabled={threadPending || !threadDraft.trim()}
                      aria-label={
                        threadPending ? "Sending message" : "Send message"
                      }
                      aria-busy={threadPending}
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-ink transition-colors hover:bg-primary/90 motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                  <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-1 pt-1.5">
                    <p
                      role="status"
                      aria-live="polite"
                      className={
                        threadPending
                          ? "text-xs text-ink-muted"
                          : threadFeedbackState.visible &&
                              threadFeedbackState.counterpartId ===
                                selected.counterpartId &&
                              threadState.message
                            ? threadState.ok
                              ? "text-xs text-primary"
                              : "text-xs text-danger"
                            : "text-[10px] text-ink-muted"
                      }
                    >
                      {threadPending
                        ? "Sending…"
                        : threadFeedbackState.visible &&
                            threadFeedbackState.counterpartId ===
                              selected.counterpartId &&
                            threadState.message
                          ? threadState.message
                          : "Enter to send · Shift + Enter for a new line · Never include patient information"}
                    </p>
                    <span className="shrink-0 text-[10px] text-ink-muted">
                      {threadDraft.length}/4000
                    </span>
                  </div>
                </form>
              ) : (
                selected.kind === "message" && (
                  <div className="border-t border-hairline bg-surface px-4 py-4 text-center text-xs text-ink-muted">
                    This account is not currently available for direct messages.
                  </div>
                )
              )}
            </div>
          )}
        </section>
      </div>

      {canCompose && !mobileThread && (
        <button
          ref={composeFloatingButtonRef}
          type="button"
          onClick={() => setComposeOpen(true)}
          aria-label="Start a new conversation"
          title="Start a new conversation"
          className="fixed bottom-[5.5rem] right-4 z-30 grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-ink shadow-lift transition-transform hover:scale-105 motion-reduce:transition-none sm:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <MessageSquarePlus className="h-6 w-6" aria-hidden />
        </button>
      )}

      {composeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setComposeOpen(false);
          }}
        >
          <section
            ref={composeDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="compose-title"
            aria-describedby="compose-description"
            onKeyDown={handleDialogKeyDown}
            className="max-h-[calc(100dvh-1rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-card border border-hairline bg-surface p-5 shadow-lift sm:max-h-[calc(100dvh-2rem)] sm:rounded-card"
            style={{
              paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))",
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="compose-title"
                  className="text-lg font-semibold text-ink"
                >
                  New conversation
                </h2>
                <p
                  id="compose-description"
                  className="mt-1 text-sm text-ink-muted"
                >
                  Start a private conversation with a GHS colleague. Never
                  include patient information.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close compose dialog"
                onClick={() => setComposeOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-full text-ink-muted hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <form
              action={composeAction}
              onSubmit={() => {
                composeSucceededRef.current = false;
              }}
              onReset={(event) => {
                if (!composeSucceededRef.current) event.preventDefault();
              }}
              className="mt-5 space-y-4"
            >
              <label
                className="block text-sm font-medium text-ink"
                htmlFor="message-recipient"
              >
                To
                <Select
                  id="message-recipient"
                  name="recipientId"
                  required
                  searchable
                  disabled={directory.length === 0}
                  value={composeRecipient}
                  onChange={setComposeRecipient}
                  placeholder="Choose a person"
                  className="mt-1.5"
                  options={directory.map((person) => ({
                    value: person.id,
                    label: person.name,
                    hint: `${ROLE_LABELS[person.role as keyof typeof ROLE_LABELS] ?? person.role}${person.facility ? ` · ${person.facility}` : ""}${person.staffId ? ` · ${person.staffId}` : ""}`,
                  }))}
                />
              </label>
              <label
                className="block text-sm font-medium text-ink"
                htmlFor="new-message"
              >
                Message
                <textarea
                  id="new-message"
                  name="body"
                  required
                  maxLength={4000}
                  rows={5}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Write your message. Never include patient information."
                  className="mt-1.5 w-full rounded-control border border-hairline bg-surface p-3 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
              </label>
              {composeState.message && !composeState.ok && (
                <p role="alert" className="text-sm text-danger">
                  {composeState.message}
                </p>
              )}
              {directory.length === 0 && (
                <p role="status" className="text-sm text-ink-muted">
                  There are no active colleagues in the directory to message
                  right now.
                </p>
              )}
              <div className="flex items-center justify-between">
                <span className="text-xs text-ink-muted">
                  {draft.length}/4000
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setComposeOpen(false)}
                    className="rounded-control px-3 py-2 text-sm font-semibold text-ink-muted hover:bg-surface-2"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      composePending || !composeRecipient || !draft.trim()
                    }
                    className="inline-flex items-center gap-2 rounded-control bg-primary px-4 py-2 text-sm font-semibold text-primary-ink transition-colors hover:bg-primary/90 motion-reduce:transition-none disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" aria-hidden />
                    {composePending ? "Sending…" : "Send"}
                  </button>
                </div>
              </div>
            </form>
          </section>
        </div>
      )}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[60] rounded-control bg-ink px-4 py-3 text-sm font-semibold text-surface shadow-lift"
        >
          {toast}
        </div>
      )}
    </section>
  );
}
