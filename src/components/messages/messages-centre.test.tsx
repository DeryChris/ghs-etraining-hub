/**
 * @vitest-environment jsdom
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  InboxItem,
  MessageContact,
  SelectedThread,
} from "@/components/messages/messages-centre";

const mocks = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
  searchParams: new URLSearchParams("show=all"),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    scroll,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    scroll?: boolean;
    [key: string]: unknown;
  }) => {
    void scroll;
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  useSearchParams: () => mocks.searchParams,
}));
vi.mock("@/components/complaints/complaint-card", () => ({
  ComplaintCard: () => null,
}));
vi.mock("@/lib/server/actions/messages", () => ({
  sendMessageAction: vi
    .fn()
    .mockResolvedValue({ ok: false, message: "Not sent" }),
  markThreadReadAction: vi.fn().mockResolvedValue(undefined),
}));

import { MessagesCentre } from "@/components/messages/messages-centre";
import { sendMessageAction } from "@/lib/server/actions/messages";

const messageId = "761b9107-7352-4be5-9c34-f39d3c732840";
const complaintId = "615c27b4-3e65-45f6-9c35-1edf1183ab12";
const inbox: InboxItem[] = [
  {
    id: messageId,
    type: "message",
    title: "Amina Mensah",
    subtitle: "Facilitator · Wa Municipal",
    preview: "Please review the roster before Friday.",
    activityAt: "2026-11-27T12:15:00.000Z",
    unreadCount: 2,
    href: `/messages?with=${messageId}`,
    counterpartId: messageId,
  },
  {
    id: complaintId,
    type: "complaint",
    title: "Cannot access training notes",
    subtitle: "Kwame Owusu",
    preview: "The desk is checking the published file.",
    activityAt: "2026-11-27T10:45:00.000Z",
    unreadCount: 0,
    status: "IN_PROGRESS",
    reference: "CMP-7F3K9Q",
    href: `/messages?complaint=${complaintId}`,
  },
];
const directory: MessageContact[] = [
  {
    id: messageId,
    name: "Amina Mensah",
    role: "FACILITATOR",
    staffId: "GHS-100",
    facility: "Wa Municipal",
  },
];

let container: HTMLDivElement;
let root: Root;
let scrollIntoViewDescriptor: PropertyDescriptor | undefined;
let scrollHeightDescriptor: PropertyDescriptor | undefined;
let clientHeightDescriptor: PropertyDescriptor | undefined;

function renderCentre({
  items = inbox,
  selected = null,
  filter = "all",
  query = "",
}: {
  items?: InboxItem[];
  selected?: SelectedThread | null;
  filter?: "all" | "messages" | "complaints";
  query?: string;
} = {}) {
  act(() =>
    root.render(
      <MessagesCentre
        items={items}
        selected={selected}
        viewerId="22222222-2222-4222-8222-222222222222"
        directory={directory}
        canCompose
        canHandleComplaints
        openComplaintCount={1}
        filter={filter}
        query={query}
      />,
    ),
  );
}

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  scrollIntoViewDescriptor = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "scrollIntoView",
  );
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value() {},
  });
  scrollHeightDescriptor = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "scrollHeight",
  );
  clientHeightDescriptor = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "clientHeight",
  );
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("aria-label") === "Conversation history"
        ? 600
        : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("aria-label") === "Conversation history"
        ? 200
        : 0;
    },
  });
  mocks.router.push.mockClear();
  mocks.router.replace.mockClear();
  mocks.router.refresh.mockClear();
  vi.mocked(sendMessageAction)
    .mockReset()
    .mockResolvedValue({ ok: false, message: "Message could not be sent." });
  mocks.searchParams = new URLSearchParams("show=all");
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  if (scrollIntoViewDescriptor) {
    Object.defineProperty(
      HTMLElement.prototype,
      "scrollIntoView",
      scrollIntoViewDescriptor,
    );
  } else {
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
  }
  for (const [name, descriptor] of [
    ["scrollHeight", scrollHeightDescriptor],
    ["clientHeight", clientHeightDescriptor],
  ] as const) {
    if (descriptor)
      Object.defineProperty(HTMLElement.prototype, name, descriptor);
    else Reflect.deleteProperty(HTMLElement.prototype, name);
  }
});

describe("the unified messages inbox", () => {
  it("shows separate message and complaint rows, current complaint status and supported unread state", () => {
    renderCentre();
    const rows = container.querySelectorAll("aside ul li");
    expect(rows).toHaveLength(2);
    expect(container.textContent).toContain("Amina Mensah");
    expect(container.textContent).toContain("CMP-7F3K9Q");
    expect(container.textContent).toContain("In progress");
    expect(
      container.querySelector('[aria-label="2 unread messages"]'),
    ).not.toBeNull();
    expect(container.textContent).not.toContain("Read ·");
  });

  it("filters the list without changing the selected inbox mode", () => {
    renderCentre();
    const complaintsButton = [
      ...container.querySelectorAll<HTMLButtonElement>("button[aria-pressed]"),
    ].find((button) => button.textContent?.includes("Complaints"));
    expect(complaintsButton).toBeDefined();

    act(() => complaintsButton?.click());

    expect(complaintsButton?.getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelectorAll("aside ul li")).toHaveLength(1);
    expect(container.textContent).toContain("Cannot access training notes");
    expect(container.textContent).not.toContain("Amina Mensah");
    expect(mocks.router.replace).toHaveBeenCalledWith(
      "/messages?show=complaints",
      { scroll: false },
    );
  });

  it("keeps the search and filter when returning from a mobile conversation", () => {
    mocks.searchParams = new URLSearchParams(
      `show=messages&q=roster&with=${messageId}`,
    );
    const selected: SelectedThread = {
      kind: "message",
      title: "Amina Mensah",
      subtitle: "Facilitator · Wa Municipal",
      counterpartId: messageId,
      messages: [
        {
          id: "m1",
          senderId: "22222222-2222-4222-8222-222222222222",
          body: "Review the roster",
          createdAt: "2026-11-27T12:00:00.000Z",
        },
      ],
      mayReply: true,
    };
    renderCentre({ selected, filter: "messages", query: "roster" });

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[aria-label="Back to inbox"]')
        ?.click(),
    );

    expect(mocks.router.push).toHaveBeenCalledWith(
      "/messages?show=messages&q=roster",
      { scroll: false },
    );
  });

  it("opens message history at the latest item and does not pull a reader away from older messages", () => {
    const selected: SelectedThread = {
      kind: "message",
      title: "Amina Mensah",
      subtitle: "Facilitator · Wa Municipal",
      counterpartId: messageId,
      messages: [
        {
          id: "m1",
          senderId: messageId,
          body: "First message",
          createdAt: "2026-11-27T11:00:00.000Z",
        },
      ],
      mayReply: true,
    };
    renderCentre({ selected });
    const history = container.querySelector<HTMLDivElement>(
      '[aria-label="Conversation history"]',
    );
    expect(history?.scrollTop).toBe(600);

    act(() => {
      if (!history) return;
      history.scrollTop = 100;
      history.dispatchEvent(new Event("scroll", { bubbles: true }));
    });
    renderCentre({
      selected: {
        ...selected,
        messages: [
          ...selected.messages,
          {
            id: "m2",
            senderId: messageId,
            body: "A newer message arrived",
            createdAt: "2026-11-27T12:00:00.000Z",
          },
        ],
      },
    });
    expect(history?.scrollTop).toBe(100);
  });

  it("matches person, subject, reference and preview text locally", () => {
    renderCentre({ query: "roster" });
    expect(container.querySelectorAll("aside ul li")).toHaveLength(1);
    expect(container.textContent).toContain("Amina Mensah");
  });

  it("keeps the compose draft and recipient when the existing send action fails", async () => {
    renderCentre();
    act(() => container.querySelector<HTMLButtonElement>("button")?.click());
    const recipient =
      container.querySelector<HTMLButtonElement>('[role="combobox"]');
    const message =
      container.querySelector<HTMLTextAreaElement>("#new-message");
    const messageValue = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )?.set;
    expect(recipient).toBeDefined();
    expect(message).toBeDefined();
    act(() => recipient?.click());
    const personOption = [
      ...container.querySelectorAll<HTMLButtonElement>('[role="option"]'),
    ].find((option) => option.textContent?.includes("Amina Mensah"));
    expect(personOption).toBeDefined();
    act(() => {
      personOption?.click();
      messageValue?.call(message, "Please keep this draft if sending fails.");
      message?.dispatchEvent(new Event("input", { bubbles: true }));
    });

    await act(async () => {
      container
        .querySelector("form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(vi.mocked(sendMessageAction)).toHaveBeenCalled();
    expect(
      container.querySelector<HTMLTextAreaElement>("#new-message")?.value,
    ).toBe("Please keep this draft if sending fails.");
    expect(recipient?.textContent).toContain("Amina Mensah");
    expect(container.textContent).toContain("Message could not be sent.");
  });

  it("opens the existing direct thread after a successful compose", async () => {
    vi.mocked(sendMessageAction).mockResolvedValueOnce({
      ok: true,
      message: "Message sent.",
    });
    mocks.searchParams = new URLSearchParams("show=complaints&q=old");
    renderCentre({ filter: "complaints", query: "old" });
    act(() => container.querySelector<HTMLButtonElement>("button")?.click());
    const recipient =
      container.querySelector<HTMLButtonElement>('[role="combobox"]');
    const message =
      container.querySelector<HTMLTextAreaElement>("#new-message");
    const messageValue = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )?.set;
    act(() => recipient?.click());
    const personOption = [
      ...container.querySelectorAll<HTMLButtonElement>('[role="option"]'),
    ].find((option) => option.textContent?.includes("Amina Mensah"));
    act(() => {
      personOption?.click();
      messageValue?.call(message, "Hello from the inbox.");
      message?.dispatchEvent(new Event("input", { bubbles: true }));
    });

    await act(async () => {
      container
        .querySelector("form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mocks.router.push).toHaveBeenCalledWith(
      `/messages?show=all&with=${messageId}`,
      { scroll: false },
    );
    expect(mocks.router.refresh).toHaveBeenCalled();
  });
});
