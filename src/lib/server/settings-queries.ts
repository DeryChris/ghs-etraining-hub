import "server-only";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db/index";
import { maintenanceBanner, systemSettings, userPreferences } from "@/db/schema";
import { displayOrigin } from "@/lib/app-url";
import { databaseTarget } from "@/lib/db-target";
import { bannerIsLive, BANNER_LEVELS, type BannerLevel } from "@/lib/maintenance-banner";
import { resolveNotificationPrefs } from "@/lib/notifications";
import type { AppearanceInput } from "@/lib/schemas/settings";
import { SITE } from "@/lib/site";
import { isSchemaError } from "@/lib/db-error";
import { log } from "@/lib/server/logger";
import { EXPECTED_MIGRATIONS, migrationState } from "@/lib/server/db-diagnosis";
import { storageBackend, storageCeiling } from "@/lib/server/file-storage";
import { sessionSecretProblem } from "@/lib/server/session";

export const SUPPORT_EMAIL_KEY = "support.email";
export const SUPPORT_PHONE_KEY = "support.phone";

export interface SupportContacts {
  email: string | null;
  phone: string | null;
  /** True when the value came from the database rather than the environment. */
  stored: boolean;
}

/**
 * The support contacts the sign-in page, the footer and the complaint hub point
 * at. A stored value wins; otherwise the environment decides, which is how the
 * deployment worked before this table existed.
 */
export async function getSupportContacts(): Promise<SupportContacts> {
  const rows = await db
    .select({ key: systemSettings.key, value: systemSettings.value })
    .from(systemSettings)
    .where(inArray(systemSettings.key, [SUPPORT_EMAIL_KEY, SUPPORT_PHONE_KEY]));
  const byKey = new Map(rows.map((row) => [row.key, row.value.trim()]));
  const email = byKey.get(SUPPORT_EMAIL_KEY) || null;
  const phone = byKey.get(SUPPORT_PHONE_KEY) || null;
  return {
    email: email ?? SITE.supportEmail ?? null,
    phone: phone ?? SITE.supportPhone ?? null,
    stored: Boolean(email || phone),
  };
}

export const DEFAULT_APPEARANCE: AppearanceInput = {
  theme: "system",
  density: "comfortable",
  textSize: "default",
  motion: "system",
};

export interface Preferences extends AppearanceInput {
  notifications: ReturnType<typeof resolveNotificationPrefs>;
}

/**
 * One person's choices. Missing row means the defaults, which is what every
 * account starts with — no row is written until something is chosen.
 */
export async function getPreferences(userId: string): Promise<Preferences> {
  const [row] = await db
    .select({
      theme: userPreferences.theme,
      density: userPreferences.density,
      textSize: userPreferences.textSize,
      motion: userPreferences.motion,
      notificationPrefs: userPreferences.notificationPrefs,
    })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);

  if (!row) {
    return { ...DEFAULT_APPEARANCE, notifications: resolveNotificationPrefs(null) };
  }
  return {
    theme: (row.theme as AppearanceInput["theme"]) ?? DEFAULT_APPEARANCE.theme,
    density: (row.density as AppearanceInput["density"]) ?? DEFAULT_APPEARANCE.density,
    textSize: (row.textSize as AppearanceInput["textSize"]) ?? DEFAULT_APPEARANCE.textSize,
    motion: (row.motion as AppearanceInput["motion"]) ?? DEFAULT_APPEARANCE.motion,
    notifications: resolveNotificationPrefs(row.notificationPrefs),
  };
}

/* Maintenance banner */

export interface MaintenanceBannerRow {
  id: string;
  message: string;
  level: BannerLevel;
  startsAt: Date;
  endsAt: Date | null;
  isActive: boolean;
  /**
   * The notice this banner put in everybody's feed. `clearMaintenanceBannerAction`
   * withdraws it by this id — a banner taken down must not leave its service
   * warning behind in Announcements or Official notices.
   */
  notificationId: string | null;
  updatedAt: Date;
}

interface BannerRecord {
  id: string;
  message: string;
  level: string;
  startsAt: Date;
  endsAt: Date | null;
  isActive: boolean;
  notificationId: string | null;
  updatedAt: Date;
}

function toBanner(row: BannerRecord): MaintenanceBannerRow {
  return {
    ...row,
    level: BANNER_LEVELS.includes(row.level as BannerLevel) ? (row.level as BannerLevel) : "INFO",
  };
}

/**
 * The one active banner row, if the table exists.
 *
 * A deploy that is ahead of its migration reads as "no banner", never as a broken
 * page: the settings page has to be able to say *which* migration is pending, and
 * it cannot do that if the pending table takes the page down.
 */
async function readActiveBanner(): Promise<BannerRecord | null> {
  try {
    const [row] = await db
      .select({
        id: maintenanceBanner.id,
        message: maintenanceBanner.message,
        level: maintenanceBanner.level,
        startsAt: maintenanceBanner.startsAt,
        endsAt: maintenanceBanner.endsAt,
        isActive: maintenanceBanner.isActive,
        notificationId: maintenanceBanner.notificationId,
        updatedAt: maintenanceBanner.updatedAt,
      })
      .from(maintenanceBanner)
      .where(eq(maintenanceBanner.isActive, true))
      .limit(1);
    return row ?? null;
  } catch (error) {
    if (!isSchemaError(error)) log.warn({ event: "settings.banner_unreadable", error });
    return null;
  }
}

/**
 * The banner currently on screen, if any. Read on every signed-in page, so it is
 * one indexed row and no join: the partial unique index means there is at most
 * one live row to look at.
 */
export async function getLiveMaintenanceBanner(now: Date = new Date()): Promise<MaintenanceBannerRow | null> {
  const row = await readActiveBanner();
  if (!row) return null;
  const banner = toBanner(row);
  return bannerIsLive(banner, now) ? banner : null;
}

/** The banner an administrator is editing, whether or not its window has opened. */
export async function getMaintenanceBanner(): Promise<MaintenanceBannerRow | null> {
  const row = await readActiveBanner();
  return row ? toBanner(row) : null;
}

/* Operations */

export interface OperationsFact {
  label: string;
  value: string;
  ok: boolean | null;
  note?: string;
}

export interface OperationsStatus {
  database: { reachable: boolean; message: string | null };
  migrations: { state: string; applied: number; expected: number; pending: string[]; remedy: string | null };
  configuration: OperationsFact[];
  storage: { backend: string; ceilingMb: number | null; detail: string };
  email: { configured: boolean; note: string };
}

/**
 * What the Operations panel shows.
 *
 * Every value is read from the code that acts on it — the migration ledger, the
 * storage ceiling function, the session secret check — or from the environment.
 * Nothing here is a sentence about how the deployment is *supposed* to be
 * configured, which is what a hand-written status panel becomes.
 */
export async function getOperationsStatus(): Promise<OperationsStatus> {
  let database: OperationsStatus["database"] = { reachable: true, message: null };
  let migrations: OperationsStatus["migrations"] = { state: "unknown", applied: 0, expected: EXPECTED_MIGRATIONS, pending: [], remedy: null };

  try {
    const report = await migrationState();
    migrations = {
      state: report.state,
      applied: report.applied,
      expected: report.expected,
      pending: report.pending.map((entry) => entry.tag),
      remedy: report.remedy,
    };
  } catch (error) {
    database = { reachable: false, message: error instanceof Error ? error.message : "The database did not answer." };
  }

  const secretProblem = sessionSecretProblem();
  const origin = displayOrigin();
  const support = await getSupportContacts();
  const ceiling = storageCeiling();
  const target = databaseTarget(process.env.DATABASE_URL);

  return {
    database,
    migrations,
    configuration: [
      {
        label: "Session secret",
        value: secretProblem ?? "Set",
        ok: secretProblem === null,
        note: "Signs the session cookie with HMAC-SHA256. Rotating it signs everybody out.",
      },
      {
        label: "Public address",
        value: origin ?? "Not set",
        ok: origin !== null,
        note: "Absolute links in notices and reset links are built from NEXT_PUBLIC_APP_URL.",
      },
      {
        label: "Support contacts",
        value: support.email ?? "Not configured",
        ok: support.email !== null,
        note: support.stored ? "Stored in the database (see General)." : "Coming from the environment.",
      },
      {
        label: "Database host",
        value: target?.host ?? "DATABASE_URL is not set",
        ok: Boolean(process.env.DATABASE_URL),
        note: target ? `${target.port}` : undefined,
      },
    ],
    storage: {
      backend: storageBackend() === "s3" ? "Object storage" : "Database",
      ceilingMb: storageBackend() === "s3" ? null : Math.round(ceiling.bytes / (1024 * 1024)),
      detail: ceiling.detail,
    },
    email: {
      configured: false,
      note: "This deployment sends no e-mail: a password reset is issued by an administrator and handed over.",
    },
  };
}
