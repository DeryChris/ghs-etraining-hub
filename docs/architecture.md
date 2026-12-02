# Architecture — GHS-UWRHD-TL

> **Current product scope:** GHS-UWRHD Training Library serves the Upper West Region. Public
> Programme Area/Programme Field browsing lives at `/programmes/...`; the authenticated catalogue
> remains separate at `/catalogue`. The legacy schema maps `programme_fields` to parent Programme
> Areas and `programme_areas` to child Programme Fields. `directorate` remains a staff/audience
> attribute, but is not part of the current taxonomy; older directorate/space references below
> describe the former hierarchy, not additional current product areas.

Companion to `agents.md` (contract) and `docs/PRD.md` (requirements). This file explains *how the
request lifecycle works* so an agent never has to guess where code belongs.

## 1. Rendering strategy

```
Browser ──▶ Edge Middleware (cheap session signature check, redirect, security headers)
        └─▶ Server Component tree (async, sequential/parallel data loading)
              ├─ src/lib/server/*-queries.ts   → Drizzle → typed DTOs
              ├─ <Suspense> boundaries          → stream slow panels
              └─ Client leaves ("use client")   → interactivity only
        └─▶ Server Actions                     → guard → validate → tx(logAudit) → revalidate
```

**Rules**

1. Server Components fetch. Client Components receive serialisable DTOs and own only
   interaction state. A client component must never contain a query path.
2. `export const revalidate` / `cache tags`: dashboard and signed-in catalogue data are user-scoped,
   so they are `dynamic = "force-dynamic"` by default. Public Programme Area/Field browse, publicly
   visible published material metadata and aggregate counters may be cached for five minutes under
   the `taxonomy` tag. Publishing and taxonomy changes must invalidate that tag.
3. Parallelise independent awaits with `Promise.all`; sequential awaits only when a value feeds the
   next query.
4. Never `await` a database call inside `.map()` — use `inArray` batches.

## 2. Server Actions vs Route Handlers

| Need | Use |
| --- | --- |
| Form submit, modal confirm, inline edit | Server Action (`"use server"` in `src/app/**/actions.ts` or `src/lib/server/actions/*`) |
| Guarded data read for a client widget that cannot be a prop | Server Action returning DTO (not a REST GET) |
| Webhook (transcode done, malware scan done, SMS delivery) | Route Handler `POST` with HMAC verification |
| Streaming a private file | Route Handler issuing a 302 to a signed URL or proxying bytes |
| Health / status | `GET /api/health` |

Server Actions are the default because they cannot be casually CSRF‑sprayed across origins, keep
types end‑to‑end, and remove a whole REST surface from the security review.

## 3. Connection & pool sizing

`src/db/client.ts` uses `postgres` (postgres-js) through Drizzle's `postgres-js` adapter; it does not
use `pg.Pool`. One client pool is created per Node process, and development hot reloads reuse it via
`globalThis`. The `max` setting comes from `DB_POOL_MAX`, defaults to 5 and is capped at 5; deployments
can lower it (the Vercel guide uses 3). The postgres-js options are `idle_timeout: 5` seconds,
`max_lifetime: 30` minutes and `connect_timeout: 15` seconds. Prepared statements are disabled for
the pooled runtime endpoint; statement timeout is 30 seconds and idle-in-transaction timeout is 10
seconds.

`DATABASE_URL` is the runtime connection string (the Neon example uses the `-pooler` host).
`DIRECT_URL` is for migrations that need a direct connection. Keep the connection string and pool
settings aligned with the selected provider; never hold a transaction open across an `await fetch`
or file read.

## 4. Error handling

```
notFound()                                         → renders not-found, no detail leak
redirect("/dashboard?notice=forbidden")            → wrong role on a known surface
checkCapability() → { ok: false, message }          → plain-English refusal shown inline
throw new Error                                    → 500, logged server-side with a correlation id
```

Server Actions return a discriminated result (`{ ok, message }`) rather than throwing, so forms
can render the refusal next to the field that caused it. Pages call `notFound()` when the
resource must not be revealed, and `redirect()` when the surface is already known to the user.

`src/lib/server/errors.ts` is the one vocabulary: `AppError(code, publicMessage, { details, cause })`
with an HTTP status per code, `toFieldErrors(zodError)` for field-level messages, and
`publicMessageOf()` which collapses anything unexpected to "Something went wrong on our side" so a
database error or table name can never reach a user. Route handlers catch, log, and answer in that
shape.

Every response carries `x-request-id` (set in `src/proxy.ts`), forwarded downstream on the same
header, mirrored into the readable `ghs_rid` cookie, and echoed in `/api/health`. `error.tsx` and
`global-error.tsx` show that id (first 8 characters) as the reference to quote; the server log line
carries the full id plus Next's digest. No stack trace is ever sent to the browser.

## 5. Observability

* `GET /api/health` → `{ ok, version, uptime, checks: { db }, latencyMs, requestId }`, plus
  `error: { code: "UPSTREAM_UNAVAILABLE", message }` when the database is unreachable; returns 503 so
  the platform can act on it and logs `health.db_unavailable`.
* Structured logs: `logEvent()` in `src/lib/server/logger.ts` writes one JSON line
  (`{ level, time, event, userId?, role?, … }`) that a log drain can index. Keys matching the PII
  pattern are redacted by `redactMetadata()` before the line is written, so message bodies,
  e-mails and staff PINs never reach stdout.
* Correlated events: `material.file_issued`, `message.sent`, `training.view_failed`,
  `notification.delivered`, `notification.failed`. Reading activity is tracked in `material_views`,
  not as learner progress or completion.
* Alert thresholds (to wire in the hosting platform): p95 > 1.5 s for 10 min, error rate > 1 %,
  `*.rate_limited` spikes, and any `db:verify-chain` failure.

## 6. Environments

| Env | Data | Behaviour |
| --- | --- | --- |
| local | reference taxonomy/geography; a fresh DB gets a passwordless bootstrap admin; no sample materials or sessions | verbose Drizzle logging |
| preview | deployment-specific | use an isolated or masked database; do not seed fabricated people or catalogue content |
| staging | masked, source-backed records | validate migrations and release behavior before production |
| production | real | migrations only (`drizzle-kit migrate`); seeding is blocked by default; MFA is not implemented |

**Anonymised copy rule**: any data copied to a lower environment must pass
`scripts/anonymise-roster.ts` (names → "Test User N", phones → null, emails → `user<n>@example.gh`).

## 7. Caching & invalidation map

| Data | Cache | Invalidated by |
| --- | --- | --- |
| Dashboard aggregates | none (dynamic) | n/a |
| Published material metadata | tagged `material:{id}` | `revalidateTag` on publish |
| Public Programme Area/Field browse + aggregate counters | `unstable_cache` 5 min, tag `taxonomy` | `revalidateTag("taxonomy")` on taxonomy/material write |
| Signed-in catalogue and material views | none (dynamic, per-viewer cohort) | n/a |
| Static assets / media | CDN, immutable keys (version‑prefixed) | never — new version = new key |

## 7a. Schema migrations

Two streams, applied in order: `drizzle/` (generated from `src/db/schema.ts`) then
all in one stream, because there is no second database service to lock down (ADR‑0015). Operational
detail lives in `docs/migrations.md`.
`drizzle-kit push` is a sandbox convenience and must never run against a real environment.

## 8. Files: what can be uploaded, and how it is read

An accepted file is one that can be **read in the library**, not merely stored.
The allowlist (`MIME_ALLOWLIST` in `src/lib/ghs-constants.ts`) is therefore a
promise about the viewer:

| Family | Types | Limit | In the page |
| --- | --- | --- | --- |
| PDF | `application/pdf` | 25 MB | Browser's PDF viewer, framed |
| Word | `.docx` | 25 MB | Drawn as pages in the browser (`docx-preview`) — margins, tables, images |
| PowerPoint | `.pptx` | 25 MB | Every slide drawn on its canvas: shapes, text, pictures, fills |
| Excel | `.xlsx` | 25 MB | Drawn as a grid with its own widths, merges, fills and number formats |
| Video | mp4, webm, mkv, mov | 250 MB | Native player, served by range |
| Audio | mp3, m4a | 60 MB | Native player |
| Image | png, jpeg, webp, gif | 10 MB | Inline, full width |
| Text | md, txt, csv | 2 MB | Shown as text |
| JSON | `application/json` | 1 MB | Shown as text |

The older binary formats (`.doc`, `.ppt`, `.xls`) are deliberately **not**
accepted: nothing in a browser can read them, and accepting a file the viewer
cannot open is a promise broken at the moment of upload.

### Two backends, one interface

`src/lib/server/file-storage.ts` decides where bytes go, and nothing outside it
knows which was chosen:

| Backend | When | Upload path | Ceiling |
| --- | --- | --- | --- |
| S3-compatible bucket | `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` set | Browser PUTs to a presigned URL | The family limits above |
| The database | otherwise | Browser PUTs to `/api/storage/upload/<token>`, bytes stored in `file_blobs` | ~4.5 MB (the platform's request body limit; `STORAGE_DB_MAX_MB`, default 4) |

The database backend exists because the reference deployment is Neon plus
Vercel: Neon is a database with no file service, and leaving uploads broken until
somebody buys a bucket is not a deployment state. It is not a media server — the
bytes pass through the function, so the request limit is the real ceiling, and a
database filling with video is slow for everybody. Configure a bucket and the
interface returns to direct uploads with the full 250 MB.

Both paths hand the browser a short-lived link, so reads never depend on the
cookie being forwarded: with a bucket that link is presigned; without one it is a
signed token (`src/lib/server/file-token.ts`, HMAC over key, purpose and expiry)
that `/api/storage/file/<token>` exchanges for the bytes.

### Storage layout

```
private bucket (S3-compatible: Neon Object Storage, R2, AWS S3, MinIO)
  materials/<materialId>/<uuid>.<ext>   # immutable; version number assigned at finalise
  trainings/<trainingId>/<uuid>.<ext>   # training attachments
  trainings/<trainingId>/cover-<uuid>.* # the optional picture at the top of a training
```

Keys are never derived from user input. The browser PUTs to a presigned URL and
the server re-reads the object's metadata before recording the version, so the
stored size and content type are the source of truth (ADR-0008). Reads are a
15-minute presigned GET; the audit trail records every issue.

### Drawing office files

The viewer draws the file; it does not quote it (ADR‑0024). Nothing is extracted
on the server any more, so opening a 25 MB deck no longer costs the page a
25 MB read before the first pixel:

| Format | Reader | What is drawn |
| --- | --- | --- |
| `.docx` | `docx-preview` (`src/components/materials/office-file.tsx`) | Word's own page layout — margins, headings, tables, images, headers and footers |
| `.pptx` | `src/lib/office/pptx.ts` | Each slide's canvas: every shape at its EMU position, text with its size, weight and colour, pictures from the archive, fills and table frames |
| `.xlsx` | `src/lib/office/xlsx.ts` | The grid: column widths, row heights, merged cells, fonts, fills, number formats and sheet tabs |
| `.pdf` | the browser | The browser's PDF engine — the same class of renderer as Acrobat |

The bytes come from the same file route the download uses, so a reader sees only
what they were already allowed to open. `jszip` inflates the OOXML and
`DOMParser` reads the XML, so both readers are browser-safe and, because the
model they produce is plain data, they are unit-tested in Node (`pptx.test.ts`,
`xlsx.test.ts`) rather than only eyeballed.

What is deliberately not attempted: animation, SmartArt, gradients, charts and
the more exotic effects in a deck. The viewers say so where they notice one, and
the original stays one click away. A file the readers cannot open says so
plainly with the download beside it instead of showing an empty frame.

## 9. Where a file lives

**A file belongs to the training it was used at.** That is ADR‑0031, and it replaced the material
library this document used to describe: a versioned `materials` catalogue with its own draft, upload,
submit, publish, supersede and archive steps, browsed by programme area. Two document systems meant a
reader could not tell what a document was for, and "upload a document" was a destination of its own.

What exists now:

| Step | Where | Rule |
| --- | --- | --- |
| Upload | `requestTrainingResourceAction` → signed slot; `finaliseTrainingResourceAction` → `training_resources` row | `training.manage` for the training's area, MIME/size allowlist (`upload-rules.ts`), bytes go straight to storage |
| Replace / remove | `replaceTrainingResourceAction`, `removeTrainingResourceAction` | Same grant; one row changes and the old object is deleted |
| Read | `/trainings/[id]`, and `/api/trainings/[id]/resources/[resourceId]/file` | A resource of a `PENDING` or `REJECTED` training is visible to its filer and the reviewers of its field, nobody else |
| Sign-off | `reviewTrainingAction` → `review_state` | A unit head of the field; the filer cannot decide their own. Rejection keeps the row, and editing it resubmits (`docs/qa.md` §6e) |

What the retirement left behind:

* The `materials`, `material_versions` and `review_assignments` tables. They are the record of what
  was published, and deleting them buys nothing.
* `recordReviewDecisionAction`, so a version that was sent for review before the retirement can still
  be decided. A decision closes it: refusal returns it to `DRAFT`, approval is recorded against the
  version, and the queue hides any version carrying a decision (`undecidedVersion()` in
  `authoring-queries.ts`). Nothing is published from there — there is no library to publish into.
* `src/lib/upload-rules.ts` — the allowlist, per-type ceiling and extension map both upload paths
  share, named for what it is rather than for the pipeline it used to serve.

Everything else went: `/authoring`, the draft and upload forms, the submit/publish/archive actions,
the material viewer and card, the public material listing, and their schemas.

Notices share the same cohort vocabulary: `notifications.audience_filter` holds only the dimensions
that were narrowed (`region`/`directorate`/`grade`), and `src/lib/notification-audience.ts` decides
whether a viewer matches. A Programme Field notice copies that field's audience settings into the
filter and links back to the field; only a `SYSTEM_ADMIN` may address everyone. "Mark all read"
applies the same predicate, so a cursor is never written for a notice the person cannot see.

Pure rules live in `src/lib/material-workflow.ts` (14 unit tests); input shapes in
`src/lib/schemas/authoring.ts` (8 unit tests); database access in `src/lib/server/authoring-queries.ts`.
Surfaces: `/authoring` (my materials + new draft), `/authoring/[id]` (version history and actions),
`/review` (review queue). All three are staff‑only (`requireRole`) and the sidebar only shows the
`Author` group to staff.
