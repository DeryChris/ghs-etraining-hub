import { CalendarRange, Clock, MapPin, Paperclip, Users } from "lucide-react";

/**
 * Five facts, read at a glance, under the title.
 *
 * The attendance tile is the one that matters. The page used to print "Not
 * recorded" for the head count whenever the training was not marked as held, even
 * when a count was saved — while the roster panel printed the same field. Two
 * sections contradicting each other about one column is how a reader stops
 * trusting both, so the number is shown whenever it exists and the status is left
 * to say whether the event happened.
 *
 * The count and the named roster are never added up or substituted for each
 * other: twenty people at a session is not twenty identified staff, and the tile
 * says both.
 */
export function TrainingSnapshot({
  durationText,
  attendeeCount,
  namedCount,
  resourceCount,
  place,
  year,
}: {
  durationText: string | null;
  attendeeCount: number | null;
  namedCount: number;
  resourceCount: number;
  place: string;
  year: number;
}) {
  const attendees =
    attendeeCount === null
      ? { value: "Not recorded", note: namedCount === 1 ? "1 named on the roster" : `${namedCount} named on the roster` }
      : {
          value: `${attendeeCount.toLocaleString("en-GB")} recorded`,
          note:
            namedCount === 0
              ? "none named on the roster yet"
              : `${namedCount} named on the roster`,
        };

  const tiles = [
    { icon: Clock, label: "Duration", value: durationText ?? "Not recorded", note: null },
    { icon: Users, label: "Attendees", value: attendees.value, note: attendees.note },
    {
      icon: Paperclip,
      label: "Resources",
      value: resourceCount === 0 ? "None attached" : `${resourceCount} file${resourceCount === 1 ? "" : "s"}`,
      note: null,
    },
    { icon: MapPin, label: "Location", value: place || "Not recorded", note: null },
    { icon: CalendarRange, label: "Year", value: String(year), note: null },
  ] as const;

  return (
    <section aria-label="Training at a glance">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-card border border-hairline bg-surface p-3.5 shadow-panel">
            <dt className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted">
              <tile.icon className="h-3.5 w-3.5 text-primary" aria-hidden />
              {tile.label}
            </dt>
            <dd className="mt-1.5 text-sm font-semibold leading-snug text-ink">{tile.value}</dd>
            {tile.note && <dd className="mt-0.5 text-xs leading-relaxed text-ink-muted">{tile.note}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}
