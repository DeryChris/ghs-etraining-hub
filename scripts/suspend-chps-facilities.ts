import "@/lib/load-env";
import { and, count, eq, inArray, ne } from "drizzle-orm";
import { client, db } from "../src/db/client";
import { districts, facilities, regions, trainingSessions, users } from "../src/db/schema";
import { LIVE_REGION } from "@/lib/ghs-constants";
import { readFlags } from "./lib/staff-sheet";

/*
 * `npm run facilities:chps` — suspend every CHPS compound, or bring them back.
 *
 *   npm run facilities:chps -- --dry-run
 *   npm run facilities:chps [--reactivate] [--all-regions]
 *
 * Sets `facilities.is_active`; nothing is deleted and no posting moves. Scoped
 * to the live region unless `--all-regions`. A maintenance change, so it writes
 * no audit row — see docs/runbooks.md.
 */

const args = readFlags(process.argv, "suspend-chps-facilities.ts");
const dryRun = args.has("dry-run");
const reactivate = args.has("reactivate");
const allRegions = args.has("all-regions");

if (args.has("help")) {
  console.log("Usage: npm run facilities:chps -- [--dry-run] [--reactivate] [--all-regions]");
  process.exit(0);
}

const STATE_WORD = reactivate ? "reactivate" : "suspend";

async function main(): Promise<void> {
  const scope = allRegions ? undefined : eq(regions.code, LIVE_REGION.code);

  const rows = await db
    .select({
      id: facilities.id,
      name: facilities.name,
      isActive: facilities.isActive,
      districtName: districts.name,
      regionName: regions.name,
    })
    .from(facilities)
    .innerJoin(districts, eq(districts.id, facilities.districtId))
    .innerJoin(regions, eq(regions.id, districts.regionId))
    .where(and(eq(facilities.type, "CHPS_COMPOUND"), scope))
    .orderBy(regions.name, districts.name, facilities.name);

  if (rows.length === 0) {
    console.log(`No CHPS compounds found${allRegions ? "" : ` in the ${LIVE_REGION.name} Region`}. Nothing to do.`);
    return;
  }

  const toChange = rows.filter((row) => (reactivate ? !row.isActive : row.isActive));
  const untouched = rows.length - toChange.length;

  console.log(
    `CHPS compounds${allRegions ? " (all regions)" : ` in the ${LIVE_REGION.name} Region`}: ${rows.length}`,
  );
  console.log(`  already ${reactivate ? "active" : "suspended"}: ${untouched}`);
  console.log(`  to ${STATE_WORD}: ${toChange.length}`);

  if (!allRegions) {
    const [elsewhere] = await db
      .select({ n: count() })
      .from(facilities)
      .innerJoin(districts, eq(districts.id, facilities.districtId))
      .innerJoin(regions, eq(regions.id, districts.regionId))
      .where(and(eq(facilities.type, "CHPS_COMPOUND"), ne(regions.code, LIVE_REGION.code)));
    if ((elsewhere?.n ?? 0) > 0) {
      console.log(
        `  left alone in other regions: ${elsewhere?.n} (reference data — add --all-regions to include them)`,
      );
    }
  }

  if (toChange.length === 0) {
    console.log(`\nNothing to ${STATE_WORD}: every CHPS compound is already in the wanted state.`);
    return;
  }

  const ids = toChange.map((row) => row.id);
  const [[staff], [trainings]] = await Promise.all([
    db.select({ n: count() }).from(users).where(inArray(users.facilityId, ids)),
    db.select({ n: count() }).from(trainingSessions).where(inArray(trainingSessions.facilityId, ids)),
  ]);

  console.log(`\nWhat still points at them (nothing is changed by the suspension):`);
  console.log(`  staff posted to one:       ${staff?.n ?? 0}`);
  console.log(`  trainings held at one:     ${trainings?.n ?? 0}`);

  const byDistrict = new Map<string, number>();
  for (const row of toChange) {
    const key = `${row.regionName} · ${row.districtName}`;
    byDistrict.set(key, (byDistrict.get(key) ?? 0) + 1);
  }
  console.log(`\nBy district:`);
  for (const [key, n] of [...byDistrict.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`  ${key}: ${n}`);
  }

  if (dryRun) {
    console.log(`\nDry run — nothing was written. Run again without --dry-run to ${STATE_WORD} them.`);
    return;
  }

  await db
    .update(facilities)
    .set({ isActive: reactivate })
    .where(inArray(facilities.id, ids));

  console.log(`\nDone: ${ids.length} CHPS compound${ids.length === 1 ? "" : "s"} ${reactivate ? "re-activated" : "suspended"}.`);
  console.log(
    reactivate
      ? "They are selectable again on new records. Any that had been suspended for another reason are active too."
      : "They are no longer offered for new staff postings or trainings. Existing records keep them, labelled as suspended.",
  );
}

main()
  .catch((error) => {
    console.error("Failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end({ timeout: 5 }).catch(() => undefined);
  });
