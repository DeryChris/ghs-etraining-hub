import { BookOpenCheck } from "lucide-react";

/**
 * What each figure on the section actually counts.
 *
 * Every number on Insights is a decision somebody might act on, and the same word
 * can mean two things: an "open" is a material being looked at, not a person
 * learning anything; a download is a file leaving the library, not a reading; an
 * attendee count is what a register said, not a list of names. Writing the
 * definitions next to the figures is cheaper than correcting a wrong conclusion
 * in a meeting, and it is the only way "never present an open as completion" can
 * survive contact with a screenshot.
 *
 * A `<details>` because the definitions are reference, not headline: present for
 * whoever wants them, out of the way of the figures for everyone else.
 */
export interface MetricDefinition {
  term: string;
  definition: string;
}

export function MetricDefinitions({
  title = "How these numbers are counted",
  items,
  note,
}: {
  title?: string;
  items: MetricDefinition[];
  note?: string;
}) {
  return (
    <details className="rounded-card border border-hairline bg-surface-2 p-5">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-bold text-ink">
        <BookOpenCheck className="h-4 w-4 text-primary" aria-hidden />
        {title}
      </summary>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.term}>
            <dt className="text-sm font-semibold text-ink">{item.term}</dt>
            <dd className="mt-0.5 text-sm leading-relaxed text-ink-muted">{item.definition}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="mt-4 border-t border-hairline/60 pt-3 text-xs leading-relaxed text-ink-muted">{note}</p>}
    </details>
  );
}
