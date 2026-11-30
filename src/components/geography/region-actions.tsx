"use client";

import { useRef } from "react";
import { Info, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { RowMenu } from "@/components/ui/row-menu";
import { SubmitButton } from "@/components/ui/submit-button";
import { inputClass, labelClass } from "@/components/ui/input";
import { facilityCountLabel, subDistrictCountLabel, type HierarchyCounts } from "@/lib/geography";
import type { ManagedAction } from "@/components/geography/district-drawer";

/**
 * The region card's menu: read the region, or correct its name and code.
 *
 * There is deliberately no "delete region" here. The Upper West Region is the
 * row every staff posting, training location and district hangs from; removing
 * it is not an ordinary administrative action on a page that displays one
 * region. The server action still exists and still refuses while districts
 * belong to it — this menu simply does not offer it.
 */
export function RegionActions({
  region,
  counts,
  canEdit,
  updateRegion,
}: {
  region: { id: string; code: string; name: string };
  counts: HierarchyCounts;
  canEdit: boolean;
  updateRegion: ManagedAction;
}) {
  const openDetails = useRef<(() => void) | null>(null);
  const openEdit = useRef<(() => void) | null>(null);

  return (
    <>
      <RowMenu label={`Actions for the ${region.name} Region`}>
        <button
          type="button"
          role="menuitem"
          onClick={() => openDetails.current?.()}
          className="flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-left text-sm font-semibold text-ink hover:bg-surface-2"
        >
          <Info className="h-4 w-4" aria-hidden />
          View region details
        </button>
        {canEdit && (
          <button
            type="button"
            role="menuitem"
            onClick={() => openEdit.current?.()}
            className="flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-left text-sm font-semibold text-ink hover:bg-surface-2"
          >
            <Pencil className="h-4 w-4" aria-hidden />
            Edit region details
          </button>
        )}
      </RowMenu>

      <Dialog
        size="sm"
        title={`${region.name} Region`}
        description="The one operational region this platform serves."
        trigger={({ open }) => {
          openDetails.current = open;
          return null;
        }}
      >
        <dl className="grid grid-cols-2 gap-3">
          {[
            { label: "Region code", value: region.code },
            { label: "Status", value: "Active operational region" },
            { label: "Districts", value: String(counts.districts) },
            { label: "Sub-districts", value: String(counts.subDistricts) },
            { label: "Facilities", value: String(counts.facilities) },
          ].map((row) => (
            <div key={row.label} className="rounded-control border border-hairline bg-surface-2/50 px-3 py-2">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{row.label}</dt>
              <dd className="mt-1 text-sm font-semibold text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs leading-relaxed text-ink-muted">
          {counts.districts} districts, {subDistrictCountLabel(counts.subDistricts)} and{" "}
          {facilityCountLabel(counts.facilities)} are maintained here. Other national region records stay in the
          database as reference data and are not shown or changed on this page.
        </p>
      </Dialog>

      {canEdit && (
        <Dialog
          size="sm"
          title="Edit region details"
          description="The name and code appear wherever this region is offered, including staff postings and training locations."
          trigger={({ open }) => {
            openEdit.current = open;
            return null;
          }}
        >
          <form action={updateRegion} className="space-y-4">
            <input type="hidden" name="id" value={region.id} />
            <div>
              <label htmlFor={`region-name-${region.id}`} className={labelClass}>
                Name <span className="text-danger">*</span>
              </label>
              <input
                id={`region-name-${region.id}`}
                name="name"
                required
                minLength={2}
                maxLength={120}
                defaultValue={region.name}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor={`region-code-${region.id}`} className={labelClass}>
                Code
              </label>
              <input
                id={`region-code-${region.id}`}
                name="code"
                maxLength={8}
                defaultValue={region.code}
                className={inputClass}
              />
              <p className="mt-1.5 text-xs text-ink-muted">
                Keep the code the rest of the country uses for this region unless there is a reason not to.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <SubmitButton pendingLabel="Saving…">Save region</SubmitButton>
              <Button type="reset" variant="ghost">
                Reset
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
