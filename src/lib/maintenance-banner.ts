/**
 * The maintenance banner: when it is on screen, and what may be saved.
 *
 * Pure, so the window rules can be tested without a database: the banner is
 * "live" only while it is switched on *and* the clock is inside its window,
 * which is the difference between a notice somebody meant to end and one that
 * stays up for a fortnight.
 */

export const BANNER_LEVELS = ["INFO", "WARNING", "CRITICAL"] as const;
export type BannerLevel = (typeof BANNER_LEVELS)[number];

export const BANNER_LEVEL_LABELS: Record<BannerLevel, string> = {
  INFO: "Information",
  WARNING: "Warning",
  CRITICAL: "Service interruption",
};

export interface BannerWindow {
  isActive: boolean;
  startsAt: Date;
  endsAt: Date | null;
}

/** The longest a single banner may run. Past this it is a habit, not a notice. */
export const MAX_BANNER_DAYS = 90;

/** Whether this banner belongs on screen at `now`. */
export function bannerIsLive(banner: BannerWindow, now: Date = new Date()): boolean {
  if (!banner.isActive) return false;
  const at = now.getTime();
  if (banner.startsAt.getTime() > at) return false;
  if (banner.endsAt !== null && banner.endsAt.getTime() <= at) return false;
  return true;
}

/** Why these times cannot be saved, or null when they can. */
export function bannerWindowProblem(startsAt: Date, endsAt: Date | null): string | null {
  if (Number.isNaN(startsAt.getTime())) return "Choose a start date and time.";
  if (endsAt === null) return null;
  if (Number.isNaN(endsAt.getTime())) return "That end date and time is not a date.";
  if (endsAt.getTime() <= startsAt.getTime()) return "The banner has to end after it starts.";
  if (endsAt.getTime() - startsAt.getTime() > MAX_BANNER_DAYS * 24 * 60 * 60 * 1000) {
    return `A banner may run for at most ${MAX_BANNER_DAYS} days. Clear it and put up a new one after that.`;
  }
  return null;
}

/**
 * An `<input type="datetime-local">` value as a Date.
 *
 * Ghana is UTC+0 all year, so the wall-clock value a person types is the instant
 * it means; the empty string is "no end", not the epoch.
 */
export function bannerTime(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
