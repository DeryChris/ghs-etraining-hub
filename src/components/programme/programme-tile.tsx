"use client";

import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { AreaTileIcon, FieldTileIcon } from "@/components/ui/field-tile-icon";

/**
 * How a Programme Area or a Programme Field is drawn.
 *
 * Three shapes, one hierarchy:
 *
 *  · `ProgrammeIndexRow` — the catalogue row. A mono code, the name, the counts
 *    as figures, a rule between rows. This is what the landing page and any
 *    index surface uses, because ten areas are a list, not a gallery.
 *  · `ProgrammeFieldTile` — a card for the grid surfaces that still need one
 *    (`/programmes`, the reading library, a staff dashboard).
 *  · `ProgrammeAreaTile` — the same card, one level down.
 *
 * They share a rule that matters more than any of them: the code is the identity
 * and it is set in mono, the counts are figures and they are set in mono, and the
 * only colour in the card is the ink of the glyph. The previous version hashed
 * each code to one of ten vivid gradients and washed the card in it, which made a
 * directory of ten programmes look like a mood board and told the reader nothing.
 */

interface IndexRowProps {
  code: string;
  name: string;
  description?: string | null;
  href: string;
  /** `N fields · N files · N sessions`, already pluralised by the caller. */
  figures: string;
  /** What the row does, printed at the far right on wide screens. */
  cta: string;
  icon: React.ReactNode;
}

export function ProgrammeIndexRow({ code, name, description, href, figures, cta, icon }: IndexRowProps) {
  return (
    <div className="group relative flex items-start gap-5 border-b border-hairline-soft px-2 py-5 transition-colors duration-fast hover:bg-surface-2 focus-within:bg-surface-2">
      {/* One link, painted over the row: the whole row is the target. */}
      <Link href={href} aria-label={`Open ${name}`} className="absolute inset-0 z-10 rounded-chip focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary" />

      <span className="mt-0.5 hidden shrink-0 sm:block">{icon}</span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
          <span className="t-mono rounded-chip border border-hairline bg-surface px-1.5 py-0.5 text-[11.5px] font-semibold text-[var(--accent-strong)]">
            {code}
          </span>
          <h3 className="text-[16.5px] font-semibold leading-snug text-ink transition-colors duration-fast group-hover:text-primary">
            {name}
          </h3>
        </div>
        {description && (
          <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-relaxed text-ink-muted">{description}</p>
        )}
        <span className="t-mono mt-2 block text-[11.5px] text-ink-subtle sm:hidden">{figures}</span>
      </div>

      <div className="hidden shrink-0 flex-col items-end gap-1 pt-1 text-right sm:flex">
        <span className="t-mono text-[12px] text-ink-subtle">{figures}</span>
        <span className="hidden items-center gap-1 text-[12.5px] font-semibold text-primary sm:inline-flex">
          {cta}
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </span>
      </div>
    </div>
  );
}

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
  return (
    <div
      className={`group relative flex h-full flex-col rounded-card border border-hairline bg-surface p-5 transition-colors duration-fast hover:border-primary focus-within:border-primary ${className}`}
    >
      {/*
       * The whole card is the link, not just the words in it. A tile that only
       * responds where the title happens to be is a target the size of a
       * sentence; people aim at the card.
       *
       * The overlay sits *above* the content (z-10), which is the only way to be
       * sure: painted underneath, every static paragraph and heading in the card
       * swallows the click and only the padding around them worked.
       */}
      <Link
        href={href}
        aria-label={`Open ${name}`}
        className="absolute inset-0 z-10 rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      />

      <div className="flex items-start justify-between gap-3">
        {icon}
        <span className="t-mono rounded-chip border border-hairline bg-surface-2 px-1.5 py-0.5 text-[11.5px] font-semibold text-[var(--accent-strong)]">
          {code}
        </span>
      </div>

      <h3 className="mt-4 text-[16px] font-semibold leading-snug text-ink transition-colors duration-fast group-hover:text-primary">
        {name}
      </h3>

      {description && <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-relaxed text-ink-muted">{description}</p>}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-hairline-soft pt-4">
        <span className="t-mono text-[12px] text-ink-subtle">{meta}</span>
        <span aria-hidden className="pointer-events-none inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary">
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
      icon={<FieldTileIcon code={field.code} size={40} />}
      meta={
        <>
          {field.areaCount} {field.areaCount === 1 ? "Programme Field" : "Programme Fields"} ·{" "}
          {field.fileCount} {field.fileCount === 1 ? "file" : "files"}
          {typeof field.trainingCount === "number" ? (
            <> · {field.trainingCount} {field.trainingCount === 1 ? "Training Session record" : "Training Session records"}</>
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
      icon={<AreaTileIcon code={area.code} name={area.name} size={40} />}
      meta={meta}
      cta="Open Programme Field"
    />
  );
}
