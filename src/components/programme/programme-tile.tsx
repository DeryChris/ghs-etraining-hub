"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { AreaTileIcon, FieldTileIcon } from "@/components/ui/field-tile-icon";
import { fieldTint } from "@/lib/fields";

/**
 * How a Programme Area or a Programme Field is drawn.
 *
 * One card, two levels. The card carries the subject's own hue — the tinted
 * glyph square, the code chip, the hairline on hover — and nothing else is
 * coloured, so ten areas on a page read as ten distinct things rather than as a
 * wall of identical boxes. The hue comes from the code, never from position, so
 * a field keeps its colour on every screen.
 *
 * Counts are set in mono: they are figures, and they should line up.
 */

interface TileChromeProps {
  code: string;
  name: string;
  description?: string | null;
  href: string;
  icon: React.ReactNode;
  /** The line under the title: counts, progress, a prompt to open it. */
  meta: React.ReactNode;
  /**
   * The affordance under the meta line. Decorative: the whole card is already a
   * link, so this is drawn like a link and is not one — two links to the same
   * place would be two tab stops for one destination.
   */
  cta: React.ReactNode;
  className?: string;
}

function Tile({ code, name, description, href, icon, meta, cta, className = "" }: TileChromeProps) {
  const tint = fieldTint(code);

  return (
    <div
      className={`group relative flex h-full flex-col rounded-card border border-hairline bg-surface p-5 shadow-panel transition-[transform,border-color,box-shadow] duration-base ease-out-quint hover:-translate-y-1 hover:shadow-lift ${className}`}
      data-hue={tint.index}
    >
      {/* The hue, as a hairline across the top of the card. */}
      <span
        aria-hidden
        className="absolute inset-x-5 top-0 h-[3px] rounded-b-[3px] opacity-70 transition-opacity duration-fast group-hover:opacity-100"
        style={{ backgroundColor: tint.hue }}
      />

      {/*
       * The whole card is the link, not just the words in it. Painted above the
       * content (z-10) because a static heading or paragraph underneath would
       * swallow the click everywhere except the padding.
       */}
      <Link
        href={href}
        aria-label={`Open ${name}`}
        className="absolute inset-0 z-10 rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      />

      <div className="flex items-start justify-between gap-3">
        {icon}
        <span
          className="t-mono rounded-chip px-2 py-1 text-[11px] font-semibold"
          style={{ backgroundColor: tint.tint, color: tint.hue }}
        >
          {code}
        </span>
      </div>

      <h3 className="mt-4 text-[17px] font-bold leading-snug text-ink transition-colors duration-fast group-hover:text-primary">
        {name}
      </h3>

      {description && <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-relaxed text-ink-muted">{description}</p>}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-hairline-soft pt-4">
        <span className="t-mono text-[11.5px] text-ink-subtle">{meta}</span>
        <span
          aria-hidden
          className="pointer-events-none inline-flex items-center gap-1 text-[12.5px] font-bold"
          style={{ color: tint.hue }}
        >
          {cta}
        </span>
      </div>
    </div>
  );
}

export function ProgrammeFieldTile({
  field,
  href,
}: {
  field: {
    id: string;
    code: string;
    name: string;
    description?: string | null;
    areaCount: number;
    fileCount: number;
    trainingCount?: number;
  };
  /** Where the tile goes: the library (signed in) or the public list. */
  href: string;
}) {
  return (
    <Tile
      code={field.code}
      name={field.name}
      description={field.description}
      href={href}
      icon={<FieldTileIcon code={field.code} size={46} />}
      meta={
        <>
          {field.areaCount} {field.areaCount === 1 ? "Programme Field" : "Programme Fields"} ·{" "}
          {field.fileCount} {field.fileCount === 1 ? "file" : "files"}
          {typeof field.trainingCount === "number" ? (
            <>
              {" "}
              · {field.trainingCount} {field.trainingCount === 1 ? "Training Session record" : "Training Session records"}
            </>
          ) : null}
        </>
      }
      cta={
        <>
          {href.startsWith("/trainings")
            ? "See Training records"
            : href.startsWith("/programmes")
              ? "View Programme Area"
              : "Open Programme Area"}
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </>
      }
    />
  );
}

export function ProgrammeAreaTile({
  area,
  href,
  meta,
}: {
  area: { id: string; code: string; name: string; description?: string | null };
  href: string;
  /** Whatever the page knows about this area: how many trainings and materials. */
  meta: React.ReactNode;
}) {
  return (
    <Tile
      code={area.code}
      name={area.name}
      description={area.description}
      href={href}
      icon={<AreaTileIcon code={area.code} name={area.name} size={44} />}
      meta={meta}
      cta="Open Programme Field"
    />
  );
}
