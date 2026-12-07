"use client";

import { useActionState, useRef, useState, type ReactNode, type RefObject } from "react";
import { Check, Copy, KeyRound, Loader2, Settings2, UserCheck, UserPen, UserX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useActionToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { RowMenu } from "@/components/ui/row-menu";
import { hintClass, inputClass, labelClass } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { STAFF_ROLE_HINTS, STAFF_ROLE_LABELS } from "@/lib/labels";
import { staffRoleOf, STAFF_ROLE_VALUES, type Role, type StaffRole } from "@/lib/rbac/capabilities";
import {
  changeUserRoleAction,
  resetUserPasswordAction,
  sendPasswordResetAction,
  setUserAccessAction,
  setUserActiveAction,
  updateUserDetailsAction,
  type CredentialState,
  type UserActionState,
} from "@/lib/server/actions/users";
import { SITE } from "@/lib/site";
import {
  facilitiesFor,
  subDistrictsFor,
  type PostingDistrict,
  type PostingFacility,
  type PostingSubDistrict,
} from "@/lib/posting";

const INITIAL: UserActionState = { ok: false, message: null };
const INITIAL_CREDENTIALS: CredentialState = { ok: false, message: null };
/** A person with no posting recorded — the shape most payroll rows arrive in. */
const EMPTY_POSTING = { districtId: null, subDistrictId: null, facilityId: null } as const;

export interface FieldOption {
  id: string;
  name: string;
  areas: { id: string; name: string }[];
}

function Result({ state }: { state: UserActionState }) {
  if (!state.message) return null;
  return (
    <p role="status" className={state.ok ? "text-sm font-medium text-primary" : "text-sm font-medium text-danger"}>
      {state.message}
    </p>
  );
}

/**
 * Everything an administrator may do to somebody else's account, in overlays
 * rather than on pages of their own. The row keeps its place in the table, so
 * a reset does not lose the administrator's context in a list of twelve people.
 *
 * The server refuses the same operations independently — `isSelf` only explains
 * why the buttons are absent.
 */
export function UserRowActions({
  userId,
  fullName,
  email,
  role,
  region,
  grade,
  facility,
  isActive,
  isUnitHead,
  isSelf,
  fields,
  grants,
  assignableRoles = STAFF_ROLE_VALUES,
  districts = [],
  subDistricts = [],
  facilities = [],
  lockedDistrict = null,
  posting = EMPTY_POSTING,
  compact = false,
}: {
  userId: string;
  fullName: string;
  email: string | null;
  role: Role;
  region: string | null;
  grade: string | null;
  facility: string | null;
  isActive: boolean;
  isUnitHead: boolean;
  isSelf: boolean;
  fields: FieldOption[];
  grants: { fieldIds: string[]; areaIds: string[] };
  /** What the signed-in person may hand out. A district HR cannot mint admins. */
  assignableRoles?: readonly StaffRole[];
  /** The establishment list, already narrowed to the caller's scope by the page. */
  districts?: readonly PostingDistrict[];
  subDistricts?: readonly PostingSubDistrict[];
  facilities?: readonly PostingFacility[];
  /** A district officer cannot post somebody outside their own district. */
  lockedDistrict?: { id: string; name: string } | null;
  /** Where the person is filed today, so the editor opens on it rather than blank. */
  posting?: { districtId: string | null; subDistrictId: string | null; facilityId: string | null };
  /**
   * Draw one menu instead of four buttons.
   *
   * A directory of six thousand rows does not have room for four prominent
   * controls per person, and a destructive one among them is a mis-click waiting
   * to happen. Compact mode keeps every action — and every permission check —
   * and hides them behind a single menu, with the account-closing control
   * separated from the rest.
   *
   * The dialogs stay mounted in the row, not in the menu. The menu is portalled
   * and unmounts the moment it closes, and the first version of this drew the
   * dialogs *inside* it: choosing "Details" opened a dialog and then unmounted it
   * in the same click, so nothing appeared at all. The menu now only asks the
   * already-mounted dialog to open.
   */
  compact?: boolean;
}) {
  /** Handles registered by the mounted dialogs, so the menu can open them. */
  const openDetails = useRef<(() => void) | null>(null);
  const openAccess = useRef<(() => void) | null>(null);
  const openPassword = useRef<(() => void) | null>(null);
  const toggleButton = useRef<HTMLButtonElement | null>(null);

  if (isSelf) {
    return (
      <div className="space-y-1">
        <Badge variant="outline">This is you</Badge>
        <p className={hintClass}>Another administrator must change your role or close your account.</p>
      </div>
    );
  }

  if (!compact) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <ResetPasswordDialog userId={userId} fullName={fullName} />
        {role !== "LEARNER" && <AccessDialog userId={userId} fullName={fullName} fields={fields} grants={grants} />}
        <DetailsDialog
          userId={userId}
          fullName={fullName}
          email={email ?? ""}
          role={role}
          isUnitHead={isUnitHead}
          region={region}
          grade={grade}
          facility={facility}
          assignableRoles={assignableRoles}
          districts={districts}
          subDistricts={subDistricts}
          facilities={facilities}
          lockedDistrict={lockedDistrict}
          posting={posting}
        />
        <ActiveToggle userId={userId} isActive={isActive} fullName={fullName} />
      </div>
    );
  }

  return (
    <>
      <RowMenu label={`Account actions for ${fullName}`}>
        <MenuItem icon={UserPen} onSelect={() => openDetails.current?.()}>
          View and edit details
        </MenuItem>
        {role !== "LEARNER" && (
          <MenuItem icon={Settings2} onSelect={() => openAccess.current?.()}>
            Programme access
          </MenuItem>
        )}
        <MenuItem icon={KeyRound} onSelect={() => openPassword.current?.()}>
          Reset password
        </MenuItem>
        <div className="my-1 border-t border-hairline" />
        <MenuItem
          icon={isActive ? UserX : UserCheck}
          danger={isActive}
          onSelect={() => toggleButton.current?.click()}
        >
          {isActive ? "Deactivate account" : "Reactivate account"}
        </MenuItem>
      </RowMenu>

      {/*
        Mounted in the row rather than inside the portal: a dialog rendered inside
        a menu dies with the menu, which is exactly how the actions came to do
        nothing at all.
      */}
      <DetailsDialog
        userId={userId}
        fullName={fullName}
        email={email ?? ""}
        role={role}
        isUnitHead={isUnitHead}
        region={region}
        grade={grade}
        facility={facility}
        assignableRoles={assignableRoles}
        districts={districts}
        subDistricts={subDistricts}
        facilities={facilities}
        lockedDistrict={lockedDistrict}
        posting={posting}
        trigger={({ open }) => {
          openDetails.current = open;
          return null;
        }}
      />
      {role !== "LEARNER" && (
        <AccessDialog
          userId={userId}
          fullName={fullName}
          fields={fields}
          grants={grants}
          trigger={({ open }) => {
            openAccess.current = open;
            return null;
          }}
        />
      )}
      <ResetPasswordDialog
        userId={userId}
        fullName={fullName}
        trigger={({ open }) => {
          openPassword.current = open;
          return null;
        }}
      />
      <ActiveToggle userId={userId} isActive={isActive} fullName={fullName} hideTrigger triggerRef={toggleButton} />
    </>
  );
}

/** One line in the row menu. */
function MenuItem({
  icon: Icon,
  onSelect,
  danger = false,
  children,
}: {
  icon: typeof UserPen;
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

// Password

function ResetPasswordDialog({
  userId,
  fullName,
  trigger,
}: {
  userId: string;
  fullName: string;
  /** Replaces the default trigger; compact mode hands in one that only registers `open`. */
  trigger?: (props: { open: () => void; expanded: boolean }) => ReactNode;
}) {
  const [state, formAction, pending] = useActionState<CredentialState, FormData>(resetUserPasswordAction, INITIAL_CREDENTIALS);
  const [resetState, resetAction] = useActionState<UserActionState, FormData>(sendPasswordResetAction, INITIAL);
  useActionToast(resetState, { success: "Reset link issued. Hand it over in person where you can." });
  const [copied, setCopied] = useState(false);

  return (
    <Dialog
      size="sm"
      title="Reset password"
      description={`Set a temporary password for ${fullName}. Their open sessions are signed out.`}
      trigger={
        trigger ??
        (({ open }) => (
          <Button type="button" size="sm" variant="ghost" onClick={open} aria-label={`Reset password for ${fullName}`}>
            <KeyRound className="h-4 w-4" aria-hidden />
            Password
          </Button>
        ))
      }
    >
      <div className="space-y-5">
        {!state.credentials ? (
          <form action={formAction} data-draft={`reset-password-${userId}`} className="space-y-3">
            <input type="hidden" name="userId" value={userId} />
            <p className="text-sm leading-relaxed text-ink-muted">
              Generates a random password and clears any lockout. You read it once, here, and hand it over — nothing is
              e-mailed and nothing is stored in readable form.
            </p>
            <Button type="submit" className="w-full" disabled={pending} aria-busy={pending}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {pending ? "Resetting…" : "Set a temporary password"}
            </Button>
            {state.message && !state.ok && (
              <p role="alert" className="text-sm text-danger">
                {state.message}
              </p>
            )}
          </form>
        ) : (
          <div className="space-y-3">
            <div className="rounded-control border border-primary/30 bg-primary/5 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">New credentials</p>
              <dl className="mt-2 space-y-1 font-mono text-sm text-ink">
                <div className="flex gap-2">
                  <dt className="w-16 shrink-0 text-ink-muted">e-mail</dt>
                  <dd className="break-all">{state.credentials.email}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-16 shrink-0 text-ink-muted">password</dt>
                  <dd className="break-all font-semibold">{state.credentials.password}</dd>
                </div>
              </dl>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={async () => {
                await navigator.clipboard?.writeText(
                  `${SITE.name}\n${state.credentials?.email}\nPassword: ${state.credentials?.password}`,
                );
                setCopied(true);
              }}
            >
              {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              {copied ? "Copied" : "Copy details"}
            </Button>
            <p className="text-xs text-ink-muted">
              This password is not shown again. If it is lost, reset it again — that is the recovery path.
            </p>
          </div>
        )}

        <details className="rounded-control border border-hairline bg-surface-2 px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-ink">Or issue a one-time link instead</summary>
          <form action={resetAction} data-draft={`reset-link-${userId}`} className="mt-3 space-y-2">
            <input type="hidden" name="userId" value={userId} />
            <p className="text-xs leading-relaxed text-ink-muted">
              A link lets them choose their own password. It works once and expires in an hour.
            </p>
            <SubmitButton variant="secondary" size="sm" pendingLabel="Creating…">
              Create reset link
            </SubmitButton>
            <Result state={resetState} />
          </form>
        </details>
      </div>
    </Dialog>
  );
}

// Access

function AccessDialog({
  userId,
  fullName,
  fields,
  grants,
  trigger,
}: {
  userId: string;
  fullName: string;
  fields: FieldOption[];
  grants: { fieldIds: string[]; areaIds: string[] };
  trigger?: (props: { open: () => void; expanded: boolean }) => ReactNode;
}) {
  const [state, formAction, pending] = useActionState<UserActionState, FormData>(setUserAccessAction, INITIAL);
  useActionToast(state, { success: "Access updated." });
  const [openField, setOpenField] = useState<string | null>(null);

  return (
    <Dialog
      size="lg"
      title="Programme access"
      description={`What ${fullName} may work on. A Programme Area grant covers every Programme Field inside it, including ones added later.`}
      trigger={
        trigger ??
        (({ open }) => (
          <Button type="button" size="sm" variant="ghost" onClick={open} aria-label={`Manage programme access for ${fullName}`}>
            <Settings2 className="h-4 w-4" aria-hidden />
            Access
          </Button>
        ))
      }
    >
      <form action={formAction} data-draft={`access-${userId}`} className="space-y-4">
        <input type="hidden" name="userId" value={userId} />

        <div className="space-y-2">
          {fields.map((field) => {
            const holdsField = grants.fieldIds.includes(field.id);
            const expanded = openField === field.id || (!holdsField && openField === null && false);
            const areasHeld = field.areas.filter((area) => grants.areaIds.includes(area.id)).length;
            return (
              <div key={field.id} className="rounded-control border border-hairline bg-surface p-3">
                <div className="flex items-start justify-between gap-3">
                  <label className="flex items-start gap-2.5 text-sm font-semibold text-ink">
                    <input
                      type="checkbox"
                      name="fieldId"
                      value={field.id}
                      defaultChecked={holdsField}
                      className="mt-0.5 h-4 w-4 rounded border-hairline text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    />
                    <span>
                      {field.name}
                      <span className="block text-xs font-normal text-ink-muted">
                        Whole Programme Area · {field.areas.length} Programme Field{field.areas.length === 1 ? "" : "s"}
                        {areasHeld > 0 && !holdsField ? ` · ${areasHeld} Programme Field${areasHeld === 1 ? "" : "s"} selected individually` : ""}
                      </span>
                    </span>
                  </label>
                  {field.areas.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setOpenField(expanded ? null : field.id)}
                      aria-expanded={expanded}
                      className="shrink-0 rounded-full px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/10"
                    >
                      {expanded ? "Hide Programme Fields" : "Choose Programme Fields"}
                    </button>
                  )}
                </div>

                {expanded && (
                  <ul className="mt-3 grid gap-1.5 border-t border-hairline pt-3 sm:grid-cols-2">
                    {field.areas.map((area) => (
                      <li key={area.id}>
                        <label className="flex items-start gap-2 text-xs text-ink">
                          <input
                            type="checkbox"
                            name="areaId"
                            value={area.id}
                            defaultChecked={grants.areaIds.includes(area.id)}
                            className="mt-0.5 h-3.5 w-3.5 rounded border-hairline text-primary"
                          />
                          {area.name}
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>

        <p className="text-xs leading-relaxed text-ink-muted">
          Selecting a whole Programme Area also covers its Programme Fields. Select either the Programme Area or individual Programme Fields, not both.
        </p>

        <Button type="submit" className="w-full" disabled={pending} aria-busy={pending}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {pending ? "Saving…" : "Save access"}
        </Button>
        <Result state={state} />
      </form>
    </Dialog>
  );
}

// Details

function DetailsDialog({
  userId,
  fullName,
  email,
  role,
  isUnitHead,
  region,
  grade,
  facility,
  assignableRoles,
  districts,
  subDistricts,
  facilities,
  lockedDistrict,
  posting,
  trigger,
}: {
  userId: string;
  fullName: string;
  email: string | null;
  role: Role;
  isUnitHead: boolean;
  region: string | null;
  grade: string | null;
  /** The payroll sheet's spelling of the facility, when there is one. */
  facility: string | null;
  assignableRoles: readonly StaffRole[];
  districts: readonly PostingDistrict[];
  subDistricts: readonly PostingSubDistrict[];
  facilities: readonly PostingFacility[];
  lockedDistrict: { id: string; name: string } | null;
  posting: { districtId: string | null; subDistrictId: string | null; facilityId: string | null };
  trigger?: (props: { open: () => void; expanded: boolean }) => ReactNode;
}) {
  const currentRole = staffRoleOf({ role, unitHead: isUnitHead });
  /*
   * The picker offers what the actor may grant, plus the role the person already
   * holds — otherwise editing somebody's telephone number would show a role field
   * with no current value, and "save" would silently demote an administrator.
   */
  const roleChoices = [...new Set<StaffRole>([...assignableRoles, currentRole])];
  const [details, detailsAction, pendingDetails] = useActionState<UserActionState, FormData>(updateUserDetailsAction, INITIAL);
  useActionToast(details, { success: "Details updated." });
  const [roleState, roleAction] = useActionState(changeUserRoleAction, INITIAL);
  useActionToast(roleState, { success: "Role changed, and recorded in the trail." });

  /*
   * The posting opens on where the person is filed today. The three ids are what
   * the filter, the notice audience and the district boundary actually match on,
   * so this form edits those — not the free-text columns that used to be typed
   * here and left accounts no filter could find.
   */
  const [districtId, setDistrictId] = useState(posting.districtId ?? lockedDistrict?.id ?? "");
  const [subDistrictId, setSubDistrictId] = useState(posting.subDistrictId ?? "");
  const [facilityId, setFacilityId] = useState(posting.facilityId ?? "");

  const subDistrictOptions = subDistrictsFor(districtId || null, subDistricts);
  const facilityOptions = facilitiesFor(districtId || null, subDistrictId || null, facilities);
  /** Text left over from the payroll sheet: a clue, not a selection. */
  const unlinkedText = !posting.facilityId && facility ? facility : null;
  /*
   * The establishment list the page passes in holds *active* facilities only, so
   * a person posted to a suspended one — every CHPS compound, for now — would open
   * this form on an empty select and lose their posting on the next save. The
   * current value stays in the list, labelled, until somebody chooses another.
   */
  const suspendedFacilityId = posting.facilityId && !facilities.some((row) => row.id === posting.facilityId)
    ? posting.facilityId
    : null;

  return (
    <Dialog
      size="md"
      title="Edit details"
      description="The directory row is the source of truth for who this person is; the role decides what they may do."
      trigger={
        trigger ??
        (({ open }) => (
          <Button type="button" size="sm" variant="ghost" onClick={open} aria-label={`Edit details for ${fullName}`}>
            <UserPen className="h-4 w-4" aria-hidden />
            Details
          </Button>
        ))
      }
    >
      <div className="space-y-6">
        <form action={detailsAction} data-draft={`details-${userId}`} className="space-y-4">
          <input type="hidden" name="userId" value={userId} />

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor={`name-${userId}`} className={labelClass}>
                Full name
              </label>
              <input id={`name-${userId}`} name="fullName" defaultValue={fullName} required className={inputClass} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`email-${userId}`} className={labelClass}>
                Work e-mail <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <input
                id={`email-${userId}`}
                name="email"
                type="email"
                defaultValue={email ?? ""}
                placeholder="name@ghs.gov.gh"
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`grade-${userId}`} className={labelClass}>
                Grade
              </label>
              <input
                id={`grade-${userId}`}
                name="grade"
                defaultValue={grade ?? ""}
                placeholder="Nurse, Midwife, Pharmacist…"
                className={inputClass}
              />
            </div>
          </div>

          <fieldset className="space-y-3 rounded-control border border-hairline bg-surface-2/40 p-3">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Posting
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={`district-${userId}`} className={labelClass}>
                  District
                </label>
                {lockedDistrict ? (
                  <>
                    <p className="rounded-control border border-hairline bg-surface px-3 py-2 text-sm text-ink">
                      {lockedDistrict.name}
                    </p>
                    <input type="hidden" name="districtId" value={lockedDistrict.id} />
                    <p className={hintClass}>Your district is enforced on the server.</p>
                  </>
                ) : (
                  <>
                    <Select
                      id={`district-${userId}`}
                      name="districtId"
                      value={districtId}
                      placeholder="Posting not recorded"
                      options={[
                        { value: "", label: "Posting not recorded" },
                        ...districts.map((row) => ({ value: row.id, label: row.name })),
                      ]}
                      onChange={(next) => {
                        setDistrictId(next);
                        // A sub-district and a facility belong to a district; changing it clears both.
                        setSubDistrictId("");
                        setFacilityId("");
                      }}
                    />
                    <p className={hintClass}>The district boundary a filter or notice matches on.</p>
                  </>
                )}
              </div>

              <div>
                <label htmlFor={`sub-district-${userId}`} className={labelClass}>
                  Sub-district
                </label>
                <Select
                  id={`sub-district-${userId}`}
                  name="subDistrictId"
                  value={subDistrictId}
                  placeholder={districtId ? "Not recorded" : "Choose a district first"}
                  disabled={!districtId || subDistrictOptions.length === 0}
                  options={[
                    { value: "", label: districtId ? "Not recorded" : "Choose a district first" },
                    ...subDistrictOptions.map((row) => ({ value: row.id, label: row.name })),
                  ]}
                  onChange={(next) => {
                    setSubDistrictId(next);
                    // The facility may sit outside the new sub-district.
                    setFacilityId("");
                  }}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor={`facility-${userId}`} className={labelClass}>
                  Facility or unit
                </label>
                <Select
                  id={`facility-${userId}`}
                  name="facilityId"
                  value={facilityId}
                  placeholder={districtId ? "Not recorded" : "Choose a district first"}
                  disabled={!districtId || facilityOptions.length === 0}
                  searchable={facilityOptions.length > 8}
                  options={[
                    { value: "", label: districtId ? "Not recorded" : "Choose a district first" },
                    ...(suspendedFacilityId
                      ? [{ value: suspendedFacilityId, label: `${facility ?? "Current facility"} (suspended)` }]
                      : []),
                    ...facilityOptions.map((row) => ({ value: row.id, label: row.name })),
                  ]}
                  onChange={setFacilityId}
                />
                <p className={hintClass}>
                  From the establishment list — this is what a facility filter, a notice and the district boundary
                  match on. Region follows the district: {region || "Upper West"}.
                </p>
                {suspendedFacilityId && (
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                    This facility is suspended, so it is not offered for new records. It stays on this person’s record
                    until you choose another place.
                  </p>
                )}
                {unlinkedText && (
                  <p className="mt-1.5 rounded-control border border-warn/40 bg-warn/10 px-3 py-2 text-xs leading-relaxed text-ink">
                    The staff sheet records “{unlinkedText}”, which is not linked to the establishment list. Choose the
                    district, sub-district and facility to link it. Saving without a posting leaves that text as it is.
                  </p>
                )}
              </div>
            </div>
          </fieldset>

          <Button type="submit" className="w-full" disabled={pendingDetails} aria-busy={pendingDetails}>
            {pendingDetails && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {pendingDetails ? "Saving…" : "Save details"}
          </Button>
          <Result state={details} />
        </form>

        <form action={roleAction} data-draft={`role-${userId}`} className="space-y-2 border-t border-hairline pt-5">
          <input type="hidden" name="userId" value={userId} />
          <label htmlFor={`role-${userId}`} className={labelClass}>
            Role
          </label>
          <div className="flex gap-2">
            <Select
              id={`role-${userId}`}
              name="role"
              defaultValue={currentRole}
              options={roleChoices.map((value) => ({
                value,
                label: STAFF_ROLE_LABELS[value],
                hint: STAFF_ROLE_HINTS[value],
              }))}
            />
            <SubmitButton variant="secondary" pendingLabel="Saving…">
              Save role
            </SubmitButton>
          </div>
          <p className="text-xs text-ink-muted">{STAFF_ROLE_HINTS[currentRole]}</p>
          <p className="text-xs text-ink-muted">
            Changing a facilitator back to staff removes their programme access; the audit trail keeps the history.
          </p>
          <Result state={roleState} />
        </form>
      </div>
    </Dialog>
  );
}

// Active

function ActiveToggle({
  userId,
  isActive,
  fullName,
  hideTrigger = false,
  triggerRef,
}: {
  userId: string;
  isActive: boolean;
  fullName: string;
  /** Compact mode submits through the row menu instead of a visible button. */
  hideTrigger?: boolean;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}) {
  const [state, action] = useActionState(setUserActiveAction, INITIAL);
  useActionToast(state, { success: "Status changed." });
  return (
    <form action={action} className="inline-flex flex-col">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="active" value={isActive ? "false" : "true"} />
      {hideTrigger ? (
        <button ref={triggerRef} type="submit" className="hidden" tabIndex={-1} aria-hidden>
          {isActive ? "Deactivate" : "Reactivate"}
        </button>
      ) : (
        <SubmitButton variant={isActive ? "danger" : "secondary"} size="sm" pendingLabel={isActive ? "Closing…" : "Opening…"}>
          {isActive ? "Deactivate" : "Reactivate"}
        </SubmitButton>
      )}
      {state.message && (
        <span role="status" className={`mt-1 text-xs ${state.ok ? "text-primary" : "text-danger"}`} title={`${fullName}`}>
          {state.ok ? "Saved" : state.message}
        </span>
      )}
    </form>
  );
}
