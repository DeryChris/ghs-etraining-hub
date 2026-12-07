"use client";

import { useState, useTransition } from "react";
import { FileDiff, Loader2, ShieldCheck } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { entityLabel, humanizeAuditAction, readAuditAction } from "@/lib/audit-present";
import { loadAuditEntryAction, type EntryState } from "@/lib/server/actions/audit";

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-hairline/60 py-2 last:border-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
      <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">{term}</dt>
      <dd className="min-w-0 break-words text-sm text-ink sm:text-right">{children}</dd>
    </div>
  );
}

/**
 * One audit entry, in a centred panel.
 *
 * The list stays where it was: the entry is read over the page rather than on a
 * route of its own, so closing it returns the reader to the row they were
 * looking at instead of to the top of a rebuilt list. The row's metadata is
 * already redacted when it was written, so what is shown here is exactly what
 * the hash covers.
 */
export function AuditEntryDialog({ id, label }: { id: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<EntryState | null>(null);
  const [pending, startTransition] = useTransition();

  const load = (next: boolean) => {
    setOpen(next);
    if (!next || state) return;
    startTransition(async () => {
      setState(await loadAuditEntryAction(id));
    });
  };

  const entry = state?.entry;
  const read = entry ? readAuditAction(entry.action) : null;

  return (
    <Dialog
      open={open}
      onOpenChange={load}
      title={entry ? humanizeAuditAction(entry.action) : "Audit entry"}
      description={entry ? `${entityLabel(entry.entity)} · ${entry.entityId}` : label}
      size="md"
      trigger={({ open: openPanel }) => (
        <button type="button" onClick={() => { setState(null); openPanel(); }} className={buttonClass({ variant: "ghost", size: "sm" })}>
          Details
        </button>
      )}
    >
      {pending && !entry && (
        <p className="flex items-center gap-2 text-sm text-ink-muted" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Reading the entry…
        </p>
      )}

      {state?.error && (
        <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}

      {entry && (
        <div className="space-y-4">
          <dl>
            <Fact term="What">
              <span className="flex flex-wrap items-center justify-end gap-2">
                <Badge variant="outline">{read?.label}</Badge>
                <span className="font-mono text-xs">{entry.action}</span>
              </span>
            </Fact>
            <Fact term="Record">
              {entityLabel(entry.entity)} · <span className="font-mono text-xs">{entry.entityId}</span>
            </Fact>
            <Fact term="Who">
              {entry.actorName ?? "System"} {entry.actorStaffId && <span className="text-ink-muted">· {entry.actorStaffId}</span>}
            </Fact>
            <Fact term="When">{entry.createdAt.toISOString().replace("T", " ").slice(0, 19)} UTC</Fact>
            <Fact term="From">{entry.ipAddress ?? "Not recorded"}</Fact>
          </dl>

          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <FileDiff className="h-4 w-4" aria-hidden /> What changed
            </h3>
            {entry.metadata && Object.keys(entry.metadata).length > 0 ? (
              <pre className="mt-2 max-h-72 overflow-auto rounded-control border border-hairline bg-surface-2 p-3 text-xs leading-relaxed text-ink">
                {JSON.stringify(entry.metadata, null, 2)}
              </pre>
            ) : (
              <p className="mt-2 text-sm text-ink-muted">This entry recorded no details beyond the action itself.</p>
            )}
          </div>

          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <ShieldCheck className="h-4 w-4" aria-hidden /> Chain
            </h3>
            <dl className="mt-1">
              <Fact term="Hash">
                <span className="break-all font-mono text-[11px]">{entry.hash ?? "not hashed"}</span>
              </Fact>
              <Fact term="Previous">
                <span className="break-all font-mono text-[11px]">{entry.prevHash ?? "genesis"}</span>
              </Fact>
            </dl>
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">
              Each entry&rsquo;s hash covers the one before it. Editing any row breaks every hash after it, which is what
              Verify chain checks.
            </p>
          </div>
        </div>
      )}
    </Dialog>
  );
}
