"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { describeAge } from "@/lib/freshness";

/**
 * Keeps a number honest while somebody is looking at it.
 *
 * These pages used to be snapshots: a decision taken in another tab, a training
 * filed by a facilitator, a download by a colleague — none of it moved until
 * somebody pressed reload, so a dashboard left open all morning quietly described
 * the morning. This asks the server for the page again on a slow timer, on focus,
 * and when the tab comes back into view, and it does so inside a transition so the
 * page stays usable while the figures arrive.
 *
 * Two rules keep it from becoming a load source or a liar:
 *
 *   1. It only refreshes while the tab is visible. A dashboard on a wall display
 *      behind an empty chair costs nothing.
 *   2. On statistics surfaces it shows its own age — "Live figures · refreshed
 *      40 s ago" — and a Refresh now button, so a stale number is visible as
 *      stale rather than trusted as current.
 *
 * `seconds` is deliberately slower than any human decision: this closes the gap
 * between two people working at once, it is not a stock ticker.
 */
export function LiveRefresh({
  label,
  seconds = 45,
  status = false,
}: {
  /** Read by assistive tech: "service statistics", "review queue". */
  label: string;
  seconds?: number;
  /** Show the live strip with its own age and a manual refresh. */
  status?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [at, setAt] = useState<Date | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const wasPending = useRef(false);

  const refresh = useCallback(() => {
    if (typeof document === "undefined" || document.visibilityState !== "visible") return;
    startTransition(() => router.refresh());
  }, [router]);

  /*
   * A refresh is "done" when the transition that carried it finishes. Marking the
   * time here rather than at the call site means a failed or superseded render
   * never claims the numbers are fresher than they are.
   */
  useEffect(() => {
    if (wasPending.current && !pending) setAt(new Date());
    wasPending.current = pending;
  }, [pending]);

  useEffect(() => {
    /*
     * No timestamp is recorded on mount: the figures the reader is looking at
     * arrived with the page, so "just now" is already the truth, and writing one
     * here would be a setState inside an effect for no gain.
     */
    let timer: number | undefined;
    const start = () => {
      stop();
      timer = window.setInterval(refresh, seconds * 1000);
    };
    const stop = () => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        // Coming back to the tab is the moment a stale page is most obvious.
        refresh();
        start();
      } else {
        stop();
      }
    };

    start();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh, seconds]);

  // A clock for the age label only. Twenty seconds is under the refresh interval,
  // so the age never lags a whole period behind the figures it describes.
  useEffect(() => {
    if (!status) return;
    const ticker = window.setInterval(() => setNow(Date.now()), 20_000);
    return () => window.clearInterval(ticker);
  }, [status]);

  if (!status) return null;

  const age = at ? describeAge(now - at.getTime()) : "just now";

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-control border border-hairline bg-surface-2/50 px-3 py-2 text-xs text-ink-muted">
      <span className="flex min-w-0 items-center gap-2">
        <span aria-hidden className="relative flex h-2 w-2 shrink-0">
          <span className="absolute inline-flex h-full w-full rounded-full bg-primary/50 motion-safe:animate-ping" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
        </span>
        <span role="status" aria-live="polite" className="min-w-0">
          Live figures · refreshed 
          <span className="font-semibold text-ink">{age}</span>
          {pending && " · updating…"}
        </span>
      </span>

      <button
        type="button"
        onClick={refresh}
        disabled={pending}
        className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-control px-2 py-1 font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
        aria-label={`Refresh ${label || "the figures"} now`}
      >
        <RefreshCw className={`h-3.5 w-3.5 ${pending ? "motion-safe:animate-spin" : ""}`} aria-hidden />
        Refresh now
      </button>
    </div>
  );
}
