import { AlertTriangle, Info, OctagonAlert } from "lucide-react";
import { BANNER_LEVEL_LABELS, type BannerLevel } from "@/lib/maintenance-banner";

export interface MaintenanceBannerView {
  message: string;
  level: BannerLevel;
}

const STYLES: Record<
  BannerLevel,
  { strip: string; icon: typeof Info; iconClass: string; pulse: string }
> = {
  INFO: {
    strip: "border-primary/25 bg-primary/[0.07]",
    icon: Info,
    iconClass: "text-primary",
    pulse: "",
  },
  WARNING: {
    strip: "border-warn/45 bg-warn/[0.12]",
    icon: AlertTriangle,
    iconClass: "text-warn",
    // The bar and the glyph pulse, not the sentence: text that fades in and out
    // is unreadable, and the point of the level is to be read.
    pulse: "animate-pulse motion-reduce:animate-none",
  },
  CRITICAL: {
    strip: "border-danger/50 bg-danger/[0.12]",
    icon: OctagonAlert,
    iconClass: "text-danger",
    pulse: "",
  },
};

/**
 * The maintenance banner: the first thing on the page, above the header.
 *
 * It is rendered by the layout rather than inside `<main>`, because a strip
 * inside the content sits under the sticky header and below whatever hero the
 * page opens with. A notice nobody sees until they scroll is not a notice.
 *
 * The level is not decoration:
 *   · INFO     — a sentence, and the page carries on.
 *   · WARNING  — the same sentence with its accent and glyph pulsing
 *                (`prefers-reduced-motion` turns that off), because something
 *                is degraded but still usable.
 *   · CRITICAL — this strip is *all* most people see: the layouts replace the
 *                page with `ServiceInterruption` for everyone who cannot lift it
 *                (see `service-interruption.tsx`).
 */
export function MaintenanceNotice({
  banner,
  adminNote = false,
}: {
  banner: MaintenanceBannerView;
  /** Shown to the people who can clear the notice while the notice is up. */
  adminNote?: boolean;
}) {
  const style = STYLES[banner.level];
  const Icon = style.icon;

  return (
    <div className={`border-b ${style.strip}`} role="status" aria-live="polite" data-level={banner.level}>
      <div className="mx-auto flex w-full max-w-[100rem] items-start gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
        <span className={`mt-0.5 flex items-center gap-2 ${style.pulse}`}>
          <span aria-hidden className={`h-6 w-1 rounded-full ${style.iconClass.replace("text-", "bg-")}`} />
          <Icon className={`h-5 w-5 shrink-0 ${style.iconClass}`} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-ink-muted">
            {BANNER_LEVEL_LABELS[banner.level]}
            {banner.level === "CRITICAL" && <span className="normal-case tracking-normal"> — the library is unavailable</span>}
          </p>
          <p className="mt-0.5 text-sm leading-relaxed text-ink">{banner.message}</p>
          {adminNote && banner.level === "CRITICAL" && (
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              You are still signed in because you can lift this: Settings → Operations → take the banner down.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
