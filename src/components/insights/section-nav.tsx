import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * The sections of Insights, as links rather than client-side tabs.
 *
 * A tab strip that keeps everything mounted would download four sections' worth
 * of charts to show one, and would lose the URL — which is the one thing that
 * makes "look at this figure" mean the same thing to the next person. These are
 * ordinary links: the section is in the address bar, the back button works, and
 * the page can be shared with the period and filters attached.
 */
export const INSIGHTS_SECTIONS = [
  { key: "overview", label: "Overview", hint: "What happened, and what needs attention" },
  { key: "training", label: "Training", hint: "Records, status and completeness" },
  { key: "attendance", label: "Attendance", hint: "Three separate measures of reach" },
  { key: "library", label: "Library", hint: "Opens, downloads and published material" },
] as const;

export type InsightsSection = (typeof INSIGHTS_SECTIONS)[number]["key"];

export function isInsightsSection(value: string | null | undefined): value is InsightsSection {
  return INSIGHTS_SECTIONS.some((section) => section.key === value);
}

export function SectionNav({ section, hrefFor }: { section: InsightsSection; hrefFor: (key: InsightsSection) => string }) {
  return (
    <nav aria-label="Insight sections" className="border-b border-hairline">
      <ul className="-mb-px flex gap-1 overflow-x-auto">
        {INSIGHTS_SECTIONS.map((item) => {
          const active = item.key === section;
          return (
            <li key={item.key} className="shrink-0">
              <Link
                href={hrefFor(item.key)}
                aria-current={active ? "page" : undefined}
                title={item.hint}
                className={cn(
                  "inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-semibold transition-colors duration-fast",
                  active
                    ? "border-primary text-ink"
                    : "border-transparent text-ink-muted hover:border-hairline hover:text-ink",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
