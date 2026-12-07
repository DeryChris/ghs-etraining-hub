"use client";

import { useState } from "react";
import { ChevronDown, History, Users } from "lucide-react";

/**
 * A section that folds away.
 *
 * Attendance and Activity are long and mostly read after the fact: somebody who
 * came to look at the roster does not want the history under it, and somebody
 * reading the history does not need forty names above it. Folding is a button in
 * the section's own heading, open by default, so nothing is hidden from a reader
 * who did not ask — the collapsed state says what is inside so they can decide.
 *
 * The heading is a real `h2` around the button rather than a button around an
 * `h2`: a button may only contain phrasing content, and screen-reader navigation
 * still finds the section either way.
 */
/**
 * The glyphs are named, not passed in.
 *
 * A React component cannot cross from a server component to a client one — a
 * function is not serialisable — and this file is the client side of that
 * boundary. Naming the icon and looking it up here is what makes `<CollapsibleCard
 * icon="users">` legal from `page.tsx`; passing `icon={Users}` compiles, passes
 * every gate, and then throws when the page is rendered.
 */
const ICONS = {
  users: Users,
  history: History,
} as const;

export function CollapsibleCard({
  anchorId,
  title,
  summary,
  icon,
  defaultOpen = true,
  children,
}: {
  /** The id the section tab bar jumps to. */
  anchorId: string;
  title: string;
  /** What is inside, shown on the closed and open heading alike. */
  summary?: string;
  icon: keyof typeof ICONS;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const Icon = ICONS[icon];
  const [open, setOpen] = useState(defaultOpen);
  const headingId = `${anchorId}-heading`;
  const panelId = `${anchorId}-panel`;

  return (
    <section
      id={anchorId}
      aria-labelledby={headingId}
      className="scroll-mt-40 rounded-card border border-hairline bg-surface shadow-panel"
    >
      <h2 id={headingId} className="text-base">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex w-full items-start justify-between gap-3 rounded-card p-5 text-left hover:bg-surface-2/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:p-6"
        >
          <span className="min-w-0">
            <span className="flex items-center gap-2 text-base font-bold text-ink">
              <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              {title}
            </span>
            {summary && <span className="mt-1 block text-sm leading-relaxed text-ink-muted">{summary}</span>}
          </span>
          <span className="flex shrink-0 items-center gap-1.5 pt-0.5 text-xs font-semibold text-ink-muted">
            <span className="hidden sm:inline">{open ? "Hide" : "Show"}</span>
            <ChevronDown
              className={`h-4 w-4 motion-safe:transition-transform ${open ? "rotate-180" : ""}`}
              aria-hidden
            />
          </span>
        </button>
      </h2>

      <div
        id={panelId}
        hidden={!open}
        className="border-t border-hairline px-5 pb-5 pt-4 sm:px-6 sm:pb-6"
      >
        {children}
      </div>
    </section>
  );
}
