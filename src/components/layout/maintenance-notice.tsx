import { AlertTriangle, Info, OctagonAlert } from "lucide-react";
import { BANNER_LEVEL_LABELS, type BannerLevel } from "@/lib/maintenance-banner";
import { withinOr } from "@/lib/server/deadline";
import { getLiveMaintenanceBanner } from "@/lib/server/settings-queries";

const STYLES: Record<BannerLevel, { border: string; background: string; icon: typeof Info }> = {
  INFO: { border: "border-primary/30", background: "bg-primary/[0.07]", icon: Info },
  WARNING: { border: "border-warn/40", background: "bg-warn/10", icon: AlertTriangle },
  CRITICAL: { border: "border-danger/40", background: "bg-danger/10", icon: OctagonAlert },
};

/**
 * The maintenance banner, above the page on every signed-in surface.
 *
 * A banner is not decoration and it must not hold a page: the read has a short
 * deadline and a failure shows nothing rather than an error — if the database is
 * the thing that is down, this is the wrong place to say so.
 */
export async function MaintenanceNotice() {
  const banner = await withinOr("shell.maintenance_banner", getLiveMaintenanceBanner(), null, 1_500);
  if (!banner) return null;

  const style = STYLES[banner.level];
  const Icon = style.icon;

  return (
    <div className={`mx-auto w-full max-w-[100rem] px-4 pt-3 sm:px-6 lg:px-8 lg:pt-4`}>
      <div
        role="status"
        aria-live="polite"
        className={`flex items-start gap-3 rounded-control border ${style.border} ${style.background} px-4 py-3`}
      >
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-ink" aria-hidden />
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-ink-muted">
            {BANNER_LEVEL_LABELS[banner.level]}
          </p>
          <p className="mt-0.5 text-sm leading-relaxed text-ink">{banner.message}</p>
        </div>
      </div>
    </div>
  );
}
