/**
 * `npm run db:apply -- file.sql` — run a `.sql` file, without psql.
 *
 *   npm run db:apply -- staff-accounts.sql
 *   npm run db:apply -- 0030_maintenance_banner.sql          # found in drizzle/
 *   npm run db:apply -- drizzle/0030_maintenance_banner.sql --dry-run
 *
 * The file is sent over `DIRECT_URL` (the unpooled host: DDL and big writes must
 * not go through PgBouncer), as one statement string, exactly as `psql -f` runs
 * it — Postgres treats a multi-statement simple query as one implicit
 * transaction, so a file that fails halfway leaves nothing behind. A file that
 * opens its own `BEGIN`/`COMMIT` is sent unwrapped.
 *
 * Refused: psql meta-commands (`\i`, `\copy`), by line number, because they are
 * psql features and not SQL.
 */
import { existsSync } from "node:fs";
import { config } from "dotenv";

// `.env.local` first: it is the file `.env.example` tells people to create, and
// dotenv's own default (`.env` only) would miss it. See src/lib/load-env.ts.
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) config({ path: file });
}

import { readFileSync } from "node:fs";
import pg from "pg";

const argv = process.argv.slice(2);
const dryRun = argv.includes("--dry-run");
const fileArg = argv.find((arg) => !arg.startsWith("--"));

if (!fileArg) {
  console.error("error: name the file to run.\n");
  console.error("    npm run db:apply -- staff-accounts.sql");
  console.error("    npm run db:apply -- 0030_maintenance_banner.sql    (found in drizzle/)\n");
  process.exit(1);
}

/**
 * The file, as named, or the same name inside `drizzle/`.
 *
 * Migrations are the thing people run by hand, they live in `drizzle/`, and the
 * one thing everybody types is the file's own name. Looking there too costs one
 * `existsSync` and saves the "run it from the repository root" reply.
 */
const candidates = [fileArg, `drizzle/${fileArg}`, ...(fileArg.endsWith(".sql") ? [] : [`drizzle/${fileArg}.sql`])];
const resolved = candidates.find((candidate) => existsSync(candidate));

if (!resolved) {
  console.error(`error: no such file: ${fileArg}`);
  console.error(`  Looked for: ${candidates.join(", ")}`);
  console.error("  Run this from the repository root; migrations live in drizzle/.");
  process.exit(1);
}

const sqlPath = resolved;
const text = readFileSync(sqlPath, "utf8");
const bytes = Buffer.byteLength(text, "utf8");
const kilobytes = Math.round(bytes / 1024);

if (!text.trim()) {
  console.error(`error: ${sqlPath} is empty.`);
  process.exit(1);
}

/* psql-only lines: tell the person which one, rather than letting Postgres call
 * it a syntax error 500 statements later. */
const meta = text
  .split("\n")
  .map((line, index) => ({ line, number: index + 1 }))
  .find(({ line }) => /^\s*\\[a-z]/i.test(line));
if (meta) {
  console.error(`error: ${sqlPath}:${meta.number} is a psql meta-command: ${meta.line.trim()}`);
  console.error("  Those only work inside psql. Remove it, or run the file with psql if you have it.");
  process.exit(1);
}

/** Files that open their own transaction must not be wrapped in ours. */
const managesOwnTransaction = /^\s*(begin|commit)\s*;/im.test(text);

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) {
  console.error("error: set DIRECT_URL (or DATABASE_URL) in .env.local before running this.");
  console.error("  It is the unpooled Neon host — Neon → Connect → the host without -pooler.");
  process.exit(1);
}

const host = (() => {
  try {
    return new URL(url).host;
  } catch {
    return "(unparseable URL)";
  }
})();

const pooled = /-pooler\./.test(host);
if (pooled) {
  console.error(`warning: ${host} is the pooled host.`);
  console.error("  DDL and large batches can hang or time out through PgBouncer; use DIRECT_URL.");
}

console.log(`-> ${sqlPath} — ${kilobytes} kB -> ${host}${dryRun ? " (dry run)" : ""}`);
if (managesOwnTransaction) console.log("  the file manages its own transaction; sending it as-is");

if (dryRun) {
  console.log("Dry run: file read, connection not opened, nothing changed.");
  process.exit(0);
}

const client = new pg.Client({ connectionString: url });
const started = Date.now();

try {
  await client.connect();
} catch (error) {
  console.error(`\nerror: could not connect: ${String(error.message).split("\n")[0]}`);
  console.error("  `npm run db:doctor` says which part of the connection string is wrong.");
  process.exit(1);
}

try {
  if (!managesOwnTransaction) await client.query("begin");
  await client.query(text);
  if (!managesOwnTransaction) await client.query("commit");
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`Applied ${sqlPath} in ${seconds}s.`);
  if (/insert into\s+"?users"?/i.test(text)) {
    console.log("  Re-run `npm run staff:status` to count what landed.");
  }
} catch (error) {
  if (!managesOwnTransaction) await client.query("rollback").catch(() => {});
  const [first] = String(error.message).split("\n");
  console.error(`\nerror: ${first}`);
  if (error.position) {
    const before = text.slice(0, Number(error.position));
    const line = before.split("\n").length;
    console.error(`  at line ${line} of ${sqlPath}`);
  }
  if (!managesOwnTransaction) console.error("  Rolled back: the database is unchanged.");
  process.exitCode = 1;
} finally {
  await client.end();
}
