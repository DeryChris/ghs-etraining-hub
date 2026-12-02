/**
 * How an audit action reads, in the words and colours of the interface.
 *
 * The trail stores SCREAMING_SNAKE names because they are stable identifiers;
 * nobody wants to read `TRAINING_SESSION_UPDATED` in a table. These rules are deliberately
 * suffix-based and total — an action this file has never seen still gets a
 * label, so a new capability can never render as a blank cell.
 *
 * Pure: no database, no React.
 */

export const AUDIT_TONES = ["create", "update", "remove", "access", "other"] as const;
export type AuditTone = (typeof AUDIT_TONES)[number];

export interface AuditActionRead {
  /** What happened, in a verb a person uses: "Changed", "Withdrawn", "Read". */
  label: string;
  tone: AuditTone;
}

const RULES: { suffix: RegExp; label: string; tone: AuditTone }[] = [
  { suffix: /(_VIEWED|_READ|_EXPORTED|_DOWNLOADED|_VERIFIED|_SEARCHED|_OPENED)$/, label: "Read", tone: "access" },
  { suffix: /(_CREATED|_ADDED|_ISSUED|_REGISTERED|_SENT|_PUBLISHED|_SCHEDULED)$/, label: "Created", tone: "create" },
  { suffix: /(_UPDATED|_SET|_CHANGED|_SAVED|_RENAMED|_EDITED|_ASSIGNED|_APPROVED|_REVIEWED|_PUBLISHED|_RESTORED|_REACTIVATED|_RESET|_ACKNOWLEDGED)$/, label: "Changed", tone: "update" },
  { suffix: /(_CLEARED|_DEACTIVATED|_ARCHIVED|_REMOVED|_DELETED|_REVOKED|_SUSPENDED|_WITHDRAWN|_REJECTED|_CANCELLED)$/, label: "Withdrawn", tone: "remove" },
];

/** The verb and tone for one action name. */
export function readAuditAction(action: string): AuditActionRead {
  for (const rule of RULES) {
    if (rule.suffix.test(action)) return { label: rule.label, tone: rule.tone };
  }
  return { label: "Recorded", tone: "other" };
}

/** `TRAINING_SESSION_UPDATED` → `Training session updated`, for the detail panel. */
export function humanizeAuditAction(action: string): string {
  const words = action.toLowerCase().replaceAll("_", " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The entity, named the way the rest of the interface names it. Anything not
 * listed is de-underscored rather than hidden: an unknown table is still a fact
 * worth showing.
 */
const ENTITY_LABELS: Record<string, string> = {
  user: "Staff account",
  users: "Staff account",
  training_session: "Training",
  training_sessions: "Training",
  notification: "Notice",
  notifications: "Notice",
  programme_field: "Programme Area",
  programme_fields: "Programme Area",
  programme_area: "Programme Field",
  programme_areas: "Programme Field",
  system_settings: "Settings",
  maintenance_banner: "Maintenance banner",
  audit_log: "Audit trail",
  district: "District",
  facility: "Facility",
  complaint: "Complaint",
  material: "Training material",
};

export function entityLabel(entity: string): string {
  return ENTITY_LABELS[entity] ?? humanizeAuditAction(entity);
}
