import { cn } from "@/lib/utils";

/**
 * A section title.
 *
 * Small gold eyebrow, serif headline, one-line brief. The eyebrow is the section's
 * number or a two-word label; it is the only place gold appears as a heading, and
 * it is what makes a long page scan like a magazine contents page rather than a
 * stack of paragraphs.
 */
export function SectionHeading({
  title,
  description,
  eyebrow,
  align = "left",
  className,
}: {
  title: string;
  description?: string;
  /** A short label above the title: "01 — The problem", "Capabilities". */
  eyebrow?: string;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow && (
        <p
          className={cn(
            "t-caption mb-3 flex items-center gap-2 text-accent",
            align === "center" && "justify-center",
          )}
        >
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-gold" />
          {eyebrow}
        </p>
      )}
      <h2 className="t-h2 text-ink">{title}</h2>
      {description && <p className="mt-4 text-[15.5px] leading-relaxed text-ink-muted">{description}</p>}
    </div>
  );
}
