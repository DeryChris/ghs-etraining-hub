"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { Check, ClipboardPaste, Search, Trash2, UserMinus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActionToast } from "@/components/ui/toast";
import {
  addTrainingParticipantAction,
  bulkAddTrainingParticipantsAction,
  removeTrainingParticipantsAction,
  searchRosterCandidatesAction,
  type RosterActionState,
} from "@/lib/server/actions/training-roster";
import type { RosterCandidate, RosterEntry } from "@/lib/server/training-roster";
import { describeParsedStaffIds, parseStaffIdList } from "@/lib/roster-import";

/**
 * Record who was in the room.
 *
 * The register already carries a head count. This panel turns the training into a
 * list of named people, which is the only thing that lets a notice reach "everyone
 * who attended" — and, later, credit attendance to a person rather than a number.
 *
 * Nobody should have to retype forty six-digit numbers, so there are three ways
 * in: paste the column, tick people out of a search, or add them one at a time.
 * All three end in the same server action, which is where the rules live.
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

  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<RosterCandidate[]>([]);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();

  const [paste, setPaste] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);

  const parsed = useMemo(() => (paste.trim() ? parseStaffIdList(paste) : null), [paste]);
  const parsedNote = parsed ? describeParsedStaffIds(parsed) : null;

  const rosterIds = new Set(attendees.map((entry) => entry.userId));
  const recorded = attendees.length;
  const gap = attendeeCount !== null && attendeeCount !== recorded ? attendeeCount - recorded : 0;

  function runSearch(value: string) {
    setQuery(value);
    setPicked([]);
    if (value.trim().length < 2) {
      setCandidates([]);
      setSearchMessage(null);
      return;
    }
    startSearch(async () => {
      const result = await searchRosterCandidatesAction(trainingId, value);
      setCandidates(result.ok ? result.items.filter((item) => !rosterIds.has(item.id)) : []);
      setSearchMessage(result.ok ? null : result.message);
    });
  }

  function toggle(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((value) => value !== id) : [...list, id];
  }

  return (
    <section id="attendance" aria-labelledby="training-attendance-heading" className="rounded-card border border-hairline bg-surface p-6 shadow-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="training-attendance-heading" className="flex items-center gap-2 text-sm font-bold text-ink">
            <Users className="h-4 w-4 text-primary" aria-hidden />
            Attendance roster
          </h2>
          <p className="mt-1 max-w-[70ch] text-sm leading-relaxed text-ink-muted">
            The register recorded{" "}
            <span className="font-semibold text-ink">
              {attendeeCount === null ? "no head count" : `${attendeeCount} ${attendeeCount === 1 ? "attendee" : "attendees"}`}
            </span>
            ; this roster names <span className="font-semibold text-ink">{recorded}</span>. A named roster is what lets a
            notice reach everyone who attended.
          </p>
        </div>
        <span className="rounded-[var(--radius-pill)] bg-surface-2 px-3 py-1 text-xs font-semibold tabular-nums text-ink-muted">
          {recorded} on the roster
        </span>
      </div>

      {gap !== 0 && (
        <p className="mt-3 rounded-control border border-hairline bg-surface-2 px-3 py-2 text-xs leading-relaxed text-ink-muted">
          {gap > 0
            ? `${gap} more ${gap === 1 ? "person" : "people"} were counted at the session than are named here. Paste the register below, or leave the count as the record — nothing is invented on their behalf.`
            : `${Math.abs(gap)} more ${Math.abs(gap) === 1 ? "person is" : "people are"} named than the register counted. Correct whichever record is wrong; both are kept.`}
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
            Employee numbers, one per line or separated by commas — straight from the column in the spreadsheet. Repeats
            are folded away; anything that is not an employee number is reported rather than guessed at.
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
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-ink-muted">
              {parsed
                ? `${parsed.ids.length} number${parsed.ids.length === 1 ? "" : "s"} ready${parsedNote ? ` · ${parsedNote}` : ""}`
                : "Nothing pasted yet."}
            </p>
            <div className="flex items-center gap-2">
              {paste.length > 0 && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setPaste("")}>
                  Clear
                </Button>
              )}
              <Button type="submit" size="sm" disabled={bulkPending || !parsed || parsed.ids.length === 0}>
                <Check className="h-4 w-4" aria-hidden />
                {bulkPending ? "Adding…" : "Add from list"}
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
          {canEdit ? " Paste the register above, or search for people below." : " The facilitator who ran it can record them."}
        </p>
      ) : (
        <div className="mt-4 rounded-control border border-hairline">
          {canEdit && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface-2/60 px-3 py-2">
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
          <ul className="divide-y divide-hairline">
            {attendees.map((entry) => (
              <li key={entry.participantId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2">
                <div className="flex min-w-0 items-start gap-2">
                  {canEdit && (
                    <input
                      type="checkbox"
                      className="mt-1 accent-primary"
                      checked={selected.includes(entry.userId)}
                      onChange={() => setSelected((current) => toggle(current, entry.userId))}
                      aria-label={`Select ${entry.fullName}`}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{entry.fullName}</p>
                    <p className="truncate text-xs text-ink-muted">
                      {[entry.staffId, entry.grade, entry.facilityName, entry.districtName].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </div>
                {canEdit && (
                  <form action={removeTrainingParticipantsAction}>
                    <input type="hidden" name="trainingId" value={trainingId} />
                    <input type="hidden" name="userIds" value={entry.userId} />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-control px-2 py-1 text-xs font-semibold text-ink-muted hover:bg-danger/10 hover:text-danger"
                      aria-label={`Remove ${entry.fullName} from the roster`}
                    >
                      <UserMinus className="h-3.5 w-3.5" aria-hidden />
                      Remove
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {canEdit && (
        <div className="mt-5 space-y-3 border-t border-hairline pt-4">
          <label htmlFor="roster-search" className="block text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Search the staff directory
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input
              id="roster-search"
              type="search"
              value={query}
              onChange={(event) => runSearch(event.target.value)}
              placeholder="Name or employee number…"
              className="w-full rounded-control border border-hairline bg-surface py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              autoComplete="off"
            />
          </div>

          {searchMessage && <p role="alert" className="text-sm text-danger">{searchMessage}</p>}

          {query.trim().length >= 2 && (
            <div className="rounded-control border border-hairline">
              {searching && <p className="px-3 py-3 text-sm text-ink-muted">Searching the staff directory…</p>}
              {!searching && candidates.length === 0 && (
                <p className="px-3 py-3 text-sm text-ink-muted">
                  No match among active staff in the Upper West service area — or everybody matching is already on the roster.
                </p>
              )}
              {!searching && candidates.length > 0 && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface-2/60 px-3 py-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-muted">
                      <input
                        type="checkbox"
                        className="accent-primary"
                        checked={picked.length === candidates.length && candidates.length > 0}
                        onChange={(event) => setPicked(event.target.checked ? candidates.map((item) => item.id) : [])}
                        aria-label="Select all search results"
                      />
                      {picked.length === 0 ? "Select all results" : `${picked.length} selected`}
                    </label>
                    <form action={bulkAction} className="contents">
                      <input type="hidden" name="trainingId" value={trainingId} />
                      <input type="hidden" name="userIds" value={picked.join(",")} />
                      <Button type="submit" size="sm" variant="secondary" disabled={picked.length === 0 || bulkPending}>
                        <Check className="h-3.5 w-3.5" aria-hidden />
                        Add {picked.length > 0 ? `${picked.length} ` : ""}selected
                      </Button>
                    </form>
                  </div>
                  {candidates.map((candidate) => (
                    <div
                      key={candidate.id}
                      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-hairline px-3 py-2 last:border-b-0"
                    >
                      <div className="flex min-w-0 items-start gap-2">
                        <input
                          type="checkbox"
                          className="mt-1 accent-primary"
                          checked={picked.includes(candidate.id)}
                          onChange={() => setPicked((current) => toggle(current, candidate.id))}
                          aria-label={`Select ${candidate.fullName}`}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{candidate.fullName}</p>
                          <p className="truncate text-xs text-ink-muted">
                            {[candidate.staffId, candidate.grade, candidate.facilityName, candidate.districtName].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                      </div>
                      <form action={singleAction}>
                        <input type="hidden" name="trainingId" value={trainingId} />
                        <input type="hidden" name="userId" value={candidate.id} />
                        <Button type="submit" size="sm" variant="ghost" disabled={singlePending}>
                          <Check className="h-4 w-4" aria-hidden />
                          Add
                        </Button>
                      </form>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
