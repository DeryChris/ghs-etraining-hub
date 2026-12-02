"use client";

import { motion } from "framer-motion";
import {
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import { NAV_ICONS } from "@/components/layout/nav-icons";
import { NavLinkPending } from "@/components/layout/nav-link-pending";
import { SidebarFlagLine } from "@/components/layout/sidebar-art";
import type { ShellUser } from "@/components/layout/types";
import { STAFF_ROLE_LABELS } from "@/lib/labels";
import { staffRoleOf } from "@/lib/rbac/capabilities";
import { isActiveHref, navFor, type NavCount } from "@/lib/nav";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export interface SidebarCounts {
  messages: number;
  notifications: number;
  reviews: number;
}

interface SidebarProps {
  user: ShellUser;
  counts: SidebarCounts;
  /** Desktop rail: icons only, labels hidden. Ignored in the mobile drawer. */
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  onClose?: () => void;
}

/**
 * The signed-in menu, on GHS green.
 *
 * The saturated green is fixed rather than themed (see `.nav-surface` in
 * globals.css), so the official crest and the navigation keep their identity in
 * both themes. A Ghana-flag gold highlight with deep ink marks the active route;
 * the decorative weave and seal remain subtle and hidden from assistive tech.
 */
export function Sidebar({ user, counts, collapsed = false, onToggleCollapse, onNavigate, onClose }: SidebarProps) {
  const pathname = usePathname();
  const indicatorId = `${useId()}-sidebar-indicator`;
  const groups = navFor(user.role, { unitHead: user.unitHead });

  return (
    <div className="nav-surface relative flex h-full flex-col overflow-hidden">

      <div className={cn("relative z-10 flex h-16 items-center gap-2", collapsed ? "justify-center px-2" : "justify-between px-5")}>
        {/*
         * Collapsed, the toggle stands where the crest was: the rail has room for
         * one thing at the top, and the way back to the full menu is worth more to
         * somebody who has just narrowed it than a mark they already recognise.
         */}
        {collapsed && onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand the menu"
            aria-expanded={false}
            title="Expand the menu"
            className="mx-auto hidden h-11 w-11 items-center justify-center rounded-control bg-[var(--nav-wash)] text-[var(--nav-ink)] transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--nav-active)] md:inline-flex"
          >
            <PanelLeftOpen className="h-5 w-5" aria-hidden />
          </button>
        ) : (
          <Link
            href="/dashboard"
            onClick={onNavigate}
            className="flex items-center gap-2.5 rounded-control focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[color:var(--nav-active)]"
            aria-label={`${SITE.name} dashboard`}
          >
            <BrandMark size={34} />
            <span className="flex min-w-0 flex-col leading-none">
              <span className="text-[15px] font-extrabold tracking-tight text-[var(--nav-ink)]">{SITE.code}</span>
              <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-[var(--nav-muted)]">
                {SITE.tagline}
              </span>
            </span>
          </Link>
        )}
        {!collapsed && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse the menu"
            aria-expanded
            title="Collapse the menu"
            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-control text-[var(--nav-muted)] transition-colors hover:bg-[var(--nav-wash)] hover:text-[var(--nav-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--nav-active)] md:inline-flex"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden />
          </button>
        )}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="inline-flex h-11 w-11 items-center justify-center rounded-control text-[var(--nav-ink)] hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--nav-active)]"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        )}
      </div>

      <div className="relative z-10 px-5">
        <SidebarFlagLine />
      </div>

      <nav
        aria-label="Primary"
        className={cn(
          /*
           * `min-h-0` is load-bearing: a flex child refuses to shrink below its
           * content, so without it the menu pushed the account block past the
           * bottom of a 768px-tall window and the sidebar clipped instead of
           * scrolling.
           */
          "nav-scroll relative z-10 min-h-0 flex-1 space-y-6 overflow-y-auto py-6",
          collapsed ? "nav-scroll-rail px-0" : "px-3",
        )}
      >
        {groups.map((group) => (
          <div key={group.id} className="space-y-1">
            <p
              id={`nav-section-${group.id}`}
              className={cn(
                "px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/50",
                collapsed && "sr-only",
              )}
            >
              {group.label}
            </p>
            <ul aria-labelledby={`nav-section-${group.id}`} className="space-y-1">
              {group.items.map((item) => {
                const active = isActiveHref(pathname, item.href);
                const count = item.count ? counts[item.count as NavCount] : 0;
                const Icon = NAV_ICONS[item.icon];
                return (
                  <li key={item.href}>
                    {/*
                     * No prefetch. In the App Router a prefetched dynamic route
                     * still renders on the server, and this menu puts a dozen of
                     * them in the viewport at once — a dozen renders, each with a
                     * session lookup and its own queries, competing with the tab
                     * the visitor actually asked for. Navigation is fast enough
                     * without it; the pool is not fast enough with it.
                     */}
                    <Link
                      href={item.href}
                      prefetch={false}
                      onClick={onNavigate}
                      title={item.hint}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        /* The rail centres with `place-items-center` on a fixed
                           44px box rather than with flex alignment: a grid centres
                           its single in-flow child on both axes, so nothing else in
                           the link — a badge, a spinner, a screen-reader label — can
                           drag the glyph off centre. */
                        "group relative rounded-control text-sm font-semibold transition-colors duration-fast focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--nav-active)]",
                        collapsed
                          ? "mx-auto grid h-11 w-11 place-items-center"
                          : "flex min-h-11 items-center gap-3 px-3",
                        active
                          ? "text-white"
                          : "text-[var(--nav-muted)] hover:bg-white/10 hover:text-[var(--nav-ink)]",
                      )}
                    >
                      {/*
                        * The selected destination is a quiet wash with the flag
                        * gold as a rule at its edge. It used to be a solid gold
                        * slab: the brightest thing in the frame, competing with
                        * the page the visitor had just asked for.
                        */}
                      {active && (
                        <motion.span
                          layoutId={indicatorId}
                          aria-hidden
                          className="absolute inset-0 rounded-control bg-white/12 ring-1 ring-inset ring-white/15"
                          transition={{ type: "spring", stiffness: 480, damping: 40 }}
                        />
                      )}
                      {active && !collapsed && (
                        <span
                          aria-hidden
                          className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-[var(--nav-active)]"
                        />
                      )}
                      <Icon
                        className={cn(
                          "relative h-[18px] w-[18px] shrink-0 transition-transform duration-fast",
                          active && "text-[var(--nav-active)]",
                          /* The nudge belongs to the expanded list; in the rail it
                             would shift an otherwise centred icon by 2px. */
                          !active && !collapsed && "group-hover:translate-x-0.5",
                        )}
                        aria-hidden
                      />
                      <span className={cn("relative flex-1", collapsed && "sr-only")}>{item.label}</span>
                      <NavLinkPending />
                      {count > 0 &&
                        (collapsed ? (
                          // In the rail there is no room for a number: the dot says
                          // "something is waiting here", the label below says how much.
                          <>
                            <span
                              aria-hidden
                              className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--nav-active)]"
                            />
                            <span className="sr-only">
                              {count} {item.count === "reviews" ? "waiting for review" : "unread"}
                            </span>
                          </>
                        ) : (
                          <span
                            className={cn(
                              "relative rounded-[var(--radius-pill)] px-2 py-0.5 text-[11px] font-bold",
                              active
                                ? "bg-black/10 text-[var(--nav-active-ink)]"
                                : "bg-[var(--nav-active)] text-[var(--nav-active-ink)]",
                            )}
                            aria-label={`${count} ${item.count === "reviews" ? "waiting for review" : "unread"}`}
                          >
                            {count > 99 ? "99+" : count}
                          </span>
                        ))}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn("nav-divider relative z-10 border-t", collapsed ? "p-2" : "p-4")}>
        <div
          className={cn(
            "nav-wash rounded-control",
            collapsed ? "mx-auto grid h-11 w-11 place-items-center" : "flex items-center gap-3 p-3",
          )}
        >
          <BrandMark size={32} />
          <div className={cn("min-w-0", collapsed && "sr-only")}>
            <p className="truncate text-sm font-semibold text-[var(--nav-ink)]">{user.name}</p>
            <p className="truncate text-xs text-[var(--nav-muted)]">
              {STAFF_ROLE_LABELS[staffRoleOf({ role: user.role, unitHead: user.unitHead })]} · {user.staffId}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
