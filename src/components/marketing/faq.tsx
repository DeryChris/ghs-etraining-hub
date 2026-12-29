import { Plus } from "lucide-react";

/**
 * The FAQ, as a reference sheet.
 *
 * Native `<details>`, because a disclosure that needs JavaScript to answer a
 * question about signing in is a bad trade. What changed is the dressing: one
 * hairline-bounded sheet, a ruled line between entries, no rounded card per row,
 * and the marker reduced to a thin plus that turns into a minus on open. A
 * question-and-answer list is a document, and it is set like one.
 */
export function Faq({ items }: { items: { question: string; answer: string }[] }) {
  return (
    <div className="divide-y divide-hairline-soft border-y border-hairline">
      {items.map((item, index) => (
        <details key={item.question} className="group">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-5 text-left transition-colors duration-fast hover:text-primary [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 items-baseline gap-4">
              <span aria-hidden className="t-mono mt-0.5 shrink-0 text-ink-subtle">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="text-[15.5px] font-semibold leading-snug text-ink group-hover:text-primary">
                {item.question}
              </span>
            </span>
            <span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center text-ink-subtle">
              <Plus className="h-4 w-4 transition-transform duration-base ease-out-quint group-open:rotate-45" />
            </span>
          </summary>
          <div className="pb-6 pl-10 pr-9 text-[14.5px] leading-relaxed text-ink-muted">{item.answer}</div>
        </details>
      ))}
    </div>
  );
}
