import Link from "next/link";
import { ArrowRight, Bell, BookOpen, Sparkles } from "lucide-react";
import { ProgrammeFieldTile } from "@/components/programme/programme-tile";
import { ListEmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { addressOf, notificationTypeLabel, STAFF_ROLE_LABELS } from "@/lib/labels";
import { firstNameOf } from "@/lib/names";
import { fieldHref, safeAppLink } from "@/lib/links";
import { withinOr } from "@/lib/server/deadline";
import { listFields } from "@/lib/server/learning-queries";
import { listUnreadNotifications } from "@/lib/server/notification-queries";
import { staffRoleOf } from "@/lib/rbac/capabilities";
import type { Session } from "@/lib/server/session";

/**
 * What a member of staff lands on.
 *
 * It answers the two questions people arrive with: what was I reading (the hero
 * names it and offers it back), and what did I read (the record, folded into the
 * page rather than kept on a tab — ADR-0027). Everything here links to material
 * or a training. No chart: charts belong to the people who run programmes.
 */
export function greetingFor(now: Date): string {
  const hour =
    Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Accra",
        hour: "numeric",
        hour12: false,
      }).format(now),
    ) % 24;
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}


export async function StaffHome({ session }: { session: Session }) {
  const now = new Date();

  /*
   * None of these is the page. A slow reading record must not take the greeting
   * down with it, so each has a deadline and an honest empty result.
   */
  /* Unread only: Announcements is the panel that asks for something, and a notice
   * already read has been answered. The full history is one link down. */
  const [announcements, fields] = await Promise.all([
    withinOr("dashboard.notices", listUnreadNotifications(session, 4), []),
    withinOr("dashboard.fields", listFields(session), []),
  ]);

  return (
    <div className="space-y-10">
      {/* Hero */}
      <section aria-labelledby="home-title" className="surface-card hero-glow relative overflow-hidden p-6 sm:p-9">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-4">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              {formatDate(now)}
            </p>
            <h1
              id="home-title"
              className="text-balance text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-4xl"
            >
              {greetingFor(now)}, {firstNameOf(session.name)}.
            </h1>
            <p className="mt-2 text-sm font-semibold text-ink-muted">
              {addressOf(session.grade, STAFF_ROLE_LABELS[staffRoleOf({ role: session.role, unitHead: session.unitHead })])}
              {session.staffId ? ` · ${session.staffId}` : ""}
            </p>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-ink-muted">
              Every training GHS held for your Programme Areas and Programme Fields is on record here — what it
              covered, who ran it, and the slides, attendance sheet and report that came with it.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/trainings"
                className={buttonClass({ className: "h-12 rounded-[var(--radius-pill)] px-6" })}
              >
                <BookOpen className="h-4 w-4" aria-hidden />
                See the trainings
              </Link>
              <Link
                href="/catalogue"
                className={buttonClass({
                  variant: "secondary",
                  className: "h-12 rounded-[var(--radius-pill)] px-6",
                })}
              >
                Browse by programme
              </Link>
            </div>
          </div>

        </div>
      </section>

      {/* Announcements */}
      <div className="grid gap-8">
        <aside aria-labelledby="announcements-heading" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 id="announcements-heading" className="text-xl font-extrabold tracking-tight text-ink">
              Announcements
            </h2>
            <Bell className="h-4 w-4 text-ink-muted" aria-hidden />
          </div>
          {announcements.length === 0 ? (
            <ListEmptyState
              title="You are up to date"
              description="No unread notices. Everything sent to your staff account has been read — the full history is under All notifications."
            />
          ) : (
            <ul className="space-y-3">
              {announcements.map((notice) => {
                const link = safeAppLink(notice.linkUrl);
                return (
                  <li
                    key={notice.id}
                    className="surface-card group relative p-4 transition-colors focus-within:border-primary/50 hover:border-primary/40"
                  >
                    {link && (
                      <Link
                        href={link}
                        aria-label={`Open: ${notice.title}`}
                        className="absolute inset-0 z-10 rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      />
                    )}
                    <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                      <span className="h-2 w-2 rounded-full bg-primary" aria-hidden />
                      <span className="sr-only">Unread:</span>
                      {notificationTypeLabel(notice.type)}
                    </p>
                    <p className="mt-1.5 font-semibold leading-snug text-ink">{notice.title}</p>
                    <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-ink-muted">{notice.body}</p>
                    {link && (
                      <span aria-hidden className="pointer-events-none mt-3 inline-flex text-sm font-semibold text-primary group-hover:underline">
                        Open
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <Link
            href="/notifications"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            All notifications
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </aside>
      </div>

      {/* Explore */}
      {fields.length > 0 && (
        <section aria-labelledby="explore-heading" className="space-y-4">
          <div>
            <h2 id="explore-heading" className="text-xl font-extrabold tracking-tight text-ink">
              Explore the library
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Browse Programme Areas and the Programme Fields within each one.
            </p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {fields.slice(0, 6).map((field) => (
              <li key={field.id}>
                <ProgrammeFieldTile field={field} href={fieldHref(field.code)} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
