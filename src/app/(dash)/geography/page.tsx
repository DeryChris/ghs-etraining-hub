import { Hospital, Landmark, Map, MapPin, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ListEmptyState } from "@/components/ui/empty-state";
import { hintClass, inputClass, labelClass } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ActionDialog } from "@/components/ui/action-dialog";
import { SubmitButton } from "@/components/ui/submit-button";
import { DataUnavailable } from "@/components/ui/data-unavailable";
import { DistrictCard } from "@/components/geography/district-card";
import { RegionActions } from "@/components/geography/region-actions";
import { withDeadline } from "@/lib/server/page-data";
import { LIVE_REGION } from "@/lib/ghs-constants";
import {
  createDistrictAction,
  createFacilityAction,
  createSubDistrictAction,
  deleteDistrictAction,
  deleteFacilityAction,
  deleteSubDistrictAction,
  setFacilityActiveAction,
  updateDistrictAction,
  updateFacilityAction,
  updateRegionAction,
  updateSubDistrictAction,
} from "@/lib/server/actions/geography";
import { DISTRICT_KINDS, DISTRICT_KIND_LABELS } from "@/lib/labels";
import { countHierarchy, type GeographyRegion } from "@/lib/geography";
import { requireRole } from "@/lib/server/rbac";
import { districtScopeOf } from "@/lib/server/district-scope";
import { listLiveGeography, listLiveGeographyForDistrict } from "@/lib/server/taxonomy-queries";

export const dynamic = "force-dynamic";

export const metadata = { title: "Geography & Facilities" };

function first(value: string | string[] | undefined): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/**
 * Geography & Facilities — one operational region, read at a glance.
 *
 * The page used to be a management console: region chips (sixteen of them, only
 * one of which the service covers), an inline district list, an inline edit form
 * per district, and a sub-district and facility panel that unfolded further down
 * the same page. Every one of those forms pushed the thing being read off the
 * screen, and the reference regions sat beside the real one as though choosing
 * them were an option.
 *
 * It is now two layers. The page shows the Upper West Region, its counts and a
 * directory of district cards. Everything that changes a record is an overlay
 * opened from a card (see `components/geography/`), so the directory never moves
 * under the pointer and the page can be read without being navigated.
 *
 * The other region records in `regions` are untouched. They are shared reference
 * data — a staff row, a training or a facility may point at them — and hiding
 * them is a read filter (`listLiveGeography`), never a delete. Nothing here
 * removes, renames or re-parents a record to make the page show one region.
 */
export default async function GeographyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  /*
   * Regions and districts are national reference data, so only an administrator
   * creates or renames them. Everything below a district — its sub-districts and
   * its facilities — changes in the district that lives with it, which is the
   * work of that district's HR officer. The page shows each caller their own
   * slice; the actions refuse anything outside it, whether or not a form was
   * rendered.
   */
  const session = await requireRole(["SYSTEM_ADMIN", "DISTRICT_HR"]);
  const scope = districtScopeOf(session);
  const canManageNational = !scope.scoped;
  const canManageChildren = canManageNational || Boolean(scope.districtId);

  const query = await searchParams;
  const notice = first(query.notice);
  const error = first(query.error);

  const loaded = await withDeadline("geography", () =>
    scope.scoped ? listLiveGeographyForDistrict(scope.districtId) : listLiveGeography(),
  );
  if (!loaded.ok) {
    return (
      <DataUnavailable
        title="Geography did not load"
        description="The districts, sub-districts and facilities could not be read in time. Nothing was changed."
        requestId={loaded.requestId}
      />
    );
  }

  const region: GeographyRegion | null = loaded.data[0] ?? null;
  const counts = countHierarchy(region?.districts ?? []);
  const scopedDistrict = region?.districts[0] ?? null;

  const description = canManageNational
    ? `Manage the districts, sub-districts and health facilities within the ${LIVE_REGION.name} Region.`
    : `Manage the sub-districts and health facilities of ${scopedDistrict?.name ?? "your district"}. Districts and regions are national reference data, changed by an administrator.`;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Administration"
        title="Geography & Facilities"
        description={description}
        actions={region && canManageNational ? <AddDistrictDialog region={region} /> : undefined}
      />

      <Notice notice={notice} error={error} />

      {!region && scope.scoped ? (
        <ListEmptyState
          title="Your account is not attached to a district yet"
          description="A district officer manages the sub-districts and facilities of one district. An administrator attaches your account to a district; until then this page has nothing it may show you."
        />
      ) : !region ? (
        <ListEmptyState
          title={`The ${LIVE_REGION.name} Region is not in the reference data yet`}
          description={`Regions, districts and facilities come from the seed. Run npm run db:seed:geography to load the ${LIVE_REGION.name} Region, then reload this page. Nothing was changed by opening it.`}
        />
      ) : (
        <>
          {/* ── The one operational region ───────────────────────────────── */}
          <section
            aria-labelledby="region-overview-heading"
            className="relative isolate overflow-hidden rounded-card border border-hairline bg-surface shadow-panel"
          >
            {/* A wash rather than an asset: nothing to load, nothing to mismatch in dark mode. */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(120%_140%_at_0%_0%,rgb(0_107_63_/_0.14),transparent_60%),radial-gradient(90%_120%_at_100%_0%,rgb(252_209_22_/_0.18),transparent_55%)]"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute -right-16 -top-24 -z-10 h-64 w-64 rounded-full border border-primary/15"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute -right-6 -top-10 -z-10 h-40 w-40 rounded-full border border-primary/20"
            />

            <div className="flex flex-col gap-6 p-6 sm:p-7 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex min-w-0 items-start gap-4">
                <span
                  aria-hidden
                  className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-primary text-primary-ink shadow-panel"
                >
                  <MapPin className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">Regional overview</p>
                  <h2 id="region-overview-heading" className="mt-1 text-xl font-bold tracking-tight text-ink sm:text-2xl">
                    {region.name} Region
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Badge variant="success">Active region</Badge>
                    <span className="text-xs text-ink-muted">
                      Operational region · code {region.code}
                    </span>
                  </div>
                  <p className="mt-3 max-w-prose text-sm leading-relaxed text-ink-muted">
                    {canManageNational
                      ? "The region this library serves. Every district, sub-district and facility a training can be held at is maintained from this page."
                      : `The sub-districts and facilities of ${scopedDistrict?.name ?? "your district"} are maintained from this page. Districts and regions belong to the national reference data.`}
                  </p>
                  <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm font-semibold text-ink">
                    <span className="tabular-nums">{counts.districts}</span> districts
                    <span aria-hidden className="text-ink-muted">
                      ·
                    </span>
                    <span className="tabular-nums">{counts.subDistricts}</span> sub-districts
                    <span aria-hidden className="text-ink-muted">
                      ·
                    </span>
                    <span className="tabular-nums">{counts.facilities}</span> facilities
                  </p>
                </div>
              </div>

              <div className="shrink-0">
                <RegionActions
                  region={{ id: region.id, code: region.code, name: region.name }}
                  counts={counts}
                  canEdit={canManageNational}
                  updateRegion={updateRegionAction}
                />
              </div>
            </div>
          </section>

          {/* ── Compact statistics ───────────────────────────────────────── */}
          <section aria-label="Geographical statistics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "Active region", value: 1, icon: MapPin, tone: "text-primary" },
              { label: "Districts", value: counts.districts, icon: Map, tone: "text-primary" },
              { label: "Sub-districts", value: counts.subDistricts, icon: Landmark, tone: "text-ink" },
              { label: "Facilities", value: counts.facilities, icon: Hospital, tone: "text-ink" },
            ].map((card) => (
              <div key={card.label} className="rounded-card border border-hairline bg-surface p-4 shadow-panel">
                <card.icon className={`h-4 w-4 ${card.tone}`} aria-hidden />
                <p className="mt-2 text-2xl font-bold tabular-nums text-ink">{card.value}</p>
                <p className="mt-0.5 text-xs leading-snug text-ink-muted">{card.label}</p>
              </div>
            ))}
          </section>

          {/* ── District directory ───────────────────────────────────────── */}
          <section aria-labelledby="districts-heading" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="districts-heading" className="text-lg font-bold text-ink">
                  Districts
                </h2>
                <p className="mt-0.5 text-sm text-ink-muted">
                  Manage the districts and their associated sub-districts and facilities.
                </p>
              </div>
              {canManageNational && <AddDistrictDialog region={region} variant="secondary" />}
            </div>

            {region.districts.length === 0 ? (
              <ListEmptyState
                title="No districts found"
                description={`Add a district to begin organising the ${region.name} Region's geographical structure.`}
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {region.districts.map((district) => (
                  <DistrictCard
                    key={district.id}
                    district={district}
                    regionId={region.id}
                    regionName={region.name}
                    canEditDistrict={canManageNational}
                    canManageChildren={canManageChildren}
                    updateDistrict={updateDistrictAction}
                    deleteDistrict={deleteDistrictAction}
                    drawer={{
                      createSubDistrict: createSubDistrictAction,
                      updateSubDistrict: updateSubDistrictAction,
                      deleteSubDistrict: deleteSubDistrictAction,
                      createFacility: createFacilityAction,
                      updateFacility: updateFacilityAction,
                      setFacilityActive: setFacilityActiveAction,
                      deleteFacility: deleteFacilityAction,
                    }}
                  />
                ))}
              </div>
            )}
          </section>

          <p className="rounded-card border border-dashed border-hairline bg-surface-2/40 px-4 py-3 text-xs leading-relaxed text-ink-muted">
            This page shows the {region.name} Region only. The other regional records stay in the database as shared
            reference data — staff postings, trainings and facilities already point at them — and are not deleted,
            renamed or detached here. A region or district can only be removed once nothing below it remains.
          </p>
        </>
      )}
    </div>
  );
}

/**
 * Adding a district, in a modal.
 *
 * The parent region is fixed and shown as a read-only line: this platform serves
 * one region, so a region dropdown would be a choice with one right answer and
 * several wrong ones. The form is the same server action the page always used.
 */
function AddDistrictDialog({
  region,
  variant = "primary",
}: {
  region: GeographyRegion;
  variant?: "primary" | "secondary";
}) {
  return (
    <ActionDialog
      label={
        <>
          <Plus className="h-4 w-4" aria-hidden />
          Add district
        </>
      }
      title="Add a district"
      description={`Add a district or municipality to the ${region.name} Region.`}
      variant={variant}
      buttonSize="md"
    >
      <form action={createDistrictAction} className="space-y-4">
        <input type="hidden" name="regionId" value={region.id} />
        <div className="rounded-control border border-hairline bg-surface-2/50 px-3 py-2 text-xs text-ink-muted">
          Parent region: <span className="font-semibold text-ink">{region.name} Region</span> · fixed for this workflow.
        </div>
        <div>
          <label htmlFor="new-district-name" className={labelClass}>
            District name <span className="text-danger">*</span>
          </label>
          <input
            id="new-district-name"
            name="name"
            required
            minLength={2}
            maxLength={120}
            autoFocus
            autoComplete="off"
            placeholder="e.g. Wa Municipal"
            className={inputClass}
          />
          <p className={hintClass}>Spell it the way the directorate writes it — trainings will offer exactly this name.</p>
        </div>
        <div>
          <label htmlFor="new-district-kind" className={labelClass}>
            Kind
          </label>
          <Select
            id="new-district-kind"
            name="kind"
            defaultValue="DISTRICT"
            options={DISTRICT_KINDS.map((kind) => ({ value: kind, label: DISTRICT_KIND_LABELS[kind] }))}
          />
        </div>
        <div>
          <label htmlFor="new-district-capital" className={labelClass}>
            Capital <span className="font-normal normal-case tracking-normal text-ink-muted">(optional)</span>
          </label>
          <input
            id="new-district-capital"
            name="capital"
            maxLength={120}
            autoComplete="off"
            placeholder="e.g. Wa"
            className={inputClass}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <SubmitButton pendingLabel="Saving…">Save district</SubmitButton>
        </div>
      </form>
    </ActionDialog>
  );
}
