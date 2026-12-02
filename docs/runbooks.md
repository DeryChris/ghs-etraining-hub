# Operator runbooks

The scripts in `scripts/` are run by an administrator from a terminal, usually in
PowerShell on Windows. This file is where their operational detail lives; the
script headers stay short and point here.

Every script below reads `.env.local` (see `src/lib/load-env.ts`) and talks to
`DIRECT_URL` — the unpooled host. `npm run db:doctor` prints which database a
command will touch; run it first when in doubt.

---

## `npm run staff:import` — the GHS staff sheet

Imports the staff sheet as geography plus one account per employee.

```powershell
npm run staff:import -- --file "C:\path\to\Staff Data.csv" --dry-run
npm run staff:import -- --file "C:\path\to\Staff Data.csv"
```

| Flag | Effect |
| --- | --- |
| `--file <path>` | The sheet. It is never copied into the repository. |
| `--dry-run` | Reads and reports; writes nothing. |
| `--limit=50` | Stop after 50 people. |
| `--batch=100` | Rows per statement. Lower it on a slow connection. |
| `--from=1 --to=1000` | A window of the sheet, to resume a failed run. |
| `--users-only` | Skip the geography pass. |
| `--reset-passwords` | Re-issue the first password to everybody. |

Writes `regions → districts → sub_districts → facilities` (matched by name) and
`users` (role `LEARNER`, `must_change_password` set). Roles are assigned
afterwards from `/users`; a typo in the sheet's Category column must not be able
to grant review authority.

**First password:** `<employee number>@123`, never stored in plain text, never
printed, and not reset by a re-run unless `--reset-passwords` is passed.

Three limits that shaped it: `users.email` is unique, so the first row of a
repeated corporate address keeps it and the rest sign in with their employee
number; batches are 100 rows inside a transaction, because 250 rows over a pooled
Neon connection hits the 30-second `statement_timeout`; bcrypt at cost 12 is about
a third of a second per person, so hashing runs on one worker per core and only
for people who do not exist yet.

A failed batch is retried, then reported with its Postgres code and a `--from`
value to resume at. Nothing is written for that batch, so re-running is safe.

Nothing here prints personal data: no names, phone numbers or employee numbers.
The only output is a count per table, and the audit row records the batch.

## `npm run staff:sql` — the same import as a `.sql` file

For when a long-running Node process is not an option.

```powershell
npm run staff:sql -- --file "Staff Data.csv" --out accounts.sql
npm run db:apply -- accounts.sql
```

The file contains a comment header (count, date, default password — no personal
data), the geography upserts by name, and `users` in 100-row statements with
`on conflict (ghs_staff_id) do update` on identity columns only, so a password
changed since is never overwritten. Passwords are bcrypt hashes computed here,
because Postgres cannot produce a bcryptjs-compatible hash without `pgcrypto`.
**Treat the file like the staff sheet**: do not commit it, delete it after it has
run. `--no-passwords` writes null hashes instead; those accounts cannot sign in
until `npm run user:password` is run for them.

## `npm run user:password` — set a password from the terminal

```powershell
npm run user:password -- --email=head@ghs.gov.gh --password='a long phrase'
npm run user:password -- --id=GHS-000042 --password='a long phrase'
```

The account is identified by e-mail, by employee number (`GHS-000042`, `000042`,
`42`) or by UUID. Hashed at the application's cost (12), never printed or logged.
Flags: `--must-change` (force a change at next sign-in), `--dry-run`.

Use this only when a reset link cannot be handed over. The normal path is
`npm run user:reset-password`, which issues a one-time link.

## `npx tsx scripts/provision-auth-user.ts <email>` — temporary password

Writes a bcrypt hash onto an existing directory row and prints the temporary
password once. Onboarding is an ICT operation, not something available inside the
application. Authority (role, assignments) stays in `public.users` and the
facilitator tables, never in a third party's metadata.

## `npm run facilities:chps` — suspend or restore CHPS compounds

```powershell
npm run facilities:chps -- --dry-run
npm run facilities:chps
npm run facilities:chps -- --reactivate
```

Sets `facilities.is_active = false` for every CHPS compound in the live region
(`--all-regions` includes the reference regions). Nothing is deleted, no posting
is moved, and no training loses its venue: a suspended facility stops being
offered for new records. This is a maintenance change, so it writes no audit
entry — that chain records what a named person did inside the application. Keep
the summary the dry run prints.

## `npm run bench:bcrypt` — what a sign-in costs here

Prints median hash and compare times at cost 10–13 on the machine that runs it.
Run it where sign-ins are served, not on a laptop, before changing the cost.
Measured in the CI sandbox (bcryptjs, one core): cost 12 is about 240 ms per
compare.
