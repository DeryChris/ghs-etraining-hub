import Image from "next/image";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * The Ghana Health Service emblem, in the two tone variants the crest needs: the
 * dark-text artwork on light surfaces, the white-text artwork on the dark theme.
 * The source artwork is raster (973×1091), so both files are pre-rendered at the
 * largest size used on screen and the theme switch happens in CSS — see
 * `.brand-emblem` in globals.css. Rendering both keeps the layout stable: they
 * share one aspect ratio and one absolutely-positioned box.
 *
 * The emblem is never stretched, never recoloured and never redrawn.
 */
const EMBLEM_ASPECT = 320 / 359;

export function BrandMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn("brand-emblem relative inline-block shrink-0 select-none", className)}
      style={{ height: size, width: Math.round(size * EMBLEM_ASPECT) }}
    >
      <Image
        src="/brand/ghs-emblem-light.png"
        alt=""
        fill
        sizes={`${size}px`}
        unoptimized
        className="brand-emblem-light object-contain"
      />
      <Image
        src="/brand/ghs-emblem-dark.png"
        alt=""
        fill
        sizes={`${size}px`}
        unoptimized
        className="brand-emblem-dark object-contain"
      />
    </span>
  );
}

/** Compact wordmark: emblem, system identifier, short interface name. */
export function Wordmark({ size = 36, className, tagline = true }: { size?: number; className?: string; tagline?: boolean }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap", className)}>
      <BrandMark size={size} />
      <span className="flex flex-col leading-none">
        <span className="text-[15px] font-semibold tracking-tight text-ink">{SITE.code}</span>
        {tagline && (
          <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-ink-muted">{SITE.tagline}</span>
        )}
      </span>
    </span>
  );
}

/**
 * The full institutional lockup: the emblem beside a two-tier name, the way a
 * ministry letterhead is set —
 *
 *   GHANA HEALTH SERVICE                                    (the parent body)
 *   Upper West Regional Health Directorate · Training Library (this service)
 *
 * Two lines, not three: three stacked 8.5px lines read as a decorative pattern
 * rather than a name. The parent body is small caps; the service line is the one
 * people actually say out loud, so it is the larger of the two.
 *
 * `compact` collapses it to the system code for narrow chrome (mobile header).
 */
export function BrandLockup({
  size = 40,
  compact = false,
  className,
  tone = "default",
}: {
  size?: number;
  compact?: boolean;
  className?: string;
  /** `nav` renders on the fixed green sidebar, where ink comes from nav tokens. */
  tone?: "default" | "nav";
}) {
  const primary = tone === "nav" ? "text-[var(--nav-ink)]" : "text-ink";
  const muted = tone === "nav" ? "text-[var(--nav-muted)]" : "text-ink-muted";

  if (compact) {
    return (
      <span className={cn("inline-flex items-center gap-2.5", className)}>
        <BrandMark size={size} />
        <span className="flex min-w-0 flex-col leading-none">
          <span className={cn("truncate text-[13px] font-semibold tracking-tight", primary)}>{SITE.code}</span>
          <span className={cn("mt-1 text-[9px] font-semibold uppercase tracking-[0.18em]", muted)}>{SITE.tagline}</span>
        </span>
      </span>
    );
  }

  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <BrandMark size={size} />
      <span className="flex min-w-0 flex-col gap-1 leading-none">
        <span className={cn("text-[9px] font-semibold uppercase tracking-[0.18em]", muted)}>{SITE.institution}</span>
        <span className={cn("truncate text-[13px] font-semibold leading-tight tracking-[-0.005em]", primary)}>
          {SITE.authority} <span className={muted}>·</span> {SITE.tagline}
        </span>
      </span>
    </span>
  );
}
