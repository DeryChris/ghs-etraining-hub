import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const state = vi.hoisted(() => ({
  /** Every `.set()` the actions write, in order, with the table it targeted. */
  updates: [] as { table: unknown; values: Record<string, unknown> }[],
  banner: null as null | { id: string; notificationId: string | null; message: string; level: string },
}));

vi.mock("@/lib/server/rbac", () => ({
  requireRole: async () => ({ sub: "admin-1", role: "SYSTEM_ADMIN", name: "Ama Admin", staffId: "GHS-1" }),
  requireSession: async () => ({ sub: "admin-1", role: "SYSTEM_ADMIN" }),
}));
vi.mock("@/lib/server/audit", () => ({ logAudit: async () => {} }));
vi.mock("@/lib/server/notify", () => ({ notifyMaintenanceBanner: async () => "notice-new" }));
vi.mock("@/lib/server/settings-queries", () => ({
  getMaintenanceBanner: async () => state.banner,
  getLiveMaintenanceBanner: async () => state.banner,
  getSupportContacts: async () => ({ email: null, phone: null, stored: false }),
  SUPPORT_EMAIL_KEY: "support.email",
  SUPPORT_PHONE_KEY: "support.phone",
}));

const transaction = vi.hoisted(() => ({
  update: (table: unknown) => ({
    set: (values: Record<string, unknown>) => ({
      where: async () => {
        transaction.updates.push({ table, values });
      },
    }),
  }),
  insert: () => ({ values: () => ({ returning: async () => [{ id: "banner-new" }] }) }),
  updates: [] as { table: unknown; values: Record<string, unknown> }[],
}));

vi.mock("@/db/index", () => ({
  db: {
    transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback(transaction),
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: async () => {
          transaction.updates.push({ table, values });
        },
      }),
    }),
    insert: () => ({
      values: () => ({ returning: async () => [{ id: "banner-new" }] }),
    }),
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }),
  },
}));

import { maintenanceBanner, notifications } from "@/db/schema";
import { clearMaintenanceBannerAction, saveMaintenanceBannerAction } from "./settings";

const idle = { error: null };

function bannerForm(message: string) {
  const form = new FormData();
  form.set("message", message);
  form.set("level", "WARNING");
  form.set("startsAt", "");
  form.set("endsAt", "");
  return form;
}

beforeEach(() => {
  transaction.updates = [];
  state.banner = { id: "banner-1", notificationId: "notice-1", message: "Downtime at 20:00", level: "WARNING" };
});

describe("taking the maintenance banner down", () => {
  /*
   * Raising a banner rings everybody's bell with a SYSTEM_MAINTENANCE notice.
   * Taking the banner down has to take that notice with it: a service warning
   * for a window that is no longer happening would otherwise keep sitting in
   * Announcements, in Official notices and behind the bell.
   *
   * Withdrawn, never deleted — the same rule the notice manager follows, so the
   * record of what people were told survives.
   */
  it("withdraws the notice the banner raised", async () => {
    const result = await clearMaintenanceBannerAction(idle);

    expect(result.error).toBeNull();
    const noticeUpdate = transaction.updates.find((entry) => entry.table === notifications);
    expect(noticeUpdate).toBeDefined();
    expect(noticeUpdate?.values.withdrawnAt).toBeInstanceOf(Date);
    expect(noticeUpdate?.values.withdrawnById).toBe("admin-1");

    const bannerUpdate = transaction.updates.find((entry) => entry.table === maintenanceBanner);
    expect(bannerUpdate?.values.isActive).toBe(false);
  });

  it("keeps working for a banner written before the notice link existed", async () => {
    state.banner = { id: "banner-2", notificationId: null, message: "Legacy", level: "INFO" };

    const result = await clearMaintenanceBannerAction(idle);

    expect(result.error).toBeNull();
    expect(transaction.updates.some((entry) => entry.table === notifications)).toBe(false);
  });
});

describe("replacing the maintenance banner", () => {
  /* The banner being replaced stopped being true the moment it was replaced, so
   * its notice goes with it — otherwise the feed advertises two windows. */
  it("withdraws the old notice and links the new one", async () => {
    const result = await saveMaintenanceBannerAction(idle, bannerForm("Downtime at 22:00"));

    expect(result.error).toBeNull();
    const withdrawn = transaction.updates.find((entry) => entry.table === notifications);
    expect(withdrawn?.values.withdrawnAt).toBeInstanceOf(Date);

    const linked = transaction.updates.find(
      (entry) => entry.table === maintenanceBanner && entry.values.notificationId === "notice-new",
    );
    expect(linked).toBeDefined();
  });
});
