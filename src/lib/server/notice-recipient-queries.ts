import "server-only";
import { asc, count, eq } from "drizzle-orm";
import { db } from "@/db/index";
import { notificationRecipients, users } from "@/db/schema";

const DETAIL_LIMIT = 200;

export async function countBreakdownForNotice(notificationId: string): Promise<{
  recipientCount: number;
  districts: Array<{ label: string; count: number }>;
  categories: Array<{ label: string; count: number }>;
}> {
  const [rows, totalRows] = await Promise.all([
    db
      .select({
        districtName: notificationRecipients.districtNameSnapshot,
        grade: notificationRecipients.gradeSnapshot,
      })
      .from(notificationRecipients)
      .where(eq(notificationRecipients.notificationId, notificationId)),
    db
      .select({ n: count() })
      .from(notificationRecipients)
      .where(eq(notificationRecipients.notificationId, notificationId)),
  ]);

  const districtCounts = new Map<string, number>();
  const categoryCounts = new Map<string, number>();
  for (const row of rows) {
    const district = row.districtName?.trim() || "District not recorded";
    const category = row.grade?.trim() || "Category not recorded";
    districtCounts.set(district, (districtCounts.get(district) ?? 0) + 1);
    categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
  }
  const toItems = (values: Map<string, number>) =>
    [...values.entries()]
      .map(([label, n]) => ({ label, count: n }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  return {
    recipientCount: totalRows[0]?.n ?? 0,
    districts: toItems(districtCounts),
    categories: toItems(categoryCounts),
  };
}

export async function recipientDetailsForNotice(notificationId: string): Promise<{
  items: Array<{ id: string; fullName: string; staffId: string; districtName: string | null; grade: string | null }>;
  truncated: boolean;
} | null> {
  const rows = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      staffId: users.ghsStaffId,
      districtName: notificationRecipients.districtNameSnapshot,
      grade: notificationRecipients.gradeSnapshot,
    })
    .from(notificationRecipients)
    .innerJoin(users, eq(users.id, notificationRecipients.userId))
    .where(eq(notificationRecipients.notificationId, notificationId))
    .orderBy(asc(users.fullName))
    .limit(DETAIL_LIMIT + 1);
  return {
    items: rows.slice(0, DETAIL_LIMIT),
    truncated: rows.length > DETAIL_LIMIT,
  };
}
