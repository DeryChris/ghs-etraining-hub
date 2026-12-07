import { redirect } from "next/navigation";
import { AccountBlocked } from "@/components/layout/account-blocked";
import { DatabaseUnavailable } from "@/components/layout/database-unavailable";
import { AppShell } from "@/components/layout/app-shell";
import { AppearanceSync } from "@/components/settings/appearance-sync";
import { StaffShell } from "@/components/layout/staff-shell";
import { MaintenanceNotice } from "@/components/layout/maintenance-notice";
import { ServiceInterruption } from "@/components/layout/service-interruption";
import { countReviewQueue } from "@/lib/server/authoring-queries";
import { countUnreadMessages } from "@/lib/server/messaging-queries";
import { countUnreadNotifications, listNotifications } from "@/lib/server/notification-queries";
import { connectionErrorCode, databaseTarget } from "@/lib/db-target";
import { within, withinOr } from "@/lib/server/deadline";
import { log } from "@/lib/server/logger";
import { resolveAccount, type AccountState } from "@/lib/server/session";
import { getLiveMaintenanceBanner, getPreferences } from "@/lib/server/settings-queries";

export const dynamic = "force-dynamic";

/**
 * Server-side gate for every signed-in surface. Identity and role are resolved
 * here on the server, so protected HTML is never rendered for anonymous or
 * unprovisioned visitors.
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  /*
   * The shell cannot draw until it knows who is asking, so this one query is on
   * the critical path of every signed-in route. When the database is unreachable
   * it used to sit here indefinitely — the visitor saw the loading skeleton and
   * nothing else. A deadline turns that into an explanation.
   */
  let account: AccountState;
  try {
    account = await within("shell.session", resolveAccount(), 8_000);
  } catch (error) {
    log.error({
      event: "shell.session_unavailable",
      error,
      code: connectionErrorCode(error),
    });
    return (
      <DatabaseUnavailable
        target={databaseTarget(process.env.DATABASE_URL)}
        code={connectionErrorCode(error)}
      />
    );
  }

  if (account.state === "anonymous") redirect("/login");
  if (account.state !== "active")
    return <AccountBlocked state={account.state} />;

  const { session } = account;
  const staff = session.role !== "LEARNER";
  /*
   * Appearance follows the account, not the browser. The row is read on every
   * signed-in page so a choice made on a phone reaches a desktop; a slow read
   * falls back to the defaults rather than holding the page.
   */
  const appearance = await withinOr("shell.preferences", getPreferences(session.id), null, 2_000);
  /*
   * The banner is read before anything is drawn: a CRITICAL one replaces the
   * page for everybody who cannot lift it, and that decision has to be made
   * before the shell renders rather than inside its content.
   */
  const banner = await withinOr("shell.maintenance_banner", getLiveMaintenanceBanner(), null, 1_500);
  /*
   * Badge counts are decoration: the shell must render even if one of them
   * stalls, so each has a deadline and falls back to no badge rather than
   * holding the whole navigation and page behind it.
   */
  const [unreadMessages, unreadNotifications, reviewCount, drawerNotices] = await Promise.all([
    withinOr(
      "shell.unread_messages",
      countUnreadMessages(session.sub),
      0,
      5_000,
    ),
    withinOr(
      "shell.unread_notifications",
      countUnreadNotifications(session),
      0,
      5_000,
    ),
    staff
      ? withinOr("shell.review_queue", countReviewQueue(session), 0, 5_000)
      : Promise.resolve(0),
    // The drawer shows the newest few and links to the tab for the rest; if it
    // cannot be read the bell still opens, with an honest empty state.
    withinOr("shell.drawer_notices", listNotifications(session, 6), [], 5_000),
  ]);

  const props = {
    user: {
      name: session.name,
      role: session.role,
      staffId: session.staffId,
      grade: session.grade,
      unitHead: session.unitHead,
    },
    counts: {
      messages: unreadMessages,
      notifications: unreadNotifications,
      reviews: reviewCount,
    },
    notifications: drawerNotices.map((notice) => ({
      id: notice.id,
      title: notice.title,
      body: notice.body,
      type: notice.type,
      priority: notice.priority,
      linkUrl: notice.linkUrl,
      senderName: notice.senderName,
      publishedAt: notice.publishedAt.toISOString(),
      isRead: notice.isRead,
    })),
  };

  /*
   * Two shells, one gate (ADR‑0027). Staff administer the library and keep the
   * rail; everybody else reads it, and gets the public site's shape — a top bar,
   * five destinations, a bottom bar on a phone — rather than a cut-down console.
   */
  const appearanceSync = appearance ? <AppearanceSync choice={appearance} /> : null;

  /* A service interruption is the whole page, for everybody who cannot lift it. */
  if (banner && banner.level === "CRITICAL" && session.role !== "SYSTEM_ADMIN") {
    return <ServiceInterruption banner={banner} signedIn />;
  }

  const notice = banner ? (
    <MaintenanceNotice banner={banner} adminNote={session.role === "SYSTEM_ADMIN"} />
  ) : null;

  if (!staff) {
    return (
      <>
        {notice}
        {appearanceSync}
        <StaffShell
          user={props.user}
          counts={{ messages: props.counts.messages, notifications: props.counts.notifications }}
          notifications={props.notifications}
        >
          {children}
        </StaffShell>
      </>
    );
  }

  return (
    <>
      {notice}
      {appearanceSync}
      <AppShell {...props}>{children}</AppShell>
    </>
  );
}
