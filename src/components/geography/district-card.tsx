"use client";

import { useRef, type ReactNode } from "react";
import { ArrowRight, Hospital, Landmark, Map, Pencil, PanelRight, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { RowMenu } from "@/components/ui/row-menu";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { inputClass, labelClass } from "@/components/ui/input";
import { DISTRICT_KINDS, DISTRICT_KIND_LABELS } from "@/lib/labels";
import { facilityCountLabel, subDistrictCountLabel, type GeographyDistrict } from "@/lib/geography";
import { DistrictDrawer, type DistrictDrawerActions, type ManagedAction } from "@/components/geography/district-drawer";

/**
 * One district in the directory.
 *
 * The card is for reading and for choosing: a name, what kind of district it is,
 * two counts and one way in. Everything that changes something — the drawer, the
 * edit form, a deletion — is an overlay, and the overlays are mounted beside the
 * card rather than inside the three-dot menu, because the menu is portalled and
 * unmounts the moment it closes (the same mistake that made the user directory's
 * row actions do nothing at all).
 */
export function DistrictCard({
  district,
  regionId,
  regionName,
  canEditDistrict,
  canManageChildren,
  updateDistrict,
  deleteDistrict,
  drawer,
}: {
  district: GeographyDistrict;
  regionId: string;
  regionName: string;
  /** Only an administrator renames or removes a district. */
  canEditDistrict: boolean;
  /** District HR keeps the sub-districts and facilities of their own district. */
  canManageChildren: boolean;
  updateDistrict: ManagedAction;
  deleteDistrict: ManagedAction;
  drawer: DistrictDrawerActions;
}) {
  const openDrawer = useRef<(() => void) | null>(null);
  const openEdit = useRef<(() => void) | null>(null);
  const openDelete = useRef<(() => void) | null>(null);

  const inactive = district.facilities.filter((row) => !row.isActive).length;

  return (
    <article className="flex flex-col gap-4 rounded-card border border-hairline bg-surface p-5 shadow-panel transition-shadow duration-base hover:shadow-lift motion-reduce:transition-none">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden
            className="grid h-10 w-10 shrink-0 place-items-center rounded-control bg-primary/10 text-primary"
          >
            <Map className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-ink">{district.name}</h3>
            <p className="mt-0.5 truncate text-xs text-ink-muted">
              {district.capital ? `Capital: ${district.capital}` : "Capital not recorded"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Badge variant="outline">{DISTRICT_KIND_LABELS[district.kind]}</Badge>
          <RowMenu label={`Actions for ${district.name}`}>
            <MenuItem icon={PanelRight} onSelect={() => openDrawer.current?.()}>
              View district details
            </MenuItem>
            {canEditDistrict && (
              <MenuItem icon={Pencil} onSelect={() => openEdit.current?.()}>
                Edit district
              </MenuItem>
            )}
            {canEditDistrict && (
              <MenuItem icon={Trash2} danger onSelect={() => openDelete.current?.()}>
                Delete district
              </MenuItem>
            )}
          </RowMenu>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-2">
        <div className="rounded-control border border-hairline bg-surface-2/40 px-3 py-2">
          <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <Landmark className="h-3.5 w-3.5" aria-hidden />
            Sub-districts
          </dt>
          <dd className="mt-1 text-lg font-bold tabular-nums text-ink">{district.subDistricts.length}</dd>
        </div>
        <div className="rounded-control border border-hairline bg-surface-2/40 px-3 py-2">
          <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <Hospital className="h-3.5 w-3.5" aria-hidden />
            Facilities
          </dt>
          <dd className="mt-1 flex flex-wrap items-baseline gap-x-2 text-lg font-bold tabular-nums text-ink">
            {district.facilities.length}
            {inactive > 0 && (
              <span className="text-[11px] font-semibold text-warn">
                {inactive} inactive
              </span>
            )}
          </dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={() => openDrawer.current?.()}
        className={buttonClass({ variant: "secondary", className: "mt-auto w-full justify-between" })}
      >
        Manage district
        <ArrowRight className="h-4 w-4" aria-hidden />
      </button>

      <DistrictDrawer
        district={district}
        regionId={regionId}
        regionName={regionName}
        actions={drawer}
        canManageChildren={canManageChildren}
        canEditDistrict={canEditDistrict}
        onEditDistrict={() => openEdit.current?.()}
        onDeleteDistrict={canEditDistrict ? () => openDelete.current?.() : undefined}
        trigger={({ open }) => {
          openDrawer.current = open;
          return null;
        }}
      />

      {canEditDistrict && (
        <>
          <Dialog
            size="sm"
            title={`Edit ${district.name}`}
            description={`The district stays in the ${regionName} Region; its sub-districts and facilities are not touched.`}
            trigger={({ open }) => {
              openEdit.current = open;
              return null;
            }}
          >
            <form action={updateDistrict} className="space-y-4">
              <input type="hidden" name="id" value={district.id} />
              <input type="hidden" name="regionId" value={regionId} />
              <div>
                <label htmlFor={`district-name-${district.id}`} className={labelClass}>
                  District name <span className="text-danger">*</span>
                </label>
                <input
                  id={`district-name-${district.id}`}
                  name="name"
                  required
                  minLength={2}
                  maxLength={120}
                  defaultValue={district.name}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor={`district-kind-${district.id}`} className={labelClass}>
                  Kind
                </label>
                <Select
                  id={`district-kind-${district.id}`}
                  name="kind"
                  defaultValue={district.kind}
                  options={DISTRICT_KINDS.map((kind) => ({ value: kind, label: DISTRICT_KIND_LABELS[kind] }))}
                />
              </div>
              <div>
                <label htmlFor={`district-capital-${district.id}`} className={labelClass}>
                  Capital <span className="font-normal normal-case tracking-normal text-ink-muted">(optional)</span>
                </label>
                <input
                  id={`district-capital-${district.id}`}
                  name="capital"
                  maxLength={120}
                  defaultValue={district.capital ?? ""}
                  className={inputClass}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <SubmitButton pendingLabel="Saving…">Save district</SubmitButton>
              </div>
            </form>
          </Dialog>

          <Dialog
            size="sm"
            title={`Delete ${district.name}?`}
            description="A district can only be deleted once it holds no sub-districts and no facilities."
            trigger={({ open }) => {
              openDelete.current = open;
              return null;
            }}
          >
            {({ close }) => (
              <form action={deleteDistrict} className="space-y-4">
                <input type="hidden" name="id" value={district.id} />
                <input type="hidden" name="regionId" value={regionId} />
                <p className="rounded-control border border-warn/40 bg-warn/10 px-3 py-2 text-sm leading-relaxed text-ink">
                  {district.name} currently holds {subDistrictCountLabel(district.subDistricts.length)} and{" "}
                  {facilityCountLabel(district.facilities.length)}. If either is not zero the server refuses this, and
                  nothing is deleted.
                </p>
                <div className="flex flex-wrap gap-2">
                  <SubmitButton variant="danger" pendingLabel="Deleting…">
                    Delete district
                  </SubmitButton>
                  <Button type="button" variant="secondary" onClick={close}>
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </Dialog>
        </>
      )}
    </article>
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
