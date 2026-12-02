"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { useActionToast } from "@/components/ui/toast";
import { inputClass, labelClass } from "@/components/ui/input";
import { clearMaintenanceBannerAction, saveMaintenanceBannerAction } from "@/lib/server/actions/settings";
import { BANNER_LEVELS, BANNER_LEVEL_LABELS, type BannerLevel } from "@/lib/maintenance-banner";

/** `2026-11-17T09:00` for an `<input type="datetime-local">`, in the reader's clock. */
function localInput(value: Date | null): string {
  if (!value) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

function now(): string {
  const soon = new Date(Date.now() + 60 * 60 * 1000);
  soon.setSeconds(0, 0);
  return localInput(soon);
}

export function MaintenanceBannerForm({
  banner,
}: {
  banner: { message: string; level: BannerLevel; startsAt: Date; endsAt: Date | null } | null;
}) {
  const [state, formAction, pending] = useActionState(saveMaintenanceBannerAction, { error: null });
  useActionToast(state, { success: "Banner saved and pushed to everybody's notification centre." });
  const [cleared, clearAction, clearing] = useActionState(clearMaintenanceBannerAction, { error: null });
  useActionToast(cleared, { success: "Banner taken down. Its text stays in the trail." });

  return (
    <div className="space-y-4">
      <form action={formAction} className="space-y-4">
        {state.error && (
          <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
            {state.error}
          </p>
        )}
        {state.done && (
          <p role="status" className="rounded-control border border-success/40 bg-success/10 px-3 py-2 text-sm font-semibold text-ink">
            Saved. The banner shows from its start time, with the change in the audit trail.
          </p>
        )}

        <div>
          <label htmlFor="banner-message" className={labelClass}>
            Message
          </label>
          <textarea
            id="banner-message"
            name="message"
            rows={3}
            maxLength={240}
            defaultValue={banner?.message ?? ""}
            placeholder="The library will be unavailable on Saturday morning while the database is upgraded. Trainings can still be read."
            className={`${inputClass} min-h-20 resize-y`}
          />
          <p className="mt-1 text-xs text-ink-muted">One sentence people can act on. It appears on every page, above the content.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="banner-level" className={labelClass}>
              Level
            </label>
            <select id="banner-level" name="level" defaultValue={banner?.level ?? "INFO"} className={inputClass}>
              {BANNER_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {BANNER_LEVEL_LABELS[level]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="banner-starts" className={labelClass}>
              From
            </label>
            <input
              id="banner-starts"
              name="startsAt"
              type="datetime-local"
              defaultValue={banner ? localInput(banner.startsAt) : now()}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="banner-ends" className={labelClass}>
              Until (optional)
            </label>
            <input
              id="banner-ends"
              name="endsAt"
              type="datetime-local"
              defaultValue={banner?.endsAt ? localInput(banner.endsAt) : ""}
              className={inputClass}
            />
          </div>
        </div>

        <p className="text-xs leading-relaxed text-ink-muted">
          An empty end means it stays up until somebody clears it. Times are Ghana time, which is UTC.
        </p>

        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
          {banner ? "Replace the banner" : "Put the banner up"}
        </Button>
      </form>

      {banner && (
        <form action={clearAction} className="border-t border-hairline/60 pt-4">
          {cleared.error && (
            <p role="alert" className="mb-3 rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
              {cleared.error}
            </p>
          )}
          <Button type="submit" variant="secondary" disabled={clearing}>
            {clearing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            Take the banner down
          </Button>
          <p className="mt-2 text-xs leading-relaxed text-ink-muted">
            The text is kept in the record — clearing it hides the banner, it does not erase what people were told.
          </p>
        </form>
      )}
    </div>
  );
}
