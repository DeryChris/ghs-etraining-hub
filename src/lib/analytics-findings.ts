/**
 * Operational findings, derived only from figures that actually exist.
 *
 * The temptation on a dashboard is a sentence like "clinical care is thriving",
 * which is unsupportable from a table of counts. Every statement here is a
 * restatement of a number the reader can go and check, and nothing is produced
 * when the number is missing — an empty panel is more honest than an invented
 * insight.
 *
 * Pure, so the wording and the conditions can be tested without a database.
 */

export type FindingTone = "good" | "watch" | "neutral";

export interface Finding {
  tone: FindingTone;
  text: string;
}

export interface FindingsInput {
  /** Training records created inside the period. */
  created: number;
  held: number;
  cancelled: number;
  /** Same figures for the comparison period, when one exists. */
  previousCreated: number | null;
  attendees: number;
  heldWithoutCount: number;
  /** Published materials in scope with no recorded open in the period. */
  publishedWithoutOpens: number;
  published: number;
  /** Districts in the service region with no training record in the period. */
  districtsWithoutTraining: number | null;
  /** Programme Fields in scope with neither a training record nor a published material. */
  fieldsWithoutAnything: number | null;
}

function percentChange(current: number, previous: number): number {
  return ((current - previous) / previous) * 100;
}

function whole(value: number): string {
  return value.toLocaleString("en-GB");
}

function plural(value: number, one: string, many: string): string {
  return `${whole(value)} ${value === 1 ? one : many}`;
}

export function deriveFindings(input: FindingsInput): Finding[] {
  const findings: Finding[] = [];

  if (input.previousCreated !== null) {
    const previous = input.previousCreated;
    if (previous === 0 && input.created > 0) {
      findings.push({
        tone: "good",
        text: `${plural(input.created, "training record was", "training records were")} created — the previous period had none.`,
      });
    } else if (previous > 0 && input.created !== previous) {
      const change = percentChange(input.created, previous);
      const direction = change > 0 ? "more" : "fewer";
      findings.push({
        tone: change > 0 ? "good" : "neutral",
        text: `${plural(input.created, "record", "records")} created this period — ${Math.abs(Math.round(change))}% ${direction} than the ${plural(previous, "record", "records")} before it.`,
      });
    }
  }

  if (input.cancelled > 0) {
    findings.push({
      tone: "watch",
      text: `${plural(input.cancelled, "record is", "records are")} marked cancelled in this period.`,
    });
  }

  if (input.heldWithoutCount > 0) {
    findings.push({
      tone: "watch",
      text: `${plural(input.heldWithoutCount, "held training has", "held trainings have")} no attendee count recorded.`,
    });
  }

  if (input.published > 0 && input.publishedWithoutOpens > 0) {
    findings.push({
      tone: "watch",
      text: `${plural(input.publishedWithoutOpens, "published material", "published materials")} were not opened at all in this period.`,
    });
  }

  if (input.districtsWithoutTraining !== null && input.districtsWithoutTraining > 0) {
    findings.push({
      tone: "neutral",
      text: `${plural(input.districtsWithoutTraining, "district has", "districts have")} no training record in this period.`,
    });
  }

  if (input.fieldsWithoutAnything !== null && input.fieldsWithoutAnything > 0) {
    findings.push({
      tone: "neutral",
      text: `${plural(input.fieldsWithoutAnything, "Programme Field has", "Programme Fields have")} neither a training record nor a published material.`,
    });
  }

  if (findings.length === 0) {
    findings.push({
      tone: "neutral",
      text:
        input.held > 0
          ? `${plural(input.held, "training was", "trainings were")} held in this period, and every held record carries an attendee count.`
          : "Nothing was recorded in this period yet.",
    });
  }

  return findings.slice(0, 5);
}
