"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Building2,
  Hospital,
  Landmark,
  MapPin,
  Pencil,
  Plus,
  Power,
  Search,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { RowMenu } from "@/components/ui/row-menu";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { hintClass, inputClass, labelClass } from "@/components/ui/input";
import {
  DISTRICT_KIND_LABELS,
  FACILITY_OWNERSHIPS,
  FACILITY_OWNERSHIP_LABELS,
  FACILITY_TYPES,
  FACILITY_TYPE_LABELS,
} from "@/lib/labels";
import {
  facilityCountLabel,
  facilityCountsBySubDistrict,
  searchFacilities,
  subDistrictCountLabel,
  type GeographyDistrict,
  type GeographyFacility,
  type GeographySubDistrict,
} from "@/lib/geography";

/** A server action, as it arrives in a client component. */
export type ManagedAction = (formData: FormData) => void | Promise<void>;

export interface DistrictDrawerActions {
  createSubDistrict: ManagedAction;
  updateSubDistrict: ManagedAction;
  deleteSubDistrict: ManagedAction;
  createFacility: ManagedAction;
  updateFacility: ManagedAction;
  setFacilityActive: ManagedAction;
  deleteFacility: ManagedAction;
}

/**
 * What the drawer is currently showing.
 *
 * Adding a sub-district used to unfold a form inside the district page and push
 * everything below it down. Here the panel keeps its frame and swaps its body
 * for one focused step at a time, with a way back — the same shape a phone
 * settings screen uses, and the one that survives a narrow screen without a
 * second modal stacked on the first.
 */
type Pane =
  | { kind: "overview" }
  | { kind: "sub-district"; record?: GeographySubDistrict }
  | { kind: "facility"; record?: GeographyFacility }
  | { kind: "toggle"; record: GeographyFacility }
  | { kind: "remove"; target: "sub-district" | "facility"; record: GeographySubDistrict | GeographyFacility };

/**
 * A district and everything under it, in a right-side drawer.
 *
 * The page behind stays where it was: the card that was opened is still in its
 * place in the grid, so closing the panel returns the administrator to the same
 * district rather than to the top of a page that has been rebuilt around an
 * inline form.
 */
export function DistrictDrawer({
  district,
  regionId,
  regionName,
  actions,
  canManageChildren,
  canEditDistrict,
  onEditDistrict,
  onDeleteDistrict,
  trigger,
}: {
  district: GeographyDistrict;
  regionId: string;
  regionName: string;
  actions: DistrictDrawerActions;
  /** District HR keeps their own district's sub-districts and facilities. */
  canManageChildren: boolean;
  canEditDistrict: boolean;
  onEditDistrict?: () => void;
  onDeleteDistrict?: () => void;
  trigger: (props: { open: () => void; expanded: boolean }) => ReactNode;
}) {
  const [pane, setPane] = useState<Pane>({ kind: "overview" });
  const [query, setQuery] = useState("");

  const counts = facilityCountsBySubDistrict(district.subDistricts, district.facilities);
  const showDistrictActions = Boolean(onDeleteDistrict) || Boolean(canEditDistrict && onEditDistrict);
  const subDistrictNames = Object.fromEntries(district.subDistricts.map((sub) => [sub.id, sub.name]));
  const visibleFacilities = searchFacilities(district.facilities, query, subDistrictNames);

  const header = (() => {
    if (pane.kind === "sub-district") {
      return {
        title: pane.record ? `Edit ${pane.record.name}` : "Add a sub-district",
        description: pane.record
          ? `${pane.record.name} stays in ${district.name}. Renaming it changes nothing for the facilities already filed under it.`
          : `A sub-district organises the facilities of ${district.name}. It is optional on a training.`,
      };
    }
    if (pane.kind === "facility") {
      return {
        title: pane.record ? `Edit ${pane.record.name}` : "Add a facility",
        description: `A facility in ${district.name}. It becomes available wherever a training is given a venue.`,
      };
    }
    if (pane.kind === "toggle") {
      return {
        title: pane.record.isActive ? `Deactivate ${pane.record.name}?` : `Reactivate ${pane.record.name}?`,
        description: pane.record.isActive
          ? "A deactivated facility disappears from the picker on new trainings. Everything already filed against it keeps its place."
          : "Reactivating puts this facility back in the picker on new trainings.",
      };
    }
    if (pane.kind === "remove") {
      const name = pane.record.name;
      return pane.target === "sub-district"
        ? {
            title: `Delete ${name}?`,
            description: "Sub-districts are optional. Deleting one leaves any facility already filed under it in the district, without a sub-district.",
          }
        : {
            title: `Delete ${name}?`,
            description: "Trainings already recorded at this facility keep their dates and lose the venue. Deactivating is the usual answer — it keeps the record readable.",
          };
    }
    return { title: district.name, description: `District management · ${regionName} Region` };
  })();

  return (
    <Dialog
      size="xl"
      presentation="drawer"
      title={header.title}
      description={header.description}
      trigger={trigger}
      onClosed={() => {
        setPane({ kind: "overview" });
        setQuery("");
      }}
    >
      {({ close }) => (
        <div className="space-y-6">
          {(pane.kind === "toggle" || pane.kind === "remove") && (
            <button
              type="button"
              onClick={() => setPane({ kind: "overview" })}
              className="inline-flex items-center gap-1.5 rounded-control px-1 py-1 text-xs font-semibold text-ink-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              Back to {district.name}
            </button>
          )}

          {pane.kind === "overview" && (
            <>
              <section aria-labelledby="drawer-overview" className="space-y-3">
                <h3 id="drawer-overview" className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
                  District overview
                </h3>
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Fact icon={MapPin} label="Type" value={DISTRICT_KIND_LABELS[district.kind]} />
                  <Fact icon={Building2} label="Capital" value={district.capital ?? "Not recorded"} />
                  <Fact icon={Landmark} label="Sub-districts" value={String(district.subDistricts.length)} />
                  <Fact icon={Hospital} label="Facilities" value={String(district.facilities.length)} />
                </dl>
                <p className="text-xs leading-relaxed text-ink-muted">
                  Parent region: {regionName} Region · everything below belongs to {district.name} only.
                </p>
              </section>

              <section aria-labelledby="drawer-sub-districts" className="space-y-3 border-t border-hairline pt-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 id="drawer-sub-districts" className="flex items-center gap-2 text-sm font-bold text-ink">
                      <Landmark className="h-4 w-4 text-ink-muted" aria-hidden />
                      Sub-districts
                    </h3>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {subDistrictCountLabel(district.subDistricts.length)} ·{" "}
                      {facilityCountLabel(district.facilities.length)} in this district
                    </p>
                  </div>
                  {canManageChildren && (
                    <Button type="button" size="sm" variant="secondary" onClick={() => setPane({ kind: "sub-district" })}>
                      <Plus className="h-3.5 w-3.5" aria-hidden />
                      Add sub-district
                    </Button>
                  )}
                </div>

                {district.subDistricts.length === 0 ? (
                  <div className="rounded-control border border-dashed border-hairline px-4 py-3">
                    <p className="text-sm font-semibold text-ink">No sub-districts yet</p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-ink-muted">
                      Add a sub-district to organise the facilities within this district.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-hairline overflow-hidden rounded-control border border-hairline">
                    {district.subDistricts.map((sub) => (
                      <li key={sub.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{sub.name}</p>
                          <p className="text-xs text-ink-muted">{facilityCountLabel(counts[sub.id] ?? 0)}</p>
                        </div>
                        {canManageChildren && (
                          <RowMenu label={`Actions for ${sub.name}`}>
                            <MenuItem icon={Pencil} onSelect={() => setPane({ kind: "sub-district", record: sub })}>
                              Edit sub-district
                            </MenuItem>
                            <MenuItem
                              icon={Trash2}
                              danger
                              onSelect={() => setPane({ kind: "remove", target: "sub-district", record: sub })}
                            >
                              Delete sub-district
                            </MenuItem>
                          </RowMenu>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section aria-labelledby="drawer-facilities" className="space-y-3 border-t border-hairline pt-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 id="drawer-facilities" className="flex items-center gap-2 text-sm font-bold text-ink">
                      <Hospital className="h-4 w-4 text-ink-muted" aria-hidden />
                      Facilities
                    </h3>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {facilityCountLabel(district.facilities.length)} · search stays inside {district.name}
                    </p>
                  </div>
                  {canManageChildren && (
                    <Button type="button" size="sm" variant="secondary" onClick={() => setPane({ kind: "facility" })}>
                      <Plus className="h-3.5 w-3.5" aria-hidden />
                      Add facility
                    </Button>
                  )}
                </div>

                {district.facilities.length === 0 ? (
                  <div className="rounded-control border border-dashed border-hairline px-4 py-3">
                    <p className="text-sm font-semibold text-ink">No facilities recorded</p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-ink-muted">
                      Add a facility to this district. A training can still name a venue in words until you do.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                        aria-hidden
                      />
                      <input
                        type="search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder={`Search the ${district.facilities.length} facilities in ${district.name}`}
                        aria-label={`Search facilities in ${district.name}`}
                        className={`${inputClass} pl-9`}
                      />
                    </div>

                    {visibleFacilities.length === 0 ? (
                      <div className="rounded-control border border-dashed border-hairline px-4 py-3">
                        <p className="text-sm font-semibold text-ink">No facility matches “{query.trim()}”</p>
                        <p className="mt-0.5 text-[13px] leading-relaxed text-ink-muted">
                          Search by the facility’s name or its sub-district.
                        </p>
                      </div>
                    ) : (
                      <ul className="divide-y divide-hairline overflow-hidden rounded-control border border-hairline">
                        {visibleFacilities.map((row) => (
                          <li key={row.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                            <div className="min-w-0">
                              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                                <span className="truncate">{row.name}</span>
                                {!row.isActive && <Badge variant="warn">Inactive</Badge>}
                              </p>
                              <p className="truncate text-xs text-ink-muted">
                                {FACILITY_TYPE_LABELS[row.type]} · {FACILITY_OWNERSHIP_LABELS[row.ownership]} ·{" "}
                                {row.subDistrictId ? (subDistrictNames[row.subDistrictId] ?? "Sub-district") : "No sub-district"}
                              </p>
                            </div>
                            {canManageChildren && (
                              <RowMenu label={`Actions for ${row.name}`}>
                                <MenuItem icon={Pencil} onSelect={() => setPane({ kind: "facility", record: row })}>
                                  Edit facility
                                </MenuItem>
                                <MenuItem icon={Power} onSelect={() => setPane({ kind: "toggle", record: row })}>
                                  {row.isActive ? "Deactivate facility" : "Reactivate facility"}
                                </MenuItem>
                                <MenuItem
                                  icon={Trash2}
                                  danger
                                  onSelect={() => setPane({ kind: "remove", target: "facility", record: row })}
                                >
                                  Delete facility
                                </MenuItem>
                              </RowMenu>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </section>

              {showDistrictActions && (
                <section aria-labelledby="drawer-district-actions" className="space-y-3 border-t border-hairline pt-5">
                  <h3
                    id="drawer-district-actions"
                    className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-muted"
                  >
                    District actions
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {canEditDistrict && onEditDistrict && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          close();
                          onEditDistrict();
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden />
                        Edit district
                      </Button>
                    )}
                    {onDeleteDistrict && (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          close();
                          onDeleteDistrict();
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        Delete district
                      </Button>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-ink-muted">
                    A district can only be deleted once it holds no sub-districts and no facilities.
                  </p>
                </section>
              )}
            </>
          )}

          {pane.kind === "sub-district" && (
            <SubDistrictStep
              district={district}
              regionId={regionId}
              record={pane.record}
              actions={actions}
              onCancel={() => setPane({ kind: "overview" })}
            />
          )}

          {pane.kind === "facility" && (
            <FacilityStep
              district={district}
              regionId={regionId}
              record={pane.record}
              actions={actions}
              onCancel={() => setPane({ kind: "overview" })}
            />
          )}

          {pane.kind === "toggle" && (
            <ConfirmStep
              action={actions.setFacilityActive}
              fields={{
                id: pane.record.id,
                regionId,
                districtId: district.id,
                isActive: pane.record.isActive ? "false" : "true",
              }}
              confirmLabel={pane.record.isActive ? "Deactivate facility" : "Reactivate facility"}
              danger={false}
              onCancel={() => setPane({ kind: "overview" })}
            >
              <p className="text-sm leading-relaxed text-ink-muted">
                {pane.record.isActive
                  ? "Nothing is deleted. Trainings already recorded here stay exactly as they are."
                  : "It will be selectable again straight away."}
              </p>
            </ConfirmStep>
          )}

          {pane.kind === "remove" && (
            <ConfirmStep
              action={pane.target === "sub-district" ? actions.deleteSubDistrict : actions.deleteFacility}
              fields={
                pane.target === "sub-district"
                  ? { id: pane.record.id, districtId: district.id, regionId }
                  : { id: pane.record.id, regionId, districtId: district.id }
              }
              confirmLabel={pane.target === "sub-district" ? "Delete sub-district" : "Delete facility"}
              danger
              onCancel={() => setPane({ kind: "overview" })}
            >
              <p className="text-sm leading-relaxed text-ink-muted">
                {pane.target === "sub-district"
                  ? "Facilities filed under it stay in the district without a sub-district, and nothing else is detached."
                  : "Any training that names this venue keeps its dates and loses the facility. No training, staff record or history is deleted."}{" "}
                The audit trail keeps who removed it and when.
              </p>
            </ConfirmStep>
          )}
        </div>
      )}
    </Dialog>
  );
}

/* ── Pieces ────────────────────────────────────────────────────────────────── */

function Fact({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof MapPin;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-control border border-hairline bg-surface-2/50 px-3 py-2">
      <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {label}
      </dt>
      <dd className="mt-1 truncate text-sm font-semibold text-ink">{value}</dd>
    </div>
  );
}

function MenuItem({
  icon: Icon,
  onSelect,
  danger = false,
  children,
}: {
  icon: typeof Pencil;
  onSelect: () => void;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      className={`flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-left text-sm font-semibold hover:bg-surface-2 ${
        danger ? "text-danger hover:bg-danger/10" : "text-ink"
      }`}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {children}
    </button>
  );
}

function SubDistrictStep({
  district,
  regionId,
  record,
  actions,
  onCancel,
}: {
  district: GeographyDistrict;
  regionId: string;
  record?: GeographySubDistrict;
  actions: DistrictDrawerActions;
  onCancel: () => void;
}) {
  const idPrefix = record ? `sub-${record.id}` : "sub-new";
  const [dirty, setDirty] = useState(false);
  return (
    <form
      action={record ? actions.updateSubDistrict : actions.createSubDistrict}
      onInput={() => setDirty(true)}
      className="space-y-4"
    >
      {record && <input type="hidden" name="id" value={record.id} />}
      <input type="hidden" name="districtId" value={district.id} />
      <input type="hidden" name="regionId" value={regionId} />
      <div className="rounded-control border border-hairline bg-surface-2/50 px-3 py-2 text-xs text-ink-muted">
        Parent district: <span className="font-semibold text-ink">{district.name}</span> · {district.name} is fixed for
        this workflow.
      </div>
      <div>
        <label htmlFor={`${idPrefix}-name`} className={labelClass}>
          Sub-district name <span className="text-danger">*</span>
        </label>
        <input
          id={`${idPrefix}-name`}
          name="name"
          required
          minLength={2}
          maxLength={120}
          defaultValue={record?.name ?? ""}
          autoFocus
          autoComplete="off"
          placeholder="e.g. Wa Central"
          className={inputClass}
        />
        <p className={hintClass}>Spell it the way the district writes it — this is the name the rest of the app offers.</p>
      </div>
      <StepFooter dirty={dirty} onCancel={onCancel} submitLabel={record ? "Save sub-district" : "Add sub-district"} />
    </form>
  );
}

function FacilityStep({
  district,
  regionId,
  record,
  actions,
  onCancel,
}: {
  district: GeographyDistrict;
  regionId: string;
  record?: GeographyFacility;
  actions: DistrictDrawerActions;
  onCancel: () => void;
}) {
  const idPrefix = record ? `facility-${record.id}` : "facility-new";
  const [dirty, setDirty] = useState(false);
  return (
    <form
      action={record ? actions.updateFacility : actions.createFacility}
      onInput={() => setDirty(true)}
      className="space-y-4"
    >
      {record && <input type="hidden" name="id" value={record.id} />}
      <input type="hidden" name="districtId" value={district.id} />
      <input type="hidden" name="regionId" value={regionId} />
      {/* A new facility starts active; an edit keeps whatever the record had. */}
      <input type="hidden" name="isActive" value={record ? String(record.isActive) : "true"} />

      <div className="rounded-control border border-hairline bg-surface-2/50 px-3 py-2 text-xs text-ink-muted">
        Parent district: <span className="font-semibold text-ink">{district.name}</span> · the sub-district list holds
        only this district’s sub-districts.
      </div>

      <div>
        <label htmlFor={`${idPrefix}-name`} className={labelClass}>
          Facility name <span className="text-danger">*</span>
        </label>
        <input
          id={`${idPrefix}-name`}
          name="name"
          required
          minLength={2}
          maxLength={120}
          defaultValue={record?.name ?? ""}
          autoFocus
          autoComplete="off"
          placeholder="e.g. Wa Regional Hospital"
          className={inputClass}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-type`} className={labelClass}>
            Facility type
          </label>
          <Select
            id={`${idPrefix}-type`}
            name="type"
            defaultValue={record?.type ?? "HEALTH_CENTRE"}
            options={FACILITY_TYPES.map((type) => ({ value: type, label: FACILITY_TYPE_LABELS[type] }))}
            onChange={() => setDirty(true)}
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-ownership`} className={labelClass}>
            Ownership
          </label>
          <Select
            id={`${idPrefix}-ownership`}
            name="ownership"
            defaultValue={record?.ownership ?? "GHS"}
            options={FACILITY_OWNERSHIPS.map((ownership) => ({
              value: ownership,
              label: FACILITY_OWNERSHIP_LABELS[ownership],
            }))}
            onChange={() => setDirty(true)}
          />
        </div>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-subdistrict`} className={labelClass}>
          Sub-district
        </label>
        <Select
          id={`${idPrefix}-subdistrict`}
          name="subDistrictId"
          defaultValue={record?.subDistrictId ?? ""}
          placeholder="— none —"
          options={[{ value: "", label: "— none —" }, ...district.subDistricts.map((sub) => ({ value: sub.id, label: sub.name }))]}
          onChange={() => setDirty(true)}
        />
        <p className={hintClass}>
          {district.subDistricts.length === 0
            ? "This district has no sub-districts yet. A facility can sit directly in the district."
            : "Optional. A facility is always offered with its district either way."}
        </p>
      </div>

      <StepFooter dirty={dirty} onCancel={onCancel} submitLabel={record ? "Save facility" : "Add facility"} />
    </form>
  );
}

/** One confirmation step: a sentence, the reason, and the one button that acts. */
function ConfirmStep({
  action,
  fields,
  confirmLabel,
  danger,
  onCancel,
  children,
}: {
  action: ManagedAction;
  fields: Record<string, string>;
  confirmLabel: string;
  danger: boolean;
  onCancel: () => void;
  children: ReactNode;
}) {
  return (
    <form action={action} className="space-y-4">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <div className="flex flex-wrap gap-2">
        <SubmitButton variant={danger ? "danger" : "primary"} pendingLabel="Working…">
          {confirmLabel}
        </SubmitButton>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/**
 * Save, or leave — but not by accident.
 *
 * A step is a real form: somebody may have typed a facility's name before
 * deciding they are in the wrong district. Cancel therefore does not silently
 * drop what they typed; it asks once, in place, and "Keep editing" puts them
 * back in the field they were in.
 */
function StepFooter({
  submitLabel,
  dirty,
  onCancel,
}: {
  submitLabel: string;
  dirty: boolean;
  onCancel: () => void;
}) {
  const [asking, setAsking] = useState(false);

  if (asking) {
    return (
      <div className="space-y-2 rounded-control border border-warn/40 bg-warn/10 px-3 py-3">
        <p className="text-sm font-medium text-ink">Leave without saving? What you typed here is not stored yet.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="danger" size="sm" onClick={onCancel}>
            Discard changes
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => setAsking(false)}>
            Keep editing
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2 pt-1">
      <SubmitButton pendingLabel="Saving…">{submitLabel}</SubmitButton>
      <Button type="button" variant="secondary" onClick={() => (dirty ? setAsking(true) : onCancel())}>
        Cancel
      </Button>
    </div>
  );
}
