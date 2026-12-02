# The two programme tables are named the wrong way round

**Status:** known, pinned by a test, not yet renamed. Read this before touching
`programme_fields`, `programme_areas`, or any `field_id` / `area_id` column.

## The inversion in one table

| Database | Interface |
| --- | --- |
| `programme_fields` — the **parent**. No foreign key to anything but itself. | **Programme Area** — CHPS, Nutrition, Family Planning. |
| `programme_areas` — the **child**. `field_id` → `programme_fields.id`. | **Programme Field** — the specialised subject inside an Area. |

The words are swapped, consistently, everywhere in the schema. The interface is
right: a Programme Area is what GHS trains in, and a Programme Field is a subject
inside it. The tables were named in the old vocabulary and then the product
renamed the concepts without renaming the storage.

`src/db/schema.ts` records the mapping at the table definitions
(`src/db/schema.ts:407`). `src/db/schema.naming.test.ts` fails if the direction
ever changes, so nobody can "fix" this by swapping rows: the data is not wrong,
the names are.

## The full inventory

Every reference, generated from `src/db/schema.ts`:

| Table | Column | Points at | Reads as |
| --- | --- | --- | --- |
| `programme_areas` | `field_id` | `programme_fields.id` | the child's link to its parent |
| `materials` | `programme_area_id` | `programme_areas.id` | a **Programme Field** (legacy table, superseded by ADR‑0031) |
| `area_facilitators` | `area_id` | `programme_areas.id` | the facilitator's **Programme Field** |
| `field_facilitators` | `field_id` | `programme_fields.id` | the unit head's **Programme Area** |
| `training_sessions` | `programme_field_id` | `programme_fields.id` | the training's **Programme Area** |
| `training_sessions` | `programme_area_id` | `programme_areas.id` | the training's **Programme Field** |

The last row of each pair is the one that catches people: `programme_field_id` on
a training is its *Area*, and `programme_area_id` is its *Field*.

## Why it has not been renamed yet

1. **Blast radius.** Two table renames, six column renames (two of them a swap
   inside one table, which needs a third temporary name), every index and
   constraint name that mentions either table, the drizzle snapshot, the seed, and
   every query in `src/lib/server/**`. Nothing about the running application
   changes when it is done — which is the point: it is churn with no user-visible
   payoff.
2. **It has to be run against a real database.** There is no local Postgres in
   the CI sandbox (CI runs the unit suite and a build, not migrations), so a
   migration written here cannot be executed, only reviewed. Renaming a table is
   DDL on live data; shipping it unverified is the one thing worse than leaving
   the names alone.
3. **Nothing is currently broken because of it.** Every query renames at the
   boundary, and the interface has never shown the database's words to a user.
   The cost today is the ten minutes a new contributor spends being confused —
   which this document is for.

## The playbook, when it is done

Do it on a restored copy first (`npm run db:doctor` prints the host you are
pointed at, so you can prove which database you are about to touch), then on
production through `npm run db:apply`, which sends the file over `DIRECT_URL` and
runs it as one transaction.

The order matters: Postgres will not let a table take a name that is already
taken, so each side moves through a temporary name, and the two columns that swap
names do the same.

```sql
BEGIN;

-- 1. Tables. Parent programme_fields → programme_areas; child the other way.
ALTER TABLE programme_fields RENAME TO programme_areas_old;
ALTER TABLE programme_areas  RENAME TO programme_fields;
ALTER TABLE programme_areas_old RENAME TO programme_areas;

-- 2. The child's parent link: field_id becomes area_id.
ALTER TABLE programme_fields RENAME COLUMN field_id TO area_id;

-- 3. Training sessions: the two columns swap names.
ALTER TABLE training_sessions RENAME COLUMN programme_field_id TO programme_area_id_old;
ALTER TABLE training_sessions RENAME COLUMN programme_area_id   TO programme_field_id;
ALTER TABLE training_sessions RENAME COLUMN programme_area_id_old TO programme_area_id;

-- 4. Facilitator tables swap names, which is why they swap columns too.
ALTER TABLE field_facilitators RENAME TO area_facilitators_old;
ALTER TABLE area_facilitators  RENAME TO field_facilitators;
ALTER TABLE area_facilitators_old RENAME TO area_facilitators;

-- 5. Legacy materials table (ADR-0031 retires it; keep the rename for now).
ALTER TABLE materials RENAME COLUMN programme_area_id TO programme_field_id;

COMMIT;
```

Then, in the same change and not before it: the drizzle `pgTable(...)` names and
column names in `src/db/schema.ts` (they are the storage names, so they follow),
the seed, and every `.references()` in the query modules. `npm run db:check`
validates the journal, `npx drizzle-kit generate` should produce an empty
migration if the TypeScript and the database agree — an empty file is the proof
the rename is complete.

### Verification, before and after

```sql
-- Which table is the parent? Expect programme_fields before, programme_areas after.
SELECT tc.table_name, kcu.column_name, ccu.table_name AS points_at
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name
JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
  AND ccu.table_name IN ('programme_fields', 'programme_areas')
ORDER BY 1, 2;

-- The counts must not change across the rename.
SELECT (SELECT count(*) FROM programme_fields) AS parents,
       (SELECT count(*) FROM programme_areas)  AS children;
```

Seed truth for comparison: 10 Areas, 41 Fields.

### Rollback

The reverse of the same file. Because it is one transaction, a file that fails
part way leaves the database untouched — which is the reason to run it through
`npm run db:apply` rather than statement by statement.

## If it is never done

That is a legitimate choice. If the rename is not worth a maintenance window,
keep this document, keep the test, and make the mapping impossible to miss: every
query module that reads either table already carries a comment saying which way
round it is. What must not happen is a "fix" that swaps the data.
