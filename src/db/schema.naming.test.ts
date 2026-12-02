import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { programmeAreas, programmeFields } from "@/db/schema";

/**
 * The two programme tables are named the wrong way round, and this pins the
 * direction so nobody "corrects" it by swapping the rows.
 *
 * The interface calls the parent node a **Programme Area** (CHPS, Nutrition) and
 * the child a **Programme Field** (a specialised subject inside it). The database
 * does the opposite: `programme_fields` is the parent, and `programme_areas` is
 * the child that carries `field_id`. Every query renames at the boundary, so the
 * screen reads correctly and the schema is the thing that is wrong; the fix is a
 * rename migration, not a swap of the data.
 *
 * See docs/programme-taxonomy-naming.md for the inventory and the playbook.
 */
function referencedTables(table: PgTable): string[] {
  return getTableConfig(table).foreignKeys.map((key) =>
    getTableConfig(key.reference().foreignTable as PgTable).name,
  );
}

describe("programme taxonomy naming", () => {
  it("keeps the parent table free of a reference to its child", () => {
    expect(referencedTables(programmeFields)).not.toContain("programme_areas");
  });

  it("keeps the child table hanging off the parent", () => {
    expect(referencedTables(programmeAreas)).toContain("programme_fields");
  });
});
