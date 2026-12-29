import { cn } from "@/lib/utils";

/**
 * A section title, set the way a printed institutional report sets one: a short
 * ochre rule, the title in Source Serif 4, and the standing paragraph beneath in
 * the UI face. The rule is the only ornament, and it does a job — it marks where
 * a new part of the document begins without a card around it.
 */
export function SectionHeading({
  title,
  description,
  align = "left",
  rule = true,
  className,
}: {
  title: string;
  description?: string;
  align?: "left" | "center";
  /** The short rule above the title. Off where the section already has one. */
  rule?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {rule && (
        <span
          aria-hidden
          className={cn("mb-5 block h-0.5 w-10 bg-accent", align === "center" && "mx-auto")}
        />
      )}
      <h2 className="t-h2 text-ink">{title}</h2>
      {description && (
        <p className="mt-4 text-[15.5px] leading-relaxed text-ink-muted">{description}</p>
      )}
    </div>
  );
}
