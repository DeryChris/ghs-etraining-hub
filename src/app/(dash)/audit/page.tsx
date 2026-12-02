import Link from "next/link";
import { History } from "lucide-react";
import { AuditEntryDialog } from "@/components/audit/audit-entry-dialog";
import { VerifyChain } from "@/components/audit/verify-chain";
import { buttonClass } from "@/components/ui/button";
import { DataUnavailable } from "@/components/ui/data-unavailable";
import { ListEmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { inputClass, labelClass } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { TableShell } from "@/components/ui/table-shell";
import { entityLabel, readAuditAction, type AuditTone } from "@/lib/audit-present";
import { can } from "@/lib/rbac/capabilities";
import { logAudit } from "@/lib/server/audit";
import {
  auditActors,
  auditFacets,
  auditFilterIsSet,
  listAuditEntries,
  parseAuditFilter,
  type AuditFilter,
} from "@/lib/server/audit-queries";
import { mapLimit, withDeadline } from "@/lib/server/page-data";
import { requireSession } from "@/lib/server/rbac";

export const dynamic = "force-dynamic";

export const metadata = { title: "Audit trail" };

const TONE_CLASS: Record<AuditTone, string> = {
  create: "border-primary/30 bg-primary/[0.08] text-primary",
  update: "border-hairline bg-surface-2 text-ink",
  remove: "border-warn/40 bg-warn/10 text-ink",
  access: "border-hairline bg-surface text-ink-muted",
  other: "border-hairline bg-surface text-ink-muted",
};

function pageHref(filter: AuditFilter, page: number): string {
  const search = new URLSearchParams();
  if (filter.q) search.set("q", filter.q);
  if (filter.action) search.set("action", filter.action);
  if (filter.entity) search.set("entity", filter.entity);
  if (filter.actor) search.set("actor", filter.actor);
  if (filter.from) search.set("from", filter.from);
  if (filter.to) search.set("to", filter.to);
  if (page > 1) search.set("page", String(page));
  const suffix = search.toString();
  return suffix ? `/audit?${suffix}` : "/audit";
}

/** `2026-11-17 09:42` in Accra (UTC+0), which is what the panel declares. */
function stamp(value: Date): string {
  return value.toISOString().replace("T", " ").slice(0, 16);
}

/**
 * The audit trail, read-only.
 *
 * The chain is the product's claim: every privileged action is written, in
 * order, with a hash that covers the entry before it. That claim is only worth
 * something if somebody can look, so this page lists the entries, filters them
 * by what actually occurred (not by a list guessed in code), shows one entry's
 * details over the page, and re-runs the verification from here.
 *
 * Reading is recorded. An administrator browsing the trail is doing something
 * with the trail, and the trail is where that belongs — one entry per visit,
 * naming the filter that was applied.
 */
export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [session, params] = await Promise.all([requireSession(), searchParams]);
  if (!can(session.role, "audit_log.read")) {
    return (
      <DataUnavailable
        title="The audit trail is for administrators"
        description="Your role does not include reading the audit trail. If you believe that is wrong, ask an administrator."
      />
    );
  }

  const filter = parseAuditFilter(params);
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const loaded = await withDeadline("audit", () =>
    mapLimit([() => listAuditEntries(filter, page), () => auditFacets(), () => auditActors()]),
  );

  if (!loaded.ok) {
    return (
      <DataUnavailable
        title="The trail did not load"
        description="The audit entries could not be read in time. Nothing was changed."
        requestId={loaded.requestId}
      />
    );
  }

  const [list, facets, actors] = loaded.data;
  const firstOnPage = list.total === 0 ? 0 : (list.page - 1) * 30 + 1;
  const lastOnPage = (list.page - 1) * 30 + list.rows.length;
  const activeFilters = [filter.action, filter.entity, filter.actor, filter.from, filter.to].filter(Boolean).length + (filter.q ? 1 : 0);

  await logAudit({
    actor: { sub: session.sub, role: session.role, name: session.name, staffId: session.staffId },
    action: "AUDIT_LOG_VIEWED",
    entity: "audit_log",
    entityId: filter.q || filter.action || filter.entity ? "search" : "list",
    metadata: {
      q: filter.q || null,
      action: filter.action,
      entity: filter.entity,
      from: filter.from,
      to: filter.to,
      page: list.page,
      shown: list.rows.length,
      total: list.total,
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit trail"
        description="Every privileged action, in order, each entry hashed over the one before it. Read-only: nothing here can be edited or removed."
        actions={
          <span className="flex flex-wrap items-center gap-2">
            <Link href="/settings?section=operations" className={buttonClass({ variant: "ghost" })}>
              Operations
            </Link>
            <Link href="/users" className={buttonClass({ variant: "secondary" })}>
              Manage users
            </Link>
          </span>
        }
      />

      <section aria-labelledby="verify-heading" className="space-y-3 rounded-card border border-hairline bg-surface p-5 shadow-panel sm:p-6">
        <div>
          <h2 id="verify-heading" className="text-lg font-bold text-ink">
            Tamper evidence
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-muted">
            Recomputes every hash in the chain and compares it with what is stored. The check takes a moment on a large
            trail, and its outcome is written as an entry of its own.
          </p>
        </div>
        <VerifyChain />
      </section>

      <FilterBar
        action="/audit"
        label="Filter the audit trail"
        searchName="q"
        searchValue={filter.q}
        searchPlaceholder="Search by action, record id or person"
        activeCount={activeFilters}
        clearHref="/audit"
        summary={
          list.total === 0
            ? "No matches"
            : `Showing ${firstOnPage}–${lastOnPage} of ${list.total} entr${list.total === 1 ? "y" : "ies"}`
        }
      >
        <div>
          <label htmlFor="filter-action" className={labelClass}>
            Action
          </label>
          <Select
            id="filter-action"
            name="action"
            searchable
            defaultValue={filter.action ?? ""}
            options={[
              { value: "", label: "Any action" },
              ...facets.actions.map((facet) => ({ value: facet.value, label: `${facet.value} (${facet.total})` })),
            ]}
          />
        </div>

        <div>
          <label htmlFor="filter-entity" className={labelClass}>
            Record
          </label>
          <Select
            id="filter-entity"
            name="entity"
            searchable
            defaultValue={filter.entity ?? ""}
            options={[
              { value: "", label: "Any record" },
              ...facets.entities.map((facet) => ({
                value: facet.value,
                label: `${entityLabel(facet.value)} (${facet.total})`,
              })),
            ]}
          />
        </div>

        <div>
          <label htmlFor="filter-actor" className={labelClass}>
            Person
          </label>
          <Select
            id="filter-actor"
            name="actor"
            searchable
            defaultValue={filter.actor ?? ""}
            options={[
              { value: "", label: "Anyone" },
              ...actors.map((actor) => ({ value: actor.id, label: `${actor.name} (${actor.total})` })),
            ]}
          />
        </div>

        <div>
          <label htmlFor="filter-from" className={labelClass}>
            From
          </label>
          <input id="filter-from" name="from" type="date" defaultValue={filter.from ?? ""} className={inputClass} />
        </div>

        <div>
          <label htmlFor="filter-to" className={labelClass}>
            To
          </label>
          <input id="filter-to" name="to" type="date" defaultValue={filter.to ?? ""} className={inputClass} />
        </div>
      </FilterBar>

      {list.rows.length === 0 ? (
        <ListEmptyState
          title={auditFilterIsSet(filter) ? "Nothing matches those filters" : "The trail is empty"}
          description={
            auditFilterIsSet(filter)
              ? "Try a wider date range, or clear the filters to see the whole trail."
              : "Entries appear here as soon as somebody changes something. If this is a fresh database, that is expected."
          }
        />
      ) : (
        <TableShell label="Audit entries">
          <thead>
            <tr className="border-b border-hairline text-left text-xs uppercase tracking-[0.12em] text-ink-muted">
              <th scope="col" className="px-4 py-3 font-semibold">When</th>
              <th scope="col" className="px-4 py-3 font-semibold">What</th>
              <th scope="col" className="px-4 py-3 font-semibold">Record</th>
              <th scope="col" className="px-4 py-3 font-semibold">Who</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.rows.map((row) => {
              const read = readAuditAction(row.action);
              return (
                <tr key={row.id} className="border-b border-hairline/60 align-top last:border-0">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-ink-muted">{stamp(row.createdAt)}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${TONE_CLASS[read.tone]}`}>
                      {read.label}
                    </span>
                    <span className="mt-1 block font-mono text-[11px] leading-relaxed text-ink-muted">{row.action}</span>
                  </td>
                  <td className="px-4 py-3 text-sm text-ink">
                    {entityLabel(row.entity)}
                    <span className="mt-0.5 block truncate font-mono text-[11px] text-ink-muted">{row.entityId}</span>
                  </td>
                  <td className="px-4 py-3 text-sm text-ink">
                    {row.actorName ?? <span className="text-ink-muted">System</span>}
                    {row.actorStaffId && <span className="mt-0.5 block font-mono text-[11px] text-ink-muted">{row.actorStaffId}</span>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <AuditEntryDialog id={row.id} label={`${row.action} · ${row.entityId}`} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableShell>
      )}

      {list.pageCount > 1 && (
        <nav aria-label="Audit pages" className="flex items-center justify-between gap-3">
          {list.page > 1 ? (
            <Link href={pageHref(filter, list.page - 1)} className={buttonClass({ variant: "secondary", size: "sm" })}>
              Previous
            </Link>
          ) : (
            <span />
          )}
          <p className="flex items-center gap-2 text-xs text-ink-muted">
            <History className="h-3.5 w-3.5" aria-hidden />
            Page {list.page} of {list.pageCount}
          </p>
          {list.page < list.pageCount ? (
            <Link href={pageHref(filter, list.page + 1)} className={buttonClass({ variant: "secondary", size: "sm" })}>
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
