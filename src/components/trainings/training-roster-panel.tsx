"use client";

import { useActionState, useMemo, useState } from "react";
import { AlertTriangle, Check, ClipboardPaste, Loader2, Search, Trash2, UserMinus, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { inputClass } from "@/components/ui/input";
import { useActionToast } from "@/components/ui/toast";
import {
  addTrainingParticipantAction,
  bulkAddTrainingParticipantsAction,
  removeTrainingParticipantsAction,
  searchRosterCandidatesAction,
  type RosterActionState,
} from "@/lib/server/actions/training-roster";
import type { RosterCandidate, RosterEntry } from "@/lib/server/training-roster";
import { parseStaffIdList, previewStaffIdImport } from "@/lib/roster-import";
import { formatDate } from "@/lib/format";

/**
 * Record who was in the room.
 *
 * The register already carries a head count. This panel turns the training into a
 * list of named people, which is the only thing that lets a notice reach "everyone
 * who attended" — and, later, credit attendance to a person rather than a number.
 *
 * Nobody should have to retype forty six-digit numbers, so the register is pasted.
 * A paste is *reviewed before it is written*: how many numbers are new, how many
 * are already recorded, and which tokens were dropped because they were not
 * employee numbers. A head count is an official figure; an import that silently
 * changes it is the one thing this panel must not do.
 *
 * The directory search is a drawer because it is the rarer path — a single late
 * addition — and because a live search box sitting open under the roster made the
 * page read as a form rather than a register.
 */

const initialState: RosterActionState = { ok: true, message: null };

export function TrainingRosterPanel({
  trainingId,
  attendees,
  attendeeCount,
  canEdit,
}: {
  trainingId: string;
  attendees: RosterEntry[];
  /** What the register recorded, whether or not the roster has caught up. */
  attendeeCount: number | null;
  canEdit: boolean;
}) {
  const [singleState, singleAction, singlePending] = useActionState(addTrainingParticipantAction, initialState);
  useActionToast(singleState, { success: "Added to the roster." });
  const [bulkState, bulkAction, bulkPending] = useActionState(bulkAddTrainingParticipantsAction, initialState);
  useActionToast(bulkState, { success: "Roster updated." });

  const [paste, setPaste] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [rosterQuery, setRosterQuery] = useState("");

  const recorded = attendees.length;
  const gap = attendeeCount !== null ? attendeeCount - recorded : 0;

  const parsed = useMemo(() => (paste.trim() ? parseStaffIdList(paste) : null), [paste]);
  const preview = useMemo(
    () => (parsed ? previewStaffIdImport(parsed, attendees.map((entry) => entry.staffId)) : null),
    [parsed, attendees],
  );

  const visible = useMemo(() => {
    const needle = rosterQuery.trim().toLowerCase();
    if (!needle) return attendees;
    return attendees.filter((entry) =>
      [entry.fullName, entry.staffId, entry.grade, entry.facilityName, entry.districtName].some(
        (value) => typeof value === "string" && value.toLowerCase().includes(needle),
      ),
    );
  }, [attendees, rosterQuery]);

  function toggle(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((value) => value !== id) : [...list, id];
  }

  return (
    <section
      id="attendance-heading"
      aria-labelledby="training-attendance-heading"
      className="rounded-card border border-hairline bg-surface p-5 shadow-panel sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="training-attendance-heading" className="flex items-center gap-2 text-base font-bold text-ink">
            <Users className="h-4 w-4 text-primary" aria-hidden />
            Attendance
          </h2>
          <p className="mt-1 max-w-[70ch] text-sm leading-relaxed text-ink-muted">
            The register&apos;s head count and the named list are two separate records, and both are kept. Nothing is
            added to the list on its behalf.
          </p>
        </div>
        {canEdit && <FindPeopleDialog trainingId={trainingId} onAdd={singleAction} pending={singlePending} />}
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Counted at the session" value={attendeeCount === null ? "Not recorded" : String(attendeeCount)} />
        <Stat label="Named on the roster" value={String(recorded)} />
        <Stat
          label={gap < 0 ? "Named beyond the count" : "Counted but not named"}
          value={attendeeCount === null ? "—" : String(Math.abs(gap))}
          tone={gap !== 0 ? "warning" : "quiet"}
        />
      </dl>

      {gap !== 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-control border border-hairline bg-surface-2 px-3 py-2 text-xs leading-relaxed text-ink-muted">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>
            {gap > 0
              ? `${gap} more ${gap === 1 ? "person was" : "people were"} counted at the session than are named here. Paste the register below, or leave the count as the record.`
              : `${Math.abs(gap)} more ${Math.abs(gap) === 1 ? "person is" : "people are"} named than the register counted. Correct whichever record is wrong; both are kept.`}
          </span>
        </p>
      )}

      {singleState.message && (
        <p
          role="status"
          className={`mt-3 rounded-control px-3 py-2 text-sm ${singleState.ok ? "bg-primary/10 text-ink" : "border border-danger/40 bg-danger/10 text-danger"}`}
        >
          {singleState.message}
        </p>
      )}

      {canEdit && (
        <form action={bulkAction} className="mt-5 rounded-control border border-hairline bg-surface-2/40 p-4">
          <input type="hidden" name="trainingId" value={trainingId} />
          <label htmlFor="roster-paste" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
            <ClipboardPaste className="h-3.5 w-3.5" aria-hidden />
            Paste the register
          </label>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Employee numbers straight from the spreadsheet column. Nothing is added until you have seen what the paste
            will do.
          </p>
          <textarea
            id="roster-paste"
            name="staffIds"
            value={paste}
            onChange={(event) => setPaste(event.target.value)}
            rows={4}
            spellCheck={false}
            placeholder={"100234\n100235\n100236"}
            className="mt-2 w-full rounded-control border border-hairline bg-surface px-3 py-2 font-mono text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          />

          {preview && (
            <div className="mt-3 rounded-control border border-hairline bg-surface px-3 py-3" aria-live="polite">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Before you add</p>
              <ul className="mt-2 space-y-1 text-sm">
                <li className="flex items-center gap-2 text-ink">
                  <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                  <span>
                    <span className="font-semibold tabular-nums">{preview.fresh.length}</span> new{" "}
                    {preview.fresh.length === 1 ? "person" : "people"} would be added
                    {preview.fresh.length > 0 && (
                      <span className="text-ink-muted"> · {preview.fresh.slice(0, 6).join(", ")}{preview.fresh.length > 6 ? "…" : ""}</span>
                    )}
                  </span>
                </li>
                <li className="flex items-center gap-2 text-ink-muted">
                  <Check className="h-4 w-4 shrink-0" aria-hidden />
                  <span>
                    <span className="font-semibold tabular-nums">{preview.alreadyOnRoster.length}</span> already on the
                    roster, so {preview.alreadyOnRoster.length === 1 ? "it is" : "they are"} left alone
                  </span>
                </li>
                {preview.rejected.length > 0 && (
                  <li className="flex items-start gap-2 text-ink-muted">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden />
                    <span>
                      <span className="font-semibold tabular-nums">{preview.rejected.length}</span> not an employee
                      number, dropped: {preview.rejected.slice(0, 6).join(", ")}
                      {preview.rejected.length > 6 ? "…" : ""}
                    </span>
                  </li>
                )}
                {preview.duplicates > 0 && (
                  <li className="text-ink-muted">
                    <span className="font-semibold tabular-nums">{preview.duplicates}</span> repeated inside the paste
                  </li>
                )}
                {preview.truncated && (
                  <li className="text-ink-muted">The paste was longer than one import allows; only the first part is used.</li>
                )}
              </ul>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-ink-muted">
              {parsed ? `${parsed.ids.length} number${parsed.ids.length === 1 ? "" : "s"} read` : "Nothing pasted yet."}
            </p>
            <div className="flex items-center gap-2">
              {paste.length > 0 && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setPaste("")}>
                  Clear
                </Button>
              )}
              <Button
                type="submit"
                size="sm"
                disabled={bulkPending || !preview || preview.fresh.length === 0}
              >
                <Check className="h-4 w-4" aria-hidden />
                {bulkPending ? "Adding…" : preview && preview.fresh.length > 0 ? `Add ${preview.fresh.length}` : "Add from list"}
              </Button>
            </div>
          </div>
          {bulkState.message && (
            <p
              role="status"
              className={`mt-3 rounded-control px-3 py-2 text-sm ${bulkState.ok ? "bg-primary/10 text-ink" : "border border-danger/40 bg-danger/10 text-danger"}`}
            >
              {bulkState.message}
            </p>
          )}
        </form>
      )}

      {recorded === 0 ? (
        <p className="mt-4 rounded-control border border-dashed border-hairline bg-surface-2/40 px-4 py-6 text-center text-sm text-ink-muted">
          Nobody is named on this roster yet.
          {canEdit ? " Paste the register above, or find people one at a time." : " The facilitator who ran it can record them."}
        </p>
      ) : (
        <div className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Named on the roster ({recorded})
            </h3>
            {recorded > 6 && (
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
                <input
                  type="search"
                  value={rosterQuery}
                  onChange={(event) => setRosterQuery(event.target.value)}
                  placeholder="Filter this roster…"
                  aria-label="Filter the roster"
                  className="w-full rounded-control border border-hairline bg-surface py-1.5 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
              </div>
            )}
          </div>

          {canEdit && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-control border border-hairline bg-surface-2/60 px-3 py-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-muted">
                <input
                  type="checkbox"
                  className="accent-primary"
                  checked={selected.length === recorded && recorded > 0}
                  onChange={(event) => setSelected(event.target.checked ? attendees.map((entry) => entry.userId) : [])}
                  aria-label="Select everybody on the roster"
                />
                {selected.length === 0 ? "Select all" : `${selected.length} selected`}
              </label>
              <form action={removeTrainingParticipantsAction}>
                <input type="hidden" name="trainingId" value={trainingId} />
                <input type="hidden" name="userIds" value={selected.join(",")} />
                <Button type="submit" size="sm" variant="danger" disabled={selected.length === 0}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  Remove selected
                </Button>
              </form>
            </div>
          )}

          {/* Wide screens: a table, because a roster is read down a column. */}
          <div className="mt-2 hidden overflow-hidden rounded-control border border-hairline md:block">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">People named on this training&apos;s attendance roster</caption>
              <thead>
                <tr className="bg-surface-2/60 text-xs uppercase tracking-wide text-ink-muted">
                  {canEdit && <th scope="col" className="w-10 px-3 py-2"><span className="sr-only">Select</span></th>}
                  <th scope="col" className="px-3 py-2 font-semibold">Staff member</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Posting</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Recorded</th>
                  {canEdit && <th scope="col" className="px-3 py-2 text-right font-semibold"><span className="sr-only">Actions</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {visible.map((entry) => (
                  <tr key={entry.participantId} className="align-top">
                    {canEdit && (
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          className="mt-0.5 accent-primary"
                          checked={selected.includes(entry.userId)}
                          onChange={() => setSelected((current) => toggle(current, entry.userId))}
                          aria-label={`Select ${entry.fullName}`}
                        />
                      </td>
                    )}
                    <td className="px-3 py-2">
                      <p className="font-semibold text-ink">{entry.fullName}</p>
                      <p className="font-mono text-xs text-ink-muted">{entry.staffId}</p>
                    </td>
                    <td className="px-3 py-2 text-ink-muted">
                      {[entry.grade, entry.facilityName, entry.districtName].filter(Boolean).join(" · ") || "Not recorded"}
                    </td>
                    <td className="px-3 py-2 text-xs text-ink-muted">
                      {formatDate(new Date(entry.recordedAtLabel))}
                      {entry.recordedByName && <span className="block">by {entry.recordedByName}</span>}
                    </td>
                    {canEdit && (
                      <td className="px-3 py-2 text-right">
                        <RemoveOne trainingId={trainingId} entry={entry} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phones: cards, because a table would scroll sideways. */}
          <ul className="mt-2 divide-y divide-hairline overflow-hidden rounded-control border border-hairline md:hidden">
            {visible.map((entry) => (
              <li key={entry.participantId} className="flex items-start gap-3 px-3 py-2.5">
                {canEdit && (
                  <input
                    type="checkbox"
                    className="mt-1 accent-primary"
                    checked={selected.includes(entry.userId)}
                    onChange={() => setSelected((current) => toggle(current, entry.userId))}
                    aria-label={`Select ${entry.fullName}`}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{entry.fullName}</p>
                  <p className="truncate font-mono text-xs text-ink-muted">{entry.staffId}</p>
                  <p className="mt-0.5 truncate text-xs text-ink-muted">
                    {[entry.grade, entry.facilityName].filter(Boolean).join(" · ") || "Posting not recorded"}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Recorded {formatDate(new Date(entry.recordedAtLabel))}
                    {entry.recordedByName ? ` by ${entry.recordedByName}` : ""}
                  </p>
                </div>
                {canEdit && <RemoveOne trainingId={trainingId} entry={entry} compact />}
              </li>
            ))}
          </ul>

          {visible.length === 0 && (
            <p className="mt-3 text-sm text-ink-muted">Nobody on this roster matches “{rosterQuery}”.</p>
          )}
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, tone = "quiet" }: { label: string; value: string; tone?: "quiet" | "warning" }) {
  return (
    <div className="rounded-control border border-hairline bg-surface-2/50 px-3 py-2">
      <dt className="text-[0.7rem] font-semibold uppercase tracking-wide text-ink-muted">{label}</dt>
      <dd className={`mt-0.5 text-lg font-bold tabular-nums ${tone === "warning" ? "text-warn" : "text-ink"}`}>
        {value}
      </dd>
    </div>
  );
}

function RemoveOne({ trainingId, entry, compact }: { trainingId: string; entry: RosterEntry; compact?: boolean }) {
  return (
    <form action={removeTrainingParticipantsAction} className={compact ? "shrink-0" : undefined}>
      <input type="hidden" name="trainingId" value={trainingId} />
      <input type="hidden" name="userIds" value={entry.userId} />
      <button
        type="submit"
        className="inline-flex items-center gap-1 rounded-control px-2 py-1 text-xs font-semibold text-ink-muted hover:bg-danger/10 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        aria-label={`Remove ${entry.fullName} from the roster`}
      >
        <UserMinus className="h-3.5 w-3.5" aria-hidden />
        <span className={compact ? "sr-only" : undefined}>Remove</span>
      </button>
    </form>
  );
}

/**
 * Find one person in the directory and add them.
 *
 * Search only over people who can actually be added: active staff in the live
 * region, minus whoever is already on the roster. Offering somebody who would
 * then fail is not a search result, it is a trap.
 */
function FindPeopleDialog({
  trainingId,
  onAdd,
  pending,
}: {
  trainingId: string;
  onAdd: (formData: FormData) => void;
  pending: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<RosterCandidate[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [added, setAdded] = useState<string[]>([]);

  async function run(value: string) {
    setQuery(value);
    setMessage(null);
    if (value.trim().length < 2) {
      setItems([]);
      return;
    }
    setLoading(true);
    const result = await searchRosterCandidatesAction(trainingId, value);
    setLoading(false);
    setItems(result.ok ? result.items : []);
    setMessage(result.ok ? null : result.message);
  }

  return (
    <>
      <Button type="button" size="sm" variant="secondary" onClick={() => setOpen(true)}>
        <UserPlus className="h-4 w-4" aria-hidden />
        Find people
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            setQuery("");
            setItems([]);
            setAdded([]);
          }
        }}
        size="md"
        title="Add people from the staff directory"
        description="Only active staff in the live service area, and nobody already on this roster, are offered."
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => run(event.target.value)}
              placeholder="Name or employee number…"
              aria-label="Search the staff directory"
              className={`${inputClass} pl-9`}
              autoComplete="off"
            />
          </div>

          {message && <p role="alert" className="text-sm text-danger">{message}</p>}
          {loading && (
            <p className="flex items-center gap-2 text-sm text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Searching the directory…
            </p>
          )}
          {!loading && query.trim().length >= 2 && items.length === 0 && !message && (
            <p className="text-sm text-ink-muted">
              No match among active staff in the service area — or everybody matching is already on the roster.
            </p>
          )}

          {items.length > 0 && (
            <ul className="divide-y divide-hairline overflow-hidden rounded-control border border-hairline">
              {items.map((candidate) => (
                <li key={candidate.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{candidate.fullName}</p>
                    <p className="truncate text-xs text-ink-muted">
                      {[candidate.staffId, candidate.grade, candidate.facilityName, candidate.districtName]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  {added.includes(candidate.id) ? (
                    <span className="shrink-0 text-xs font-semibold text-primary">Added</span>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={pending}
                      onClick={() => {
                        const data = new FormData();
                        data.set("trainingId", trainingId);
                        data.set("userId", candidate.id);
                        onAdd(data);
                        setAdded((current) => [...current, candidate.id]);
                      }}
                    >
                      <Check className="h-4 w-4" aria-hidden />
                      Add
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Dialog>
    </>
  );
}
