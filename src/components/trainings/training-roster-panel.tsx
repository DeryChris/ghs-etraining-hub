"use client";

import { useActionState, useOptimistic, useState, useTransition } from "react";
import { Check, Search, UserMinus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  addTrainingParticipantAction,
  removeTrainingParticipantAction,
  searchRosterCandidatesAction,
  type RosterActionState,
} from "@/lib/server/actions/training-roster";
import type { RosterCandidate, RosterEntry } from "@/lib/server/training-roster";

/**
 * Record who was in the room.
 *
 * The register already carries a head count. This panel turns the training into a
 * list of named people, which is the only thing that lets a notice reach "everyone
 * who attended" — and, later, credit attendance to a person rather than a number.
 *
 * Who may change it is decided on the server (the facilitator whose programme
 * grants cover the training, or an administrator); `canEdit` here only decides
 * whether to draw the controls.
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
  const [state, addAction, addPending] = useActionState(addTrainingParticipantAction, initialState);
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<RosterCandidate[]>([]);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();
  const [removing, startRemove] = useTransition();

  const [roster, addOptimistic] = useOptimistic(
    attendees,
    (current, removedUserId: string) => current.filter((entry) => entry.userId !== removedUserId),
  );

  const rosterIds = new Set(roster.map((entry) => entry.userId));
  const recorded = roster.length;
  const gap = attendeeCount !== null && attendeeCount !== recorded ? attendeeCount - recorded : 0;

  function runSearch(value: string) {
    setQuery(value);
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

  function remove(userId: string) {
    startRemove(async () => {
      addOptimistic(userId);
      const data = new FormData();
      data.set("trainingId", trainingId);
      data.set("userId", userId);
      await removeTrainingParticipantAction(data);
    });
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
            ? `${gap} more ${gap === 1 ? "person" : "people"} were counted at the session than are named here. Add them below, or leave the count as the record — nothing is invented on their behalf.`
            : `${Math.abs(gap)} more ${Math.abs(gap) === 1 ? "person is" : "people are"} named than the register counted. Correct whichever record is wrong; both are kept.`}
        </p>
      )}

      {state.message && (
        <p
          role="status"
          className={`mt-3 rounded-control px-3 py-2 text-sm ${state.ok ? "bg-primary/10 text-ink" : "border border-danger/40 bg-danger/10 text-danger"}`}
        >
          {state.message}
        </p>
      )}

      {roster.length === 0 ? (
        <p className="mt-4 rounded-control border border-dashed border-hairline bg-surface-2/40 px-4 py-6 text-center text-sm text-ink-muted">
          Nobody is named on this roster yet.
          {canEdit ? " Search for the people who were in the room." : " The facilitator who ran it can record them."}
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-hairline rounded-control border border-hairline">
          {roster.map((entry) => (
            <li key={entry.participantId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{entry.fullName}</p>
                <p className="truncate text-xs text-ink-muted">
                  {[entry.staffId, entry.grade, entry.facilityName, entry.districtName].filter(Boolean).join(" · ")}
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => remove(entry.userId)}
                  disabled={removing}
                  className="inline-flex items-center gap-1 rounded-control px-2 py-1 text-xs font-semibold text-ink-muted hover:bg-danger/10 hover:text-danger disabled:opacity-50"
                  aria-label={`Remove ${entry.fullName} from the roster`}
                >
                  <UserMinus className="h-3.5 w-3.5" aria-hidden />
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit && (
        <div className="mt-5 space-y-3 border-t border-hairline pt-4">
          <label htmlFor="roster-search" className="block text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Add someone who attended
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
              {!searching &&
                candidates.map((candidate) => (
                  <form
                    key={candidate.id}
                    action={addAction}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-hairline px-3 py-2 last:border-b-0"
                  >
                    <input type="hidden" name="trainingId" value={trainingId} />
                    <input type="hidden" name="userId" value={candidate.id} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{candidate.fullName}</p>
                      <p className="truncate text-xs text-ink-muted">
                        {[candidate.staffId, candidate.grade, candidate.facilityName, candidate.districtName].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <Button type="submit" size="sm" variant="secondary" disabled={addPending}>
                      <Check className="h-4 w-4" aria-hidden />
                      Add
                    </Button>
                  </form>
                ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
