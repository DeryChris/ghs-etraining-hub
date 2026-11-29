"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import {
  Building2,
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Eye,
  FileText,
  Filter,
  Layers3,
  MapPin,
  Megaphone,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { hintClass, inputClass, labelClass } from "@/components/ui/input";
import { PriorityChip } from "@/components/ui/priority-chip";
import { notificationTypeLabel, PRIORITY_LABELS, ROLE_LABELS, type PriorityLevel } from "@/lib/labels";
import {
  audienceGroupAllowedForRole,
  noticeAudienceSchema,
  type NoticeAudience,
  type NoticeAudienceGroup,
} from "@/lib/notice-audience";
import type { Role } from "@/lib/rbac/capabilities";
import { formatDateTime } from "@/lib/format";
import type {
  ManagedNoticeRow,
  NoticeDraftRow,
  NoticeHistoryFilters,
  NoticeOverviewStats,
} from "@/lib/server/notice-queries";
import type {
  AudienceRecipientPreview,
  NoticeAudiencePreview,
  NoticeComposerOptions,
  NoticeProgrammeFieldOption,
} from "@/lib/server/notice-audience";
import {
  deleteNoticeDraftAction,
  getNoticeAuditHistoryAction,
  getNoticeRecipientSummaryAction,
  getSelectedNoticeRecipientsAction,
  publishNoticeAction,
  resolveNoticeAudienceAction,
  saveNoticeDraftAction,
  searchNoticeRecipientsAction,
  withdrawNoticeAction,
} from "@/lib/server/actions/notices";

const NOTICE_TYPES = [
  { value: "MATERIAL_UPDATE", label: "Material update" },
  { value: "SYSTEM_MAINTENANCE", label: "Service notice / system maintenance" },
  { value: "TRAINING_PUBLISHED", label: "Training announcement" },
] as const;

const NOTICE_PRIORITIES: PriorityLevel[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const HISTORY_STATUSES = ["all", "published", "expired", "withdrawn"] as const;
type NoticeTab = "overview" | "create" | "sent" | "drafts";
type ComposerStep = 1 | 2 | 3;
type NoticeType = (typeof NOTICE_TYPES)[number]["value"];
type RecipientLabel = AudienceRecipientPreview;
type RecipientSummaryResult = Awaited<ReturnType<typeof getNoticeRecipientSummaryAction>>;
type AuditHistoryResult = Awaited<ReturnType<typeof getNoticeAuditHistoryAction>>;

interface ComposerState {
  draftId: string | null;
  title: string;
  body: string;
  type: NoticeType;
  priority: PriorityLevel;
  expiresInDays: number | null;
  audience: NoticeAudience;
}

interface NoticeManagementCentreProps {
  role: Role;
  senderName: string;
  options: NoticeComposerOptions;
  stats: NoticeOverviewStats;
  sent: { items: ManagedNoticeRow[]; total: number; page: number; pageCount: number };
  drafts: NoticeDraftRow[];
  historyFilters: NoticeHistoryFilters;
  initialTab: NoticeTab;
}

function emptyComposer(): ComposerState {
  return {
    draftId: null,
    title: "",
    body: "",
    type: "MATERIAL_UPDATE",
    priority: "MEDIUM",
    expiresInDays: null,
    audience: { groups: [] },
  };
}

function newAudienceGroup(type: NoticeAudienceGroup["type"]): NoticeAudienceGroup {
  if (type === "geography") return { type, allRegion: false, districtIds: [], grades: [], directorates: [] };
  if (type === "programme") return { type, programmeFieldIds: [] };
  if (type === "facility") return { type, facilityIds: [], subDistrictIds: [] };
  if (type === "unit") return { type, facilityIds: [] };
  if (type === "training") return { type, trainingSessionIds: [] };
  return { type: "individuals", userIds: [] };
}

function prettyGroupType(type: NoticeAudienceGroup["type"]): string {
  if (type === "geography") return "Organisation & staff categories";
  if (type === "programme") return "Programme Field cohort";
  if (type === "facility") return "Facility or sub-district";
  if (type === "unit") return "Authorised unit";
  if (type === "training") return "Training participants";
  return "Selected individuals";
}

function formatCount(count: number): string {
  return new Intl.NumberFormat().format(count);
}

function dateForInput(value: string | undefined): string {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

function historyHref(filters: NoticeHistoryFilters, page: number): string {
  const params = new URLSearchParams();
  params.set("tab", "sent");
  if (filters.q) params.set("q", filters.q);
  if (filters.type) params.set("type", filters.type);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.status && filters.status !== "all") params.set("status", filters.status);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (page > 1) params.set("page", String(page));
  return `/notices?${params.toString()}#sent`;
}

function messageClass(isError: boolean): string {
  return isError
    ? "border-danger/40 bg-danger/10 text-danger"
    : "border-primary/30 bg-primary/10 text-primary";
}

function Panel({ title, description, children, className = "" }: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-card border border-hairline bg-surface shadow-panel ${className}`}>
      <div className="border-b border-hairline px-4 py-4 sm:px-5">
        <h2 className="text-base font-bold text-ink">{title}</h2>
        {description && <p className="mt-1 text-sm leading-relaxed text-ink-muted">{description}</p>}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

function SummaryCard({ label, value, detail, icon: Icon }: {
  label: string;
  value: number;
  detail: string;
  icon: typeof Megaphone;
}) {
  return (
    <div className="flex min-h-28 items-start justify-between gap-3 rounded-card border border-hairline bg-surface p-4 shadow-panel">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{label}</p>
        <p className="mt-2 text-2xl font-bold tabular-nums text-ink">{formatCount(value)}</p>
        <p className="mt-1 text-xs text-ink-muted">{detail}</p>
      </div>
      <span className="rounded-control bg-primary/10 p-2 text-primary"><Icon className="h-4 w-4" aria-hidden /></span>
    </div>
  );
}

/**
 * A multi-select over stable IDs.
 *
 * Names are for reading and IDs are for sending: two facilities can share a
 * name across districts, so the checkbox carries the row's ID and the label
 * carries enough geography to tell them apart.
 */
function IdCheckList({
  title,
  options,
  selected,
  onChange,
  help,
}: {
  title: string;
  options: Array<{ id: string; label: string }>;
  selected: string[];
  onChange: (ids: string[]) => void;
  help?: string;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = needle ? options.filter((option) => option.label.toLowerCase().includes(needle)) : options;
  return (
    <div>
      <p className={labelClass}>{title}</p>
      {options.length === 0 ? (
        <p className="text-sm text-ink-muted">Nothing to choose from in your scope yet.</p>
      ) : (
        <>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Filter ${title.toLowerCase()}…`}
            className={inputClass}
            aria-label={`Filter ${title}`}
          />
          <div className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-control border border-hairline bg-surface p-2">
            {visible.slice(0, 200).map((option) => (
              <label key={option.id} className="flex cursor-pointer items-start gap-2 rounded px-1 py-1 text-sm hover:bg-surface-2">
                <input
                  type="checkbox"
                  checked={selected.includes(option.id)}
                  onChange={(event) =>
                    onChange(event.target.checked ? [...selected, option.id] : selected.filter((id) => id !== option.id))
                  }
                  className="mt-0.5 accent-primary"
                />
                <span className="text-ink">{option.label}</span>
              </label>
            ))}
            {visible.length === 0 && <p className="px-1 py-2 text-sm text-ink-muted">No match.</p>}
            {visible.length > 200 && <p className="px-1 py-1 text-xs text-ink-muted">Showing the first 200 matches — narrow the filter.</p>}
          </div>
        </>
      )}
      {help && <p className={hintClass}>{help}</p>}
    </div>
  );
}

function CheckList({
  title,
  options,
  selected,
  onChange,
  help,
}: {
  title: string;
  options: string[];
  selected: string[];
  onChange: (values: string[]) => void;
  help?: string;
}) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLocaleLowerCase();
  const visible = options.filter((option) => option.toLocaleLowerCase().includes(normalized));
  return (
    <div className="space-y-2">
      <label className={labelClass}>{title}</label>
      {options.length > 6 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input value={query} onChange={(event) => setQuery(event.target.value)} className={`${inputClass} pl-9`} placeholder={`Search ${title.toLocaleLowerCase()}…`} />
        </div>
      )}
      {visible.length === 0 ? (
        <p className="rounded-control border border-dashed border-hairline px-3 py-4 text-sm text-ink-muted">No directory values are available.</p>
      ) : (
        <div className="grid max-h-48 gap-2 overflow-y-auto rounded-control border border-hairline bg-surface-2/40 p-3 sm:grid-cols-2">
          {visible.map((option) => {
            const checked = selected.includes(option);
            return (
              <label key={option} className="flex cursor-pointer items-start gap-2 rounded-control px-2 py-1.5 text-sm text-ink hover:bg-surface-2">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onChange(checked ? selected.filter((value) => value !== option) : [...selected, option])}
                  className="mt-0.5 accent-primary"
                />
                <span>{option}</span>
              </label>
            );
          })}
        </div>
      )}
      {help && <p className={hintClass}>{help}</p>}
    </div>
  );
}

function ProgrammeFieldPicker({
  options,
  selected,
  onChange,
}: {
  options: NoticeProgrammeFieldOption[];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLocaleLowerCase();
  const filtered = options.filter((option) => `${option.programmeAreaName} ${option.name}`.toLocaleLowerCase().includes(normalized));
  const groups = new Map<string, NoticeProgrammeFieldOption[]>();
  for (const field of filtered) groups.set(field.programmeAreaName, [...(groups.get(field.programmeAreaName) ?? []), field]);
  return (
    <div className="space-y-2">
      <label className={labelClass}>Programme Area → Programme Field</label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
        <input value={query} onChange={(event) => setQuery(event.target.value)} className={`${inputClass} pl-9`} placeholder="Search Programme Areas or Fields…" />
      </div>
      <p className={hintClass}>A Programme Field belongs to a Programme Area. Its existing region, directorate and grade audience settings are applied.</p>
      {options.length === 0 ? (
        <p className="rounded-control border border-dashed border-hairline px-3 py-4 text-sm text-ink-muted">No assigned Programme Fields are available for this account.</p>
      ) : (
        <div className="max-h-72 space-y-3 overflow-y-auto rounded-control border border-hairline bg-surface-2/40 p-3">
          {[...groups.entries()].map(([programmeAreaName, fields]) => (
            <fieldset key={programmeAreaName} className="space-y-1.5">
              <legend className="text-xs font-bold uppercase tracking-wide text-ink-muted">{programmeAreaName}</legend>
              {fields.map((field) => {
                const checked = selected.includes(field.id);
                const cohort = [field.audienceRegion, field.audienceDirectorate, field.audienceGrade].filter(Boolean).join(" · ");
                return (
                  <label key={field.id} className="flex cursor-pointer items-start gap-2 rounded-control px-2 py-2 text-sm text-ink hover:bg-surface-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onChange(checked ? selected.filter((id) => id !== field.id) : [...selected, field.id])}
                      className="mt-0.5 accent-primary"
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold">{field.name}</span>
                      <span className="block text-xs text-ink-muted">{cohort ? `Inherited audience: ${cohort}` : "No extra cohort restrictions"}</span>
                    </span>
                  </label>
                );
              })}
            </fieldset>
          ))}
          {filtered.length === 0 && <p className="px-2 py-3 text-sm text-ink-muted">No matching Programme Fields.</p>}
        </div>
      )}
    </div>
  );
}

function IndividualPicker({
  group,
  onChange,
  selectedRecipients,
  onSelected,
}: {
  group: Extract<NoticeAudienceGroup, { type: "individuals" }>;
  onChange: (group: NoticeAudienceGroup) => void;
  selectedRecipients: Map<string, RecipientLabel>;
  onSelected: (recipient: RecipientLabel) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<RecipientLabel[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const response = await searchNoticeRecipientsAction(query);
      if (!response.ok) {
        setError(response.message);
        setResults([]);
      } else {
        setResults(response.items);
      }
    });
  }

  const chosen = group.userIds.map((id) => selectedRecipients.get(id)).filter((row): row is RecipientLabel => Boolean(row));
  const missingLabels = group.userIds.length - chosen.length;
  return (
    <div className="space-y-3">
      <p className={hintClass}>Search by staff name, staff ID or verified district. Contact details are not shown.</p>
      <form onSubmit={search} className="flex flex-col gap-2 sm:flex-row">
        <input value={query} onChange={(event) => setQuery(event.target.value)} className={inputClass} placeholder="Search staff directory…" aria-label="Search individual recipients" />
        <Button type="submit" variant="secondary" disabled={pending || query.trim().length < 2}><Search className="h-4 w-4" aria-hidden />Search</Button>
      </form>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {results.length > 0 && (
        <ul className="max-h-64 divide-y divide-hairline overflow-y-auto rounded-control border border-hairline">
          {results.map((recipient) => {
            const selected = group.userIds.includes(recipient.id);
            return (
              <li key={recipient.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{recipient.fullName}</p>
                  <p className="text-xs text-ink-muted">{recipient.staffId}{recipient.districtName ? ` · ${recipient.districtName}` : ""}{recipient.grade ? ` · ${recipient.grade}` : ""}</p>
                </div>
                <Button
                  size="sm"
                  variant={selected ? "ghost" : "secondary"}
                  disabled={selected}
                  onClick={() => {
                    onChange({ ...group, userIds: [...group.userIds, recipient.id] });
                    onSelected(recipient);
                  }}
                >
                  {selected ? <><Check className="h-3.5 w-3.5" aria-hidden />Added</> : <><Plus className="h-3.5 w-3.5" aria-hidden />Add</>}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {group.userIds.length > 0 && (
        <div className="space-y-2 rounded-control border border-hairline bg-surface-2/40 p-3">
          <p className="text-xs font-semibold text-ink">Selected in this group ({group.userIds.length})</p>
          {chosen.map((recipient) => (
            <div key={recipient.id} className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 truncate text-ink">{recipient.fullName} <span className="text-xs text-ink-muted">· {recipient.staffId}</span></span>
              <button type="button" className="rounded-control p-1 text-ink-muted hover:bg-surface hover:text-danger" aria-label={`Remove ${recipient.fullName}`} onClick={() => onChange({ ...group, userIds: group.userIds.filter((id) => id !== recipient.id) })}><X className="h-4 w-4" aria-hidden /></button>
            </div>
          ))}
          {missingLabels > 0 && <p className="text-xs text-warn">{missingLabels} saved recipient name(s) could not be loaded. Re-select eligible staff before publishing.</p>}
        </div>
      )}
    </div>
  );
}

function AudienceGroupEditor({
  group,
  index,
  role,
  options,
  districtName,
  selectedRecipients,
  onChange,
  onRemove,
  onSelectedRecipient,
}: {
  group: NoticeAudienceGroup;
  index: number;
  role: Role;
  options: NoticeComposerOptions;
  districtName: string | null;
  selectedRecipients: Map<string, RecipientLabel>;
  onChange: (group: NoticeAudienceGroup) => void;
  onRemove: () => void;
  onSelectedRecipient: (recipient: RecipientLabel) => void;
}) {
  return (
    <fieldset className="space-y-4 rounded-card border border-hairline bg-surface p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <legend className="font-semibold text-ink">Group {index + 1} · {prettyGroupType(group.type)}</legend>
          <p className={hintClass}>Values inside a group are OR; different conditions are AND.</p>
        </div>
        <button type="button" onClick={onRemove} className="rounded-control p-2 text-ink-muted hover:bg-danger/10 hover:text-danger" aria-label={`Remove audience group ${index + 1}`}><Trash2 className="h-4 w-4" aria-hidden /></button>
      </div>

      {group.type === "geography" && (
        <div className="space-y-4">
          {role === "DISTRICT_HR" ? (
            <div className="rounded-control border border-primary/25 bg-primary/5 px-3 py-3 text-sm text-ink">
              <p className="font-semibold">Sending scope: {districtName ?? "your assigned district"}</p>
              <p className="mt-1 text-xs text-ink-muted">This district boundary is enforced again on the server. It cannot be changed here.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className={labelClass}>Geographic scope · {options.regionName} only</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className={`flex cursor-pointer items-start gap-2 rounded-control border px-3 py-3 text-sm ${group.allRegion ? "border-primary bg-primary/5" : "border-hairline bg-surface"}`}>
                  <input type="radio" name={`scope-${index}`} checked={group.allRegion} onChange={() => onChange({ ...group, allRegion: true, districtIds: [] })} className="mt-0.5 accent-primary" />
                  <span><span className="block font-semibold text-ink">Entire Upper West Region</span><span className="text-xs text-ink-muted">All eligible active staff, subject to any selected category filters.</span></span>
                </label>
                <label className={`flex cursor-pointer items-start gap-2 rounded-control border px-3 py-3 text-sm ${!group.allRegion ? "border-primary bg-primary/5" : "border-hairline bg-surface"}`}>
                  <input type="radio" name={`scope-${index}`} checked={!group.allRegion} onChange={() => onChange({ ...group, allRegion: false })} className="mt-0.5 accent-primary" />
                  <span><span className="block font-semibold text-ink">Selected districts</span><span className="text-xs text-ink-muted">Choose one or more districts from the live geography list.</span></span>
                </label>
              </div>
              {!group.allRegion && (
                <CheckList
                  title="Districts"
                  options={options.districts.map((district) => district.name)}
                  selected={group.districtIds.map((id) => options.districts.find((district) => district.id === id)?.name).filter((name): name is string => Boolean(name))}
                  onChange={(names) => onChange({ ...group, districtIds: options.districts.filter((district) => names.includes(district.name)).map((district) => district.id) })}
                  help="Select one or more districts. A notice cannot target a district outside Upper West."
                />
              )}
            </div>
          )}
          <CheckList
            title="Staff categories (directory grade)"
            options={options.grades}
            selected={group.grades}
            onChange={(grades) => onChange({ ...group, grades })}
            help="These values come from active staff directory records. Several selected categories are combined with OR."
          />
          <CheckList
            title="Directorates"
            options={options.directorates}
            selected={group.directorates}
            onChange={(directorates) => onChange({ ...group, directorates })}
            help="Directorate values are sourced from the eligible staff directory."
          />
        </div>
      )}

      {group.type === "programme" && (
        <ProgrammeFieldPicker
          options={options.programmeFields}
          selected={group.programmeFieldIds}
          onChange={(programmeFieldIds) => onChange({ ...group, programmeFieldIds })}
        />
      )}

      {group.type === "facility" && (
        <div className="space-y-4">
          <IdCheckList
            title="Facilities"
            help="Staff are matched by their resolved posting. Somebody whose facility is not on the establishment list is not addressed by this group."
            options={options.facilities.map((facility) => ({
              id: facility.id,
              label: `${facility.name} · ${facility.districtName}${facility.subDistrictName ? ` / ${facility.subDistrictName}` : ""}`,
            }))}
            selected={group.facilityIds}
            onChange={(facilityIds) => onChange({ ...group, facilityIds })}
          />
          <IdCheckList
            title="Sub-districts"
            help="A whole sub-district reaches every member of staff posted in it, facility by facility."
            options={options.subDistricts.map((subDistrict) => ({ id: subDistrict.id, label: subDistrict.name }))}
            selected={group.subDistrictIds}
            onChange={(subDistrictIds) => onChange({ ...group, subDistrictIds })}
          />
        </div>
      )}

      {group.type === "unit" && (
        <IdCheckList
          title="Authorised units"
          help="Directorates and service units from the establishment list. Staff are matched by the unit they are posted to."
          options={options.units.map((unit) => ({ id: unit.id, label: `${unit.name} · ${unit.districtName}` }))}
          selected={group.facilityIds}
          onChange={(facilityIds) => onChange({ ...group, facilityIds })}
        />
      )}

      {group.type === "training" && (
        <div className="space-y-3">
          <IdCheckList
            title="Trainings"
            help="Recipients are the people on the roster, not the attendee count. A training with no recorded attendance reaches nobody."
            options={options.trainings.map((training) => ({
              id: training.id,
              label: `${training.title} · ${training.organisedOn} · ${training.participantCount} on the roster`,
            }))}
            selected={group.trainingSessionIds}
            onChange={(trainingSessionIds) => onChange({ ...group, trainingSessionIds })}
          />
          {options.trainings.every((training) => training.participantCount === 0) && (
            <p className="rounded-control border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-ink">
              No training has a roster yet. Record attendance on the training page — each person added there becomes addressable here.
            </p>
          )}
        </div>
      )}

      {group.type === "individuals" && options.canPickIndividuals && (
        <IndividualPicker
          group={group}
          onChange={onChange}
          selectedRecipients={selectedRecipients}
          onSelected={onSelectedRecipient}
        />
      )}
    </fieldset>
  );
}

function AudiencePreview({
  preview,
  loading,
  error,
  onResolve,
  showDetails,
}: {
  preview: NoticeAudiencePreview | null;
  loading: boolean;
  error: string | null;
  onResolve: (includeDetails: boolean) => void;
  showDetails: boolean;
}) {
  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
      {!preview ? (
        <div className="rounded-card border border-dashed border-hairline bg-surface-2/40 px-4 py-6 text-center">
          <Users className="mx-auto h-6 w-6 text-primary" aria-hidden />
          <p className="mt-2 font-semibold text-ink">Preview your audience</p>
          <p className="mt-1 text-sm text-ink-muted">The server resolves current eligible staff before you continue.</p>
          <Button className="mt-4" variant="secondary" disabled={loading} onClick={() => onResolve(false)}>{loading ? "Resolving…" : "Preview audience"}</Button>
        </div>
      ) : (
        <div className="space-y-4 rounded-card border border-primary/25 bg-primary/5 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-ink">{formatCount(preview.recipientCount)} eligible recipients</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">{preview.audienceSummary}</p>
            </div>
            <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">Live estimate</span>
          </div>
          {preview.recipientCount === 0 && <p className="text-sm font-medium text-danger">No eligible recipients were found. Adjust the audience before continuing.</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <BreakdownList title="By district" items={preview.districts} />
            <BreakdownList title="By staff category" items={preview.categories} />
          </div>
          <p className="text-xs text-ink-muted">Facility-level breakdown is unavailable until staff locations are linked to verified facility records. This preview is refreshed again at publication.</p>
          {preview.canViewRecipientNames ? (
            <div className="space-y-2">
              <Button variant="secondary" size="sm" disabled={loading} onClick={() => onResolve(!showDetails)}>
                <Eye className="h-4 w-4" aria-hidden />{showDetails ? "Hide recipient names" : "View recipient breakdown"}
              </Button>
              {showDetails && preview.recipients && (
                <div className="max-h-64 overflow-y-auto rounded-control border border-hairline bg-surface">
                  {preview.recipients.map((recipient) => (
                    <div key={recipient.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-hairline px-3 py-2 last:border-b-0">
                      <span className="text-sm font-semibold text-ink">{recipient.fullName}</span>
                      <span className="text-xs text-ink-muted">{recipient.staffId}{recipient.districtName ? ` · ${recipient.districtName}` : ""}</span>
                    </div>
                  ))}
                  {preview.recipientsTruncated && <p className="px-3 py-2 text-xs text-ink-muted">Showing the first 200 staff members. The full list remains protected and is not required to publish.</p>}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-ink-muted">Recipient names are hidden for your role; aggregate counts remain available.</p>
          )}
        </div>
      )}
    </div>
  );
}

function BreakdownList({ title, items }: { title: string; items: Array<{ label: string; count: number }> }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{title}</p>
      {items.length === 0 ? <p className="mt-1 text-sm text-ink-muted">No matching records.</p> : (
        <ul className="mt-1 space-y-1">
          {items.slice(0, 8).map((item) => <li key={item.label} className="flex justify-between gap-3 text-sm"><span className="truncate text-ink-muted">{item.label}</span><span className="font-semibold tabular-nums text-ink">{formatCount(item.count)}</span></li>)}
          {items.length > 8 && <li className="text-xs text-ink-muted">and {items.length - 8} more</li>}
        </ul>
      )}
    </div>
  );
}

export function NoticeManagementCentre({
  role,
  senderName,
  options,
  stats,
  sent,
  drafts,
  historyFilters,
  initialTab,
}: NoticeManagementCentreProps) {
  const router = useRouter();
  const [tab, setTab] = useState<NoticeTab>(initialTab);
  const [composer, setComposer] = useState<ComposerState>(emptyComposer);
  const [step, setStep] = useState<ComposerStep>(1);
  const [preview, setPreview] = useState<NoticeAudiencePreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [showPreviewNames, setShowPreviewNames] = useState(false);
  const [recipientLabels, setRecipientLabels] = useState<Map<string, RecipientLabel>>(new Map());
  const [expiryPreview, setExpiryPreview] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionIsError, setActionIsError] = useState(false);
  const [publishConfirmation, setPublishConfirmation] = useState(false);
  const [staleCountConfirmation, setStaleCountConfirmation] = useState<number | null>(null);
  const [selectedNotice, setSelectedNotice] = useState<ManagedNoticeRow | null>(null);
  const [deliverySummary, setDeliverySummary] = useState<RecipientSummaryResult | null>(null);
  const [auditHistory, setAuditHistory] = useState<AuditHistoryResult | null>(null);
  const [confirmWithdrawId, setConfirmWithdrawId] = useState<string | null>(null);
  const [pendingPreview, startPreview] = useTransition();
  const [pendingAction, startAction] = useTransition();

  function updateComposer(update: Partial<ComposerState>) {
    setComposer((current) => ({ ...current, ...update }));
    if ("audience" in update) {
      setPreview(null);
      setShowPreviewNames(false);
      setPreviewError(null);
      setStaleCountConfirmation(null);
    }
  }

  function updateAudienceGroup(index: number, group: NoticeAudienceGroup) {
    updateComposer({ audience: { groups: composer.audience.groups.map((existing, current) => current === index ? group : existing) } });
  }

  function addAudienceGroup(type: NoticeAudienceGroup["type"]) {
    if (composer.audience.groups.length >= 10) return;
    updateComposer({ audience: { groups: [...composer.audience.groups, newAudienceGroup(type)] } });
  }

  function removeAudienceGroup(index: number) {
    updateComposer({ audience: { groups: composer.audience.groups.filter((_, current) => current !== index) } });
  }

  function runAudiencePreview(includeDetails: boolean, goNext = false) {
    setPreviewError(null);
    startPreview(async () => {
      const result = await resolveNoticeAudienceAction(composer.audience, includeDetails);
      if (!result.ok) {
        setPreviewError(result.message);
        return;
      }
      setPreview(result.preview);
      setShowPreviewNames(includeDetails && Boolean(result.preview.recipients));
      if (goNext && result.preview.recipientCount > 0) setStep(2);
      if (includeDetails && result.preview.recipients) {
        setRecipientLabels((current) => {
          const next = new Map(current);
          for (const recipient of result.preview.recipients ?? []) next.set(recipient.id, recipient);
          return next;
        });
      }
    });
  }

  function ensureDraftId(): string {
    if (composer.draftId) return composer.draftId;
    const id = crypto.randomUUID();
    setComposer((current) => ({ ...current, draftId: id }));
    return id;
  }

  function saveDraft() {
    const draftId = ensureDraftId();
    setActionMessage(null);
    startAction(async () => {
      const result = await saveNoticeDraftAction({ ...composer, draftId });
      setActionMessage(result.message);
      setActionIsError(!result.ok);
      if (result.ok) router.refresh();
    });
  }

  function publish(previewCount: number | null) {
    const draftId = ensureDraftId();
    setActionMessage(null);
    startAction(async () => {
      const result = await publishNoticeAction({ ...composer, draftId, previewCount });
      setActionMessage(result.message);
      setActionIsError(!result.ok && !result.confirmationRequired);
      setPublishConfirmation(false);
      const refreshedCount = result.recipientCount;
      if (result.confirmationRequired && refreshedCount !== undefined) {
        setStaleCountConfirmation(refreshedCount);
        setPreview((current) => current ? { ...current, recipientCount: refreshedCount } : current);
        return;
      }
      if (result.ok) {
        setStaleCountConfirmation(null);
        setTab("sent");
        setSelectedNotice(null);
        router.refresh();
      }
    });
  }

  function beginPublish() {
    if (!preview || preview.recipientCount === 0) {
      setPreviewError("Preview an audience with at least one eligible recipient before publishing.");
      setStep(1);
      return;
    }
    setPublishConfirmation(true);
  }

  function openDraft(draft: NoticeDraftRow) {
    const next: ComposerState = {
      draftId: draft.id,
      title: draft.title,
      body: draft.body,
      type: draft.type as NoticeType,
      priority: draft.priority as PriorityLevel,
      expiresInDays: draft.expiresInDays,
      audience: draft.audienceRules,
    };
    setComposer(next);
    setPublishConfirmation(false);
    setStaleCountConfirmation(null);
    setExpiryPreview(null);
    setStep(1);
    setPreview(null);
    setPreviewError(null);
    setActionMessage(null);
    setTab("create");
    const individualIds = next.audience.groups.flatMap((group) => group.type === "individuals" ? group.userIds : []);
    if (individualIds.length > 0) {
      startAction(async () => {
        const response = await getSelectedNoticeRecipientsAction(individualIds);
        if (response.ok) {
          setRecipientLabels((current) => {
            const updated = new Map(current);
            for (const recipient of response.items) updated.set(recipient.id, recipient);
            return updated;
          });
        } else {
          setActionMessage(response.message);
          setActionIsError(true);
        }
      });
    }
  }

  function duplicateNotice(notice: ManagedNoticeRow) {
    const parsedAudience = noticeAudienceSchema.safeParse(notice.audienceFilter);
    setComposer({
      ...emptyComposer(),
      title: notice.title,
      body: notice.body,
      type: (NOTICE_TYPES.some((type) => type.value === notice.type) ? notice.type : "MATERIAL_UPDATE") as NoticeType,
      priority: (NOTICE_PRIORITIES.includes(notice.priority as PriorityLevel) ? notice.priority : "MEDIUM") as PriorityLevel,
      audience: parsedAudience.success ? parsedAudience.data : { groups: [] },
    });
    setPublishConfirmation(false);
    setStaleCountConfirmation(null);
    setExpiryPreview(null);
    setPreview(null);
    setPreviewError(null);
    setStep(1);
    setActionMessage(parsedAudience.success ? "Template copied. Preview the current audience before publishing." : "Legacy audience rules were not stored. Select a new audience before publishing.");
    setActionIsError(false);
    setSelectedNotice(null);
    setTab("create");
  }

  function startNewNotice() {
    setComposer(emptyComposer());
    setExpiryPreview(null);
    setPreview(null);
    setPreviewError(null);
    setStep(1);
    setActionMessage(null);
    setActionIsError(false);
    setPublishConfirmation(false);
    setStaleCountConfirmation(null);
    setTab("create");
  }

  function viewNotice(notice: ManagedNoticeRow) {
    setSelectedNotice(notice);
    setDeliverySummary(null);
    setAuditHistory(null);
    setActionMessage(null);
    setConfirmWithdrawId(null);
  }

  function loadDeliverySummary(noticeId: string) {
    startAction(async () => {
      const response = await getNoticeRecipientSummaryAction(noticeId);
      setDeliverySummary(response);
    });
  }

  function loadAuditHistory(noticeId: string) {
    startAction(async () => {
      const response = await getNoticeAuditHistoryAction(noticeId);
      setAuditHistory(response);
    });
  }

  function removeDraft(draftId: string) {
    if (!window.confirm("Delete this unpublished draft? Its audit history will be retained.")) return;
    startAction(async () => {
      const result = await deleteNoticeDraftAction(draftId);
      setActionMessage(result.message);
      setActionIsError(!result.ok);
      if (result.ok) router.refresh();
    });
  }

  function withdrawSelectedNotice() {
    if (!confirmWithdrawId) return;
    startAction(async () => {
      const result = await withdrawNoticeAction(confirmWithdrawId);
      setActionMessage(result.message);
      setActionIsError(!result.ok);
      if (result.ok) {
        setSelectedNotice(null);
        setConfirmWithdrawId(null);
        router.refresh();
      }
    });
  }

  const districtName = options.districts.length === 1 ? options.districts[0].name : null;
  const tabItems: Array<{ id: NoticeTab; label: string; icon: typeof Megaphone }> = [
    { id: "overview", label: "Overview", icon: Layers3 },
    { id: "create", label: "Create Notice", icon: Plus },
    { id: "sent", label: "Sent Notices", icon: Send },
    { id: "drafts", label: "Drafts", icon: FileText },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-card border border-hairline bg-surface p-3 shadow-panel sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <nav aria-label="Notice workspace" role="tablist" className="flex min-w-0 gap-1 overflow-x-auto">
          {tabItems.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              id={`notice-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={tab === id}
              aria-controls={`notice-panel-${id}`}
              onClick={() => setTab(id)}
              className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-control px-3 text-sm font-semibold transition-colors ${tab === id ? "bg-primary text-primary-ink shadow-panel" : "text-ink-muted hover:bg-surface-2 hover:text-ink"}`}
            >
              <Icon className="h-4 w-4" aria-hidden />{label}
              {id === "drafts" && stats.drafts > 0 && <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${tab === id ? "bg-white/20 text-primary-ink" : "bg-surface-2 text-ink-muted"}`}>{stats.drafts}</span>}
            </button>
          ))}
        </nav>
        <div className="flex flex-wrap gap-2">
          <Link href="/notifications" className={buttonClass({ variant: "secondary", size: "sm" })}><Bell className="h-4 w-4" aria-hidden />Recipient view</Link>
          {tab !== "create" && <Button size="sm" onClick={startNewNotice}><Plus className="h-4 w-4" aria-hidden />Create a Notice</Button>}
        </div>
      </div>

      {tab === "overview" && (
        <div id="notice-panel-overview" role="tabpanel" aria-labelledby="notice-tab-overview" className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard label="Total notices" value={stats.total} detail="Published records in your authorised history" icon={Megaphone} />
            <SummaryCard label="Published" value={stats.published} detail="Currently active for recipients" icon={CheckCircle2} />
            <SummaryCard label="Drafts" value={stats.drafts} detail="Saved privately; not sent" icon={FileText} />
            <SummaryCard label="Expiring soon" value={stats.expiringSoon} detail="Expires in the next seven days" icon={Clock3} />
          </div>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(18rem,0.8fr)]">
            <Panel title="Notice Management Centre" description="Create an official announcement, preview a live audience and manage notices you have published." className="border-primary/20">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="max-w-xl">
                  <p className="text-sm leading-relaxed text-ink-muted">Audience choices are resolved from the active Upper West staff directory and existing Programme Field cohort settings. Recipients are deduplicated by user ID and recorded in the notification inbox in the same transaction as publication.</p>
                  <p className="mt-3 text-xs text-ink-muted">Your workspace is scoped to <strong className="font-semibold text-ink">{ROLE_LABELS[role]}</strong>. Drafts never appear in recipient feeds.</p>
                </div>
                <Button onClick={startNewNotice}><Megaphone className="h-4 w-4" aria-hidden />Create a Notice</Button>
              </div>
            </Panel>
            <Panel title="Verified audience options" description="Choices are limited to relationships the directory can currently verify.">
              <ul className="space-y-3 text-sm">
                <li className="flex gap-2 text-ink"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /><span>Upper West region, selected districts, directory grades and directorates.</span></li>
                <li className="flex gap-2 text-ink"><Layers3 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /><span>Assigned Programme Field cohorts with their current audience restrictions.</span></li>
                <li className="flex gap-2 text-ink"><CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden /><span>Training participants and facility-level staff links are not available in the present data model.</span></li>
              </ul>
            </Panel>
          </div>
          <Panel title="Recent activity" description="The latest notices in your authorised history.">
            {sent.items.length === 0 ? <EmptyState title="No published notices yet" body="Create a notice when staff need a clear, targeted announcement." /> : (
              <div className="divide-y divide-hairline">
                {sent.items.slice(0, 5).map((notice) => <NoticeListItem key={notice.id} notice={notice} onView={viewNotice} />)}
              </div>
            )}
            <div className="mt-4"><Button variant="secondary" size="sm" onClick={() => setTab("sent")}>View sent notices<ArrowRight className="h-4 w-4" aria-hidden /></Button></div>
          </Panel>
        </div>
      )}

      {tab === "create" && (
        <div id="notice-panel-create" role="tabpanel" aria-labelledby="notice-tab-create" className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Guided composer</p>
              <h2 className="mt-1 text-xl font-bold text-ink">{step === 1 ? "Who should receive this notice?" : step === 2 ? "Create your notice" : "Review & publish"}</h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-muted">{step === 1 ? "Choose the eligible staff or Programme Field cohort that needs this announcement." : step === 2 ? "Write a clear message that tells recipients what they need to know and do." : "Check the recipients, message and expiry before the explicit publish action."}</p>
            </div>
            {composer.draftId && <Badge variant="outline">Draft {composer.draftId.slice(0, 8)}</Badge>}
          </div>

          <ComposerProgress step={step} onStep={(next) => { if (next < step) setStep(next); }} />

          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,0.38fr)]">
            <div className="space-y-5">
              {step === 1 && (
                <Panel title="Build your audience" description="Add one or more groups. Groups combine with OR; conditions within a group combine with AND.">
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    <AudienceTypeCard title="Geography & categories" description={role === "DISTRICT_HR" ? `Reach staff in ${districtName ?? "your district"}, optionally narrowed by directory category.` : "Target Upper West or selected districts using verified staff attributes."} icon={MapPin} enabled={audienceGroupAllowedForRole(role, newAudienceGroup("geography"))} onClick={() => addAudienceGroup("geography")} />
                    <AudienceTypeCard title="Programme Field cohort" description="Use existing cohort restrictions and facilitator assignments." icon={Layers3} enabled={audienceGroupAllowedForRole(role, newAudienceGroup("programme"))} onClick={() => addAudienceGroup("programme")} />
                    <AudienceTypeCard title="Individual staff" description="Search active staff within your authorised scope." icon={Users} enabled={options.canPickIndividuals} onClick={() => addAudienceGroup("individuals")} />
                    <AudienceTypeCard title="Training participants" description="Reach the people on a training's roster — attendance recorded person by person." icon={FileText} enabled={audienceGroupAllowedForRole(role, newAudienceGroup("training"))} onClick={() => addAudienceGroup("training")} />
                    <AudienceTypeCard title="Facility / sub-district" description="Everyone posted to a facility or sub-district in the establishment list." icon={MapPin} enabled={audienceGroupAllowedForRole(role, newAudienceGroup("facility"))} onClick={() => addAudienceGroup("facility")} />
                    <AudienceTypeCard title="Authorised unit" description="A directorate or service unit, addressed as a unit of staff." icon={Building2} enabled={audienceGroupAllowedForRole(role, newAudienceGroup("unit"))} onClick={() => addAudienceGroup("unit")} />
                  </div>

                  {composer.audience.groups.length > 0 && (
                    <div className="mt-5 space-y-3">
                      {composer.audience.groups.map((group, index) => (
                        <AudienceGroupEditor
                          key={`${group.type}-${index}`}
                          group={group}
                          index={index}
                          role={role}
                          options={options}
                          districtName={districtName}
                          selectedRecipients={recipientLabels}
                          onChange={(updated) => updateAudienceGroup(index, updated)}
                          onRemove={() => removeAudienceGroup(index)}
                          onSelectedRecipient={(recipient) => setRecipientLabels((current) => new Map(current).set(recipient.id, recipient))}
                        />
                      ))}
                      <p className="rounded-control bg-surface-2 px-3 py-2 text-xs text-ink-muted">Within a group, multiple districts or categories match with OR. Different dimensions match with AND. Separate groups form a combined audience and overlapping user IDs receive one copy.</p>
                    </div>
                  )}

                  <div className="mt-5">
                    <AudiencePreview preview={preview} loading={pendingPreview} error={previewError} onResolve={(details) => runAudiencePreview(details)} showDetails={showPreviewNames} />
                  </div>
                </Panel>
              )}

              {step === 2 && (
                <Panel title="Create your notice" description="Plain text is shown in the recipient notification centre. Keep the action and timing clear.">
                  <div className="space-y-4">
                    <div>
                      <label htmlFor="notice-title" className={labelClass}>Notice title</label>
                      <input id="notice-title" value={composer.title} onChange={(event) => updateComposer({ title: event.target.value })} maxLength={160} className={inputClass} placeholder="Enter a clear, descriptive title…" />
                      <p className={hintClass}>{composer.title.length}/160 characters · minimum 5 characters to publish</p>
                    </div>
                    <div>
                      <label htmlFor="notice-message" className={labelClass}>Notice message</label>
                      <textarea id="notice-message" value={composer.body} onChange={(event) => updateComposer({ body: event.target.value })} maxLength={2000} rows={8} className={inputClass} placeholder="What has happened? Who is affected? What should recipients do and by when?" />
                      <p className={hintClass}>{composer.body.length}/2,000 characters · plain text only, minimum 10 characters to publish</p>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="notice-type" className={labelClass}>Notice type</label>
                        <select id="notice-type" value={composer.type} onChange={(event) => updateComposer({ type: event.target.value as NoticeType })} className={inputClass}>
                          {NOTICE_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="notice-priority" className={labelClass}>Priority</label>
                        <select id="notice-priority" value={composer.priority} onChange={(event) => updateComposer({ priority: event.target.value as PriorityLevel })} className={inputClass}>
                          {NOTICE_PRIORITIES.map((priority) => <option key={priority} value={priority}>{PRIORITY_LABELS[priority]}</option>)}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="notice-expiry-mode" className={labelClass}>When should this notice expire?</label>
                      <select id="notice-expiry-mode" value={composer.expiresInDays === null ? "none" : "period"} onChange={(event) => {
                        const days = event.target.value === "none" ? null : 7;
                        updateComposer({ expiresInDays: days });
                        setExpiryPreview(days ? new Date(Date.now() + days * 86_400_000).toLocaleDateString() : null);
                      }} className={inputClass}>
                        <option value="none">No expiry — stays active until withdrawn</option>
                        <option value="period">Set an expiry period</option>
                      </select>
                      {composer.expiresInDays !== null && (
                        <div className="mt-3 max-w-xs">
                          <label htmlFor="notice-expiry-days" className={labelClass}>Expiry period in days</label>
                          <input id="notice-expiry-days" type="number" min={1} max={365} value={composer.expiresInDays} onChange={(event) => {
                            const days = event.target.value ? Number(event.target.value) : null;
                            updateComposer({ expiresInDays: days });
                            setExpiryPreview(days && days > 0 ? new Date(Date.now() + days * 86_400_000).toLocaleDateString() : null);
                          }} className={inputClass} />
                          <p className={hintClass}>{expiryPreview ? `Calculated expiry: ${expiryPreview}` : composer.expiresInDays && composer.expiresInDays > 0 ? `This draft expires ${composer.expiresInDays} days after publication; choose a period again to preview the date.` : "Choose 1–365 days, or use No expiry."}</p>
                        </div>
                      )}
                    </div>
                    {actionMessage && <p role={actionIsError ? "alert" : "status"} className={`rounded-control border px-3 py-2 text-sm ${messageClass(actionIsError)}`}>{actionMessage}</p>}
                  </div>
                </Panel>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <Panel title="Review the audience" description="Recipients are re-resolved at publication; a changed count will require confirmation.">
                    {!preview ? <AudiencePreview preview={preview} loading={pendingPreview} error={previewError} onResolve={(details) => runAudiencePreview(details)} showDetails={showPreviewNames} /> : (
                      <div className="rounded-control border border-primary/25 bg-primary/5 p-4">
                        <p className="text-lg font-bold text-ink">{formatCount(preview.recipientCount)} eligible recipients</p>
                        <p className="mt-1 text-sm text-ink-muted">{preview.audienceSummary}</p>
                        <div className="mt-4 grid gap-4 sm:grid-cols-2"><BreakdownList title="District breakdown" items={preview.districts} /><BreakdownList title="Staff category breakdown" items={preview.categories} /></div>
                        {!preview.canViewRecipientNames && <p className="mt-3 text-xs text-ink-muted">Names are not displayed for your role.</p>}
                        {preview.recipientCount === 0 && <p className="mt-3 text-sm font-semibold text-danger">An empty audience cannot be published.</p>}
                      </div>
                    )}
                  </Panel>
                  <Panel title="Notice preview" description="This is how the notice will appear in the Notifications page.">
                    <NoticePreviewCard title={composer.title || "Your notice title"} body={composer.body || "Your message will appear here."} type={composer.type} priority={composer.priority} expiresInDays={composer.expiresInDays} />
                    <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
                      <DetailField label="Sender" value={`${senderName} · ${ROLE_LABELS[role]}`} />
                      <DetailField label="Audience" value={preview?.audienceSummary ?? "Not resolved"} />
                      <DetailField label="Type" value={NOTICE_TYPES.find((type) => type.value === composer.type)?.label ?? notificationTypeLabel(composer.type)} />
                      <DetailField label="Expiry" value={composer.expiresInDays ? `In ${composer.expiresInDays} days` : "No expiry"} />
                    </div>
                  </Panel>
                  {(publishConfirmation || staleCountConfirmation !== null) && (() => {
                    const confirmationCount = staleCountConfirmation ?? preview?.recipientCount ?? 0;
                    const highImpact = composer.priority === "CRITICAL" || confirmationCount >= 1000;
                    const elevated = staleCountConfirmation !== null || highImpact;
                    return (
                      <div
                        className={`rounded-card border p-4 ${elevated ? "border-warn/40 bg-warn/10" : "border-primary/25 bg-primary/5"}`}
                        role={elevated ? "alert" : "group"}
                        aria-labelledby="notice-publish-confirmation-title"
                      >
                        <div className="flex gap-3">
                          {elevated && <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warn" aria-hidden />}
                          <div className="min-w-0">
                            <p id="notice-publish-confirmation-title" className="font-semibold text-ink">
                              {staleCountConfirmation !== null
                                ? "Audience updated"
                                : composer.priority === "CRITICAL"
                                  ? "Confirm critical notice"
                                  : confirmationCount >= 1000
                                    ? "Confirm large audience"
                                    : "Confirm publication"}
                            </p>
                            <p className="mt-1 text-sm text-ink-muted">
                              {staleCountConfirmation !== null
                                ? "The eligible audience changed since your last review. "
                                : "Publish "}
                              <strong className="text-ink">{composer.title || "this notice"}</strong> to{" "}
                              <strong className="text-ink"> {formatCount(confirmationCount)} eligible recipients</strong>?
                              {staleCountConfirmation !== null && " The current server-resolved recipient set will be used."}
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              <Button disabled={pendingAction} onClick={() => publish(staleCountConfirmation ?? preview?.recipientCount ?? null)}>
                                <Send className="h-4 w-4" aria-hidden />{pendingAction ? "Publishing…" : "Confirm & publish"}
                              </Button>
                              <Button variant="secondary" onClick={() => { setPublishConfirmation(false); setStaleCountConfirmation(null); }}>Go back</Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                  {actionMessage && <p role={actionIsError ? "alert" : "status"} className={`rounded-control border px-3 py-2 text-sm ${messageClass(actionIsError)}`}>{actionMessage}</p>}
                </div>
              )}

              <div className="sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-2 rounded-card border border-hairline bg-surface/95 p-3 shadow-panel backdrop-blur sm:bottom-4">
                <div className="flex flex-wrap gap-2">
                  {step > 1 && <Button variant="secondary" onClick={() => setStep((current) => (current - 1) as ComposerStep)}><ArrowLeft className="h-4 w-4" aria-hidden />Back</Button>}
                  <Button variant="ghost" onClick={saveDraft} disabled={pendingAction}>{pendingAction ? "Saving…" : "Save Draft"}</Button>
                </div>
                {step < 3 ? (
                  <Button
                    onClick={() => {
                      if (step === 1) runAudiencePreview(false, true);
                      else {
                        if (composer.title.trim().length < 5 || composer.body.trim().length < 10) {
                          setActionMessage("Add a title of at least 5 characters and a message of at least 10 characters before review.");
                          setActionIsError(true);
                          return;
                        }
                        setActionMessage(null);
                        setStep(3);
                      }
                    }}
                    disabled={pendingPreview || (step === 1 && composer.audience.groups.length === 0)}
                  >
                    {step === 1 ? "Continue to content" : "Review notice"}<ArrowRight className="h-4 w-4" aria-hidden />
                  </Button>
                ) : !publishConfirmation && staleCountConfirmation === null ? (
                  <Button onClick={beginPublish} disabled={pendingAction || !preview || preview.recipientCount === 0 || composer.title.trim().length < 5 || composer.body.trim().length < 10}>
                    <Send className="h-4 w-4" aria-hidden />{pendingAction ? "Publishing…" : "Publish Notice"}
                  </Button>
                ) : null}
              </div>
            </div>

            <aside className="space-y-4 xl:sticky xl:top-4">
              <Panel title={step === 1 ? "Audience at a glance" : "Notice at a glance"}>
                {step === 1 ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2"><span className="text-sm text-ink-muted">Groups added</span><span className="font-bold tabular-nums text-ink">{composer.audience.groups.length}/10</span></div>
                    <div className="flex items-center justify-between gap-2"><span className="text-sm text-ink-muted">Live region</span><span className="font-semibold text-ink">{options.regionName}</span></div>
                    <div className="flex items-center justify-between gap-2"><span className="text-sm text-ink-muted">Staff search</span><span className="font-semibold text-ink">{options.canPickIndividuals ? "Available in scope" : "Not available for this role"}</span></div>
                    {preview && <div className="rounded-control bg-primary/10 p-3"><p className="text-2xl font-bold tabular-nums text-primary">{formatCount(preview.recipientCount)}</p><p className="text-xs text-ink-muted">eligible recipients in latest preview</p></div>}
                    <p className={hintClass}>Facility and training-participant targeting are not represented by reliable recipient relationships yet.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2"><span className="text-sm text-ink-muted">Type</span><span className="text-right text-sm font-semibold text-ink">{NOTICE_TYPES.find((type) => type.value === composer.type)?.label}</span></div>
                    <div className="flex items-center justify-between gap-2"><span className="text-sm text-ink-muted">Priority</span><PriorityChip priority={composer.priority} /></div>
                    <div className="flex items-center justify-between gap-2"><span className="text-sm text-ink-muted">Expiry</span><span className="text-sm font-semibold text-ink">{composer.expiresInDays ? `${composer.expiresInDays} days` : "No expiry"}</span></div>
                    <div className="rounded-control bg-surface-2 p-3 text-sm text-ink-muted"><span className="font-semibold text-ink">{preview ? formatCount(preview.recipientCount) : "—"}</span> eligible recipients · {composer.audience.groups.length} audience group(s)</div>
                  </div>
                )}
              </Panel>
              <Panel title="Delivery & scope" className="border-hairline">
                <ul className="space-y-2 text-xs leading-relaxed text-ink-muted">
                  <li>Recipients are recalculated on the server before publication.</li>
                  <li>Publication and the complete recipient snapshot commit together; partial fan-out is rolled back.</li>
                  <li>Only eligible recipients can see new notices in the bell and Notifications page.</li>
                  <li>Drafts are private and never create notification rows.</li>
                </ul>
              </Panel>
            </aside>
          </div>
        </div>
      )}

      {tab === "sent" && (
        <div id="notice-panel-sent" role="tabpanel" aria-labelledby="notice-tab-sent" className="space-y-4">
          <Panel title="Sent Notices" description="Search, filter and review official notices in your authorised history.">
            <form action="/notices" method="get" className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
              <input type="hidden" name="tab" value="sent" />
              <input type="hidden" name="page" value="1" />
              <div className="xl:col-span-2"><label htmlFor="sent-search" className={labelClass}>Search</label><div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden /><input id="sent-search" name="q" defaultValue={historyFilters.q ?? ""} className={`${inputClass} pl-9`} placeholder="Title, message or audience" /></div></div>
              <div><label htmlFor="sent-type" className={labelClass}>Notice type</label><select id="sent-type" name="type" defaultValue={historyFilters.type ?? ""} className={inputClass}><option value="">All types</option>{NOTICE_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select></div>
              <div><label htmlFor="sent-priority" className={labelClass}>Priority</label><select id="sent-priority" name="priority" defaultValue={historyFilters.priority ?? ""} className={inputClass}><option value="">All priorities</option>{NOTICE_PRIORITIES.map((priority) => <option key={priority} value={priority}>{PRIORITY_LABELS[priority]}</option>)}</select></div>
              <div><label htmlFor="sent-status" className={labelClass}>Status</label><select id="sent-status" name="status" defaultValue={historyFilters.status ?? "all"} className={inputClass}>{HISTORY_STATUSES.map((status) => <option key={status} value={status}>{status === "all" ? "All statuses" : status[0].toUpperCase() + status.slice(1)}</option>)}</select></div>
              <div className="grid grid-cols-2 gap-2 xl:col-span-2"><div><label htmlFor="sent-from" className={labelClass}>Published from</label><input type="date" id="sent-from" name="from" defaultValue={dateForInput(historyFilters.from)} className={inputClass} /></div><div><label htmlFor="sent-to" className={labelClass}>Published to</label><input type="date" id="sent-to" name="to" defaultValue={dateForInput(historyFilters.to)} className={inputClass} /></div></div>
              <div className="flex items-end gap-2"><Button type="submit" variant="secondary"><Filter className="h-4 w-4" aria-hidden />Apply filters</Button><Link href="/notices?tab=sent#sent" className={buttonClass({ variant: "ghost" })}>Reset</Link></div>
            </form>
          </Panel>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-muted"><span>{formatCount(sent.total)} notice{sent.total === 1 ? "" : "s"} found</span><span>Showing page {sent.page} of {sent.pageCount}</span></div>
          {sent.items.length === 0 ? <EmptyState title="No notices match these filters" body="Try a different search or clear the filters." /> : (
            <>
              <div className="hidden overflow-hidden rounded-card border border-hairline bg-surface shadow-panel lg:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-surface-2 text-xs uppercase tracking-wide text-ink-muted"><tr><th className="px-4 py-3">Notice</th><th className="px-4 py-3">Audience</th><th className="px-4 py-3">Type & priority</th><th className="px-4 py-3">Published / expires</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr></thead>
                  <tbody className="divide-y divide-hairline">{sent.items.map((notice) => <tr key={notice.id} className="align-top"><td className="max-w-sm px-4 py-4"><p className="font-semibold text-ink">{notice.title}</p><p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">{notice.body}</p><p className="mt-1 text-[11px] text-ink-muted">By {notice.senderName ?? "Historical sender not recorded"}</p></td><td className="max-w-xs px-4 py-4 text-xs leading-relaxed text-ink-muted">{notice.audienceSummary}<p className="mt-1 font-semibold text-ink">{notice.recipientCount === null ? "Recipient count not recorded" : `${formatCount(notice.recipientCount)} recipient${notice.recipientCount === 1 ? "" : "s"}`}</p></td><td className="px-4 py-4"><Badge variant="outline">{notificationTypeLabel(notice.type)}</Badge><div className="mt-2"><PriorityChip priority={notice.priority as PriorityLevel} /></div></td><td className="px-4 py-4 text-xs text-ink-muted"><p>{formatDateTime(notice.publishedAt)}</p><p className="mt-1">{notice.expiresAt ? `Expires ${formatDateTime(notice.expiresAt)}` : "No expiry"}</p></td><td className="px-4 py-4"><NoticeStatus status={notice.status} /></td><td className="px-4 py-4"><div className="flex flex-col items-start gap-2"><Button size="sm" variant="secondary" onClick={() => viewNotice(notice)}><Eye className="h-3.5 w-3.5" aria-hidden />View</Button>{notice.status !== "withdrawn" && <Button size="sm" variant="danger" onClick={() => viewNotice(notice)}>Manage</Button>}</div></td></tr>)}</tbody>
                </table>
              </div>
              <ul className="space-y-3 lg:hidden">{sent.items.map((notice) => <li key={notice.id} className="rounded-card border border-hairline bg-surface p-4 shadow-panel"><NoticeListItem notice={notice} onView={viewNotice} /><div className="mt-3 flex items-center justify-between gap-3"><span className="text-xs text-ink-muted">{notice.recipientCount === null ? "Recipient count not recorded" : `${formatCount(notice.recipientCount)} recipients`}</span><Button size="sm" variant="secondary" onClick={() => viewNotice(notice)}><Eye className="h-4 w-4" aria-hidden />Details</Button></div></li>)}</ul>
            </>
          )}
          {sent.pageCount > 1 && <div className="flex items-center justify-between"><Link href={historyHref(historyFilters, Math.max(1, sent.page - 1))} aria-disabled={sent.page <= 1} className={buttonClass({ variant: "secondary", size: "sm", className: sent.page <= 1 ? "pointer-events-none opacity-50" : "" })}><ChevronLeft className="h-4 w-4" aria-hidden />Previous</Link><Link href={historyHref(historyFilters, Math.min(sent.pageCount, sent.page + 1))} aria-disabled={sent.page >= sent.pageCount} className={buttonClass({ variant: "secondary", size: "sm", className: sent.page >= sent.pageCount ? "pointer-events-none opacity-50" : "" })}>Next<ChevronRight className="h-4 w-4" aria-hidden /></Link></div>}
        </div>
      )}

      {tab === "drafts" && (
        <div id="notice-panel-drafts" role="tabpanel" aria-labelledby="notice-tab-drafts" className="space-y-4">
          <Panel title="Drafts" description="Continue editing unpublished notices. Drafts remain private and never appear in recipient inboxes.">
            {drafts.length === 0 ? <EmptyState title="No saved drafts" body="Save a notice at any point in the composer to return to it later." /> : (
              <ul className="divide-y divide-hairline">{drafts.map((draft) => <li key={draft.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-ink">{draft.title || "Untitled draft"}</p><Badge variant="outline">Draft</Badge></div><p className="mt-1 line-clamp-2 text-sm text-ink-muted">{draft.body || "No message yet"}</p><p className="mt-1 text-xs text-ink-muted">Updated {formatDateTime(draft.updatedAt)} · {draft.audienceRules.groups.length} audience group(s){draft.createdByName && role === "SYSTEM_ADMIN" ? ` · ${draft.createdByName}` : ""}</p></div><div className="flex shrink-0 gap-2"><Button size="sm" variant="secondary" disabled={pendingAction} onClick={() => openDraft(draft)}><FileText className="h-4 w-4" aria-hidden />Continue editing</Button><Button size="sm" variant="danger" disabled={pendingAction} onClick={() => removeDraft(draft.id)}><Trash2 className="h-4 w-4" aria-hidden />Delete</Button></div></li>)}</ul>
            )}
          </Panel>
        </div>
      )}

      {selectedNotice && (
        <NoticeDetailsDialog
          notice={selectedNotice}
          role={role}
          deliverySummary={deliverySummary}
          auditHistory={auditHistory}
          pending={pendingAction}
          confirmWithdrawId={confirmWithdrawId}
          onClose={() => { setSelectedNotice(null); setDeliverySummary(null); setConfirmWithdrawId(null); }}
          onLoadSummary={() => loadDeliverySummary(selectedNotice.id)}
          onLoadAudit={() => loadAuditHistory(selectedNotice.id)}
          onDuplicate={() => duplicateNotice(selectedNotice)}
          onRequestWithdraw={() => setConfirmWithdrawId(selectedNotice.id)}
          onCancelWithdraw={() => setConfirmWithdrawId(null)}
          onConfirmWithdraw={withdrawSelectedNotice}
        />
      )}

      {actionMessage && tab !== "create" && (
        <div role={actionIsError ? "alert" : "status"} className={`fixed bottom-4 left-1/2 z-50 w-[min(40rem,calc(100%-2rem))] -translate-x-1/2 rounded-control border px-4 py-3 text-sm shadow-panel ${messageClass(actionIsError)}`}>
          <div className="flex items-start justify-between gap-3"><span>{actionMessage}</span><button type="button" aria-label="Dismiss message" onClick={() => setActionMessage(null)}><X className="h-4 w-4" aria-hidden /></button></div>
        </div>
      )}
    </div>
  );
}

function ComposerProgress({ step, onStep }: { step: ComposerStep; onStep: (step: ComposerStep) => void }) {
  const items = ["Audience", "Content", "Review & Publish"];
  return (
    <ol aria-label="Notice composition steps" className="grid grid-cols-3 gap-2">
      {items.map((label, index) => {
        const number = (index + 1) as ComposerStep;
        const complete = number < step;
        const active = number === step;
        return (
          <li key={label} className="min-w-0">
            <button type="button" onClick={() => complete && onStep(number)} disabled={!complete} aria-current={active ? "step" : undefined} className={`flex min-h-11 w-full items-center gap-2 rounded-control border px-2 py-2 text-left text-xs sm:px-3 sm:text-sm ${active ? "border-primary bg-primary/10 text-primary" : complete ? "border-primary/30 bg-surface text-ink hover:bg-surface-2" : "border-hairline bg-surface text-ink-muted"}`}>
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${active ? "bg-primary text-primary-ink" : complete ? "bg-primary/15 text-primary" : "bg-surface-2 text-ink-muted"}`}>{complete ? <Check className="h-3.5 w-3.5" aria-hidden /> : `0${number}`}</span><span className="truncate font-semibold">{label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function AudienceTypeCard({ title, description, icon: Icon, enabled, onClick }: {
  title: string;
  description: string;
  icon: typeof Megaphone;
  enabled: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} disabled={!enabled} className={`group min-h-28 rounded-card border p-4 text-left transition-colors ${enabled ? "border-hairline bg-surface hover:border-primary/50 hover:bg-primary/5" : "cursor-not-allowed border-hairline bg-surface-2/40 opacity-60"}`}>
      <span className={`mb-3 inline-flex rounded-control p-2 ${enabled ? "bg-primary/10 text-primary" : "bg-surface-2 text-ink-muted"}`}><Icon className="h-4 w-4" aria-hidden /></span>
      <span className="block text-sm font-bold text-ink">{title}</span>
      <span className="mt-1 block text-xs leading-relaxed text-ink-muted">{description}</span>
    </button>
  );
}

function NoticePreviewCard({ title, body, type, priority, expiresInDays }: {
  title: string;
  body: string;
  type: string;
  priority: PriorityLevel;
  expiresInDays: number | null;
}) {
  return (
    <article className="overflow-hidden rounded-card border border-hairline bg-surface shadow-panel">
      <div className={`h-1.5 ${priority === "CRITICAL" ? "bg-danger" : priority === "HIGH" ? "bg-warn" : "bg-primary"}`} />
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{notificationTypeLabel(type)}</Badge><PriorityChip priority={priority} /></div>
        <h3 className="text-lg font-bold text-ink">{title}</h3>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-muted">{body}</p>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-xs text-ink-muted"><span>Official GHS notice · published now</span><span>{expiresInDays ? `Expires in ${expiresInDays} days` : "No expiry"}</span></div>
      </div>
    </article>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return <div><p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p><p className="mt-1 break-words text-sm text-ink">{value}</p></div>;
}

function NoticeStatus({ status }: { status: ManagedNoticeRow["status"] }) {
  if (status === "withdrawn") return <Badge variant="danger">Withdrawn</Badge>;
  if (status === "expired") return <Badge variant="outline">Expired</Badge>;
  return <Badge variant="success">Published</Badge>;
}

function NoticeListItem({ notice, onView }: { notice: ManagedNoticeRow; onView: (notice: ManagedNoticeRow) => void }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-ink">{notice.title}</p><NoticeStatus status={notice.status} /><Badge variant="outline">{notificationTypeLabel(notice.type)}</Badge></div>
        <p className="line-clamp-2 text-sm text-ink-muted">{notice.body}</p>
        <p className="text-xs text-ink-muted">{notice.audienceSummary} · {formatDateTime(notice.publishedAt)}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2"><PriorityChip priority={notice.priority as PriorityLevel} /><Button size="sm" variant="secondary" onClick={() => onView(notice)}><Eye className="h-4 w-4" aria-hidden />View</Button></div>
    </div>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return <div className="rounded-control border border-dashed border-hairline bg-surface-2/40 px-4 py-10 text-center"><Megaphone className="mx-auto h-6 w-6 text-ink-muted" aria-hidden /><p className="mt-3 font-semibold text-ink">{title}</p><p className="mx-auto mt-1 max-w-md text-sm text-ink-muted">{body}</p></div>;
}

function NoticeDetailsDialog({
  notice,
  role,
  deliverySummary,
  auditHistory,
  pending,
  confirmWithdrawId,
  onClose,
  onLoadSummary,
  onLoadAudit,
  onDuplicate,
  onRequestWithdraw,
  onCancelWithdraw,
  onConfirmWithdraw,
}: {
  notice: ManagedNoticeRow;
  role: Role;
  deliverySummary: RecipientSummaryResult | null;
  auditHistory: AuditHistoryResult | null;
  pending: boolean;
  confirmWithdrawId: string | null;
  onClose: () => void;
  onLoadSummary: () => void;
  onLoadAudit: () => void;
  onDuplicate: () => void;
  onRequestWithdraw: () => void;
  onCancelWithdraw: () => void;
  onConfirmWithdraw: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="notice-detail-title" className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-card border border-hairline bg-surface shadow-panel sm:rounded-card">
        <header className="sticky top-0 flex items-start justify-between gap-3 border-b border-hairline bg-surface/95 px-4 py-4 backdrop-blur sm:px-6">
          <div><p className="text-xs font-semibold uppercase tracking-wide text-primary">Notice details</p><h2 id="notice-detail-title" className="mt-1 text-xl font-bold text-ink">{notice.title}</h2></div>
          <button type="button" aria-label="Close notice details" onClick={onClose} className="rounded-control p-2 text-ink-muted hover:bg-surface-2"><X className="h-5 w-5" aria-hidden /></button>
        </header>
        <div className="space-y-5 p-4 sm:p-6">
          <NoticePreviewCard title={notice.title} body={notice.body} type={notice.type} priority={notice.priority as PriorityLevel} expiresInDays={notice.expiresAt ? Math.max(1, Math.ceil((notice.expiresAt.getTime() - notice.publishedAt.getTime()) / 86_400_000)) : null} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DetailField label="Status" value={notice.status[0].toUpperCase() + notice.status.slice(1)} />
            <DetailField label="Sender" value={`${notice.senderName ?? "Historical sender not recorded"}${notice.senderRole ? ` · ${ROLE_LABELS[notice.senderRole as Role] ?? notice.senderRole}` : ""}`} />
            <DetailField label="Published" value={formatDateTime(notice.publishedAt)} />
            <DetailField label="Audience" value={notice.audienceSummary} />
            <DetailField label="Recipient snapshot" value={notice.recipientCount === null ? "Not recorded for this notice" : `${formatCount(notice.recipientCount)} eligible recipients`} />
            <DetailField label="Expires" value={notice.expiresAt ? formatDateTime(notice.expiresAt) : "No expiry"} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={onLoadSummary} disabled={pending}><Users className="h-4 w-4" aria-hidden />{pending ? "Loading…" : "View recipient breakdown"}</Button>
            {(role === "SYSTEM_ADMIN" || role === "DISTRICT_HR") && <Button variant="secondary" onClick={onLoadAudit} disabled={pending}><ShieldAlert className="h-4 w-4" aria-hidden />Audit history</Button>}
            <Button variant="secondary" onClick={onDuplicate}><FileText className="h-4 w-4" aria-hidden />Duplicate as a new notice</Button>
            {notice.status !== "withdrawn" && <Button variant="danger" onClick={onRequestWithdraw}><Trash2 className="h-4 w-4" aria-hidden />Withdraw</Button>}
          </div>
          {confirmWithdrawId === notice.id && (
            <div className="rounded-control border border-danger/40 bg-danger/10 p-4">
              <p className="font-semibold text-ink">Withdraw this notice?</p>
              <p className="mt-1 text-sm text-ink-muted">It will stop appearing in active recipient feeds. The notice and recipient read history remain preserved.</p>
              <div className="mt-3 flex gap-2"><Button variant="danger" disabled={pending} onClick={onConfirmWithdraw}>{pending ? "Withdrawing…" : "Confirm withdrawal"}</Button><Button variant="secondary" onClick={onCancelWithdraw}>Keep active</Button></div>
            </div>
          )}
          {deliverySummary && (
            deliverySummary.ok ? (
              <div className="space-y-4 rounded-card border border-hairline bg-surface-2/40 p-4">
                <div><h3 className="font-semibold text-ink">Recipient snapshot</h3><p className="mt-1 text-sm text-ink-muted">{deliverySummary.snapshotAvailable ? `${formatCount(deliverySummary.recipientCount ?? 0)} inbox records were created when published.` : "This historical notice has no recipient snapshot; the original recipient set cannot be reconstructed accurately."}</p></div>
                {deliverySummary.snapshotAvailable && <div className="grid gap-4 sm:grid-cols-2"><BreakdownList title="By district" items={deliverySummary.districts ?? []} /><BreakdownList title="By staff category" items={deliverySummary.categories ?? []} /></div>}
                {deliverySummary.recipients && (
                  <div className="max-h-64 overflow-y-auto rounded-control border border-hairline bg-surface">
                    {deliverySummary.recipients.map((recipient) => <div key={recipient.id} className="flex flex-wrap justify-between gap-2 border-b border-hairline px-3 py-2 last:border-b-0"><span className="text-sm font-semibold text-ink">{recipient.fullName}</span><span className="text-xs text-ink-muted">{recipient.staffId}{recipient.districtName ? ` · ${recipient.districtName}` : ""}</span></div>)}
                    {deliverySummary.recipientsTruncated && <p className="px-3 py-2 text-xs text-ink-muted">Showing the first 200 recipients.</p>}
                  </div>
                )}
                {!deliverySummary.canViewRecipientNames && <p className="text-xs text-ink-muted">Your role can review aggregate recipient counts but cannot inspect individual names.</p>}
              </div>
            ) : <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{deliverySummary.message}</p>
          )}
          {auditHistory && (
            auditHistory.ok ? (
              <div className="rounded-card border border-hairline bg-surface-2/40 p-4">
                <h3 className="font-semibold text-ink">Tamper-evident audit events</h3>
                {auditHistory.events.length === 0 ? <p className="mt-2 text-sm text-ink-muted">No audit events are recorded for this notice.</p> : (
                  <ol className="mt-3 space-y-2">
                    {auditHistory.events.map((event, index) => <li key={`${event.action}-${event.createdAt.toISOString()}-${index}`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-l-2 border-primary/30 pl-3"><span className="text-sm font-semibold capitalize text-ink">{event.action.replaceAll("_", " ").toLocaleLowerCase()}</span><span className="text-xs text-ink-muted">{event.actorName ?? "System"} · {formatDateTime(event.createdAt)}</span></li>)}
                  </ol>
                )}
              </div>
            ) : <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{auditHistory.message}</p>
          )}
        </div>
      </section>
    </div>
  );
}
