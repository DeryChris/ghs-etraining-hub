import Link from "next/link";
import { LogIn, UserCheck, UserX, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { ListEmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { DataUnavailable } from "@/components/ui/data-unavailable";
import { TableShell } from "@/components/ui/table-shell";
import { mapLimit, withDeadline } from "@/lib/server/page-data";
import { CreateUserForm } from "@/components/users/create-user-form";
import { DirectoryFilters } from "@/components/users/directory-filters";
import { UserRowActions } from "@/components/users/user-row-actions";
import { formatDate, formatSignIn } from "@/lib/format";
import { STAFF_ROLE_LABELS } from "@/lib/labels";
import { isStaffRole, rolesAssignableBy, staffRoleOf, STAFF_ROLE_VALUES } from "@/lib/rbac/capabilities";
import {
  DIRECTORY_PAGE_SIZE,
  type DirectoryGroup,
  type DirectorySummary,
  type DirectorySignIn,
  type DirectoryStatus,
  getDirectoryFilterOptions,
  getDirectorySummary,
  listAccessGrants,
  listDirectory,
} from "@/lib/server/directory-queries";
import { listProgrammeFieldOptions } from "@/lib/server/taxonomy-queries";
import { requireRole } from "@/lib/server/rbac";
import { districtName, districtScopeOf } from "@/lib/server/district-scope";

export const dynamic = "force-dynamic";

export const metadata = { title: "User management" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const GROUPS: { key: DirectoryGroup | null; label: string; count: (summary: DirectorySummary) => number }[] = [
  { key: null, label: "Everyone", count: (summary) => summary.total },
  { key: "staff", label: "Staff", count: (summary) => summary.learners },
  { key: "facilitators", label: "Facilitators", count: (summary) => summary.facilitators },
  { key: "unit-heads", label: "Unit heads", count: (summary) => summary.unitHeads },
  { key: "admins", label: "Admins", count: (summary) => summary.admins },
];

function pageHref(params: {
  q: string;
  role: string | null;
  status: string | null;
  group: string | null;
  district: string | null;
  facility: string | null;
  signin: string | null;
  page: number;
}): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.role) search.set("role", params.role);
  if (params.status) search.set("status", params.status);
  if (params.group) search.set("group", params.group);
  if (params.district) search.set("district", params.district);
  if (params.facility) search.set("facility", params.facility);
  if (params.signin) search.set("signin", params.signin);
  if (params.page > 1) search.set("page", String(params.page));
  const suffix = search.toString();
  return suffix ? `/users?${suffix}` : "/users";
}

/** Two letters for the avatar; the record itself is never asked for a photograph. */
function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "?";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return `${first}${last}`.toUpperCase();
}

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    role?: string;
    status?: string;
    group?: string;
    district?: string;
    facility?: string;
    signin?: string;
    page?: string;
  }>;
}) {
  const session = await requireRole(["SYSTEM_ADMIN", "DISTRICT_HR"]);
  const params = await searchParams;

  /*
   * A district HR sees the directory of one district and nothing else — the list,
   * the counts above it and the people whose rows they can act on all come from
   * this one scope, so the page cannot show a name the actions would then refuse.
   * The district and facility filters narrow *within* that scope; they can never
   * widen it, because the scope filter is applied underneath them.
   */
  const scope = districtScopeOf(session);
  const scopedDistrict = scope.scoped ? await districtName(scope.districtId) : null;
  const assignable = rolesAssignableBy(session.role);

  const query = (params.q ?? "").trim().slice(0, 120);
  // A role choice, not a stored role: Unit head is a facilitator carrying the duty.
  const role = isStaffRole(params.role) ? params.role : null;
  const status: DirectoryStatus | null = params.status === "active" || params.status === "inactive" ? params.status : null;
  const group: DirectoryGroup | null =
    params.group === "staff" || params.group === "facilitators" || params.group === "unit-heads" || params.group === "admins"
      ? params.group
      : null;
  const districtId = params.district && UUID.test(params.district) ? params.district : null;
  const facilityId = params.facility && UUID.test(params.facility) ? params.facility : null;
  const signIn: DirectorySignIn | null =
    params.signin === "never" || params.signin === "signed-in" ? params.signin : null;
  const requestedPage = Number.parseInt(params.page ?? "1", 10);

  const loaded = await withDeadline("users", () =>
    mapLimit([
      () =>
        listDirectory({
          district: scope,
          query,
          role,
          status,
          group,
          districtId,
          facilityId,
          signIn,
          page: Number.isFinite(requestedPage) ? requestedPage : 1,
        }),
      () => getDirectorySummary(scope),
      () => getDirectoryFilterOptions(scope),
      () => listProgrammeFieldOptions(),
    ]),
  );
  if (!loaded.ok) {
    return (
      <DataUnavailable
        title="The staff directory did not load"
        description="The directory could not be read in time. No account was changed."
        requestId={loaded.requestId}
        hint={loaded.hint}
      />
    );
  }
  const [directory, summary, filterOptions, fieldOptions] = loaded.data;
  // What each visible person already holds, so the access overlay opens on their
  // current grants instead of an empty form that would wipe them on save.
  const grants = await listAccessGrants(directory.items.map((row) => row.id));

  const filtered = query.length > 0 || role !== null || status !== null || group !== null || districtId !== null || facilityId !== null || signIn !== null;
  const deactivated = Math.max(0, summary.total - summary.active);
  const firstOnPage = directory.total === 0 ? 0 : (directory.page - 1) * DIRECTORY_PAGE_SIZE + 1;
  const lastOnPage = (directory.page - 1) * DIRECTORY_PAGE_SIZE + directory.items.length;
  const pagination = { q: query, role, status, group, district: districtId, facility: facilityId, signin: signIn };

  return (
    <div className="space-y-7">
      <PageHeader
                title="User management"
        description={
          scope.scoped
            ? `Staff accounts, platform access and roles for ${scopedDistrict ?? "your district"}. You can give staff, facilitator or unit head; administrators are created above you. Every change is capability-checked on the server and written to the audit trail.`
            : "Staff accounts, platform access, roles and account activity across the Upper West Regional Health Directorate. Every change is capability-checked on the server and written to the audit trail."
        }
        actions={
          /*
           * The button and the overlay are the same control. It used to be a
           * `#add-staff` link pointing at an inline <details> panel further down
           * the page, while the actual form lived in a dialog with its own,
           * separate button — so the header button only scrolled, and the thing
           * it appeared to open was never opened. Nothing unfolds inline now:
           * clicking this opens the form over the directory.
           */
          <CreateUserForm
            roles={assignable}
            districts={filterOptions.districts}
            subDistricts={filterOptions.subDistricts}
            facilities={filterOptions.facilities}
            triggerLabel="Add staff member"
            lockedDistrict={
              scope.scoped && scope.districtId
                ? { id: scope.districtId, name: scopedDistrict ?? "Your district" }
                : null
            }
          />
        }
      />

      <nav aria-label="Manage by group" className="-mx-1 overflow-x-auto px-1">
        <ul className="flex min-w-max items-center gap-1 rounded-[var(--radius-pill)] border border-hairline bg-surface-2 p-1">
          {GROUPS.map((entry) => {
            const active = group === entry.key;
            const href = (() => {
              const search = new URLSearchParams();
              if (entry.key) search.set("group", entry.key);
              if (query) search.set("q", query);
              if (status) search.set("status", status);
              if (districtId) search.set("district", districtId);
              if (facilityId) search.set("facility", facilityId);
              if (signIn) search.set("signin", signIn);
              const suffix = search.toString();
              return suffix ? `/users?${suffix}` : "/users";
            })();
            return (
              <li key={entry.key ?? "everyone"}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-9 items-center gap-2 rounded-[var(--radius-pill)] px-3.5 text-sm font-semibold transition-colors ${
                    active ? "bg-primary text-primary-ink shadow-panel" : "text-ink-muted hover:bg-surface hover:text-ink"
                  }`}
                >
                  {entry.label}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      active ? "bg-primary-ink/20 text-primary-ink" : "bg-surface text-ink-muted"
                    }`}
                  >
                    {entry.count(summary)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <section aria-label="Directory overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "People in the directory", value: summary.total, icon: Users, tone: "text-primary" },
          { label: "Active accounts", value: summary.active, icon: UserCheck, tone: "text-primary" },
          { label: "Deactivated accounts", value: deactivated, icon: UserX, tone: "text-danger" },
          { label: "Never signed in", value: summary.neverSignedIn, icon: LogIn, tone: "text-warn" },
        ].map((card) => (
          <div key={card.label} className="rounded-card border border-hairline bg-surface p-4 shadow-panel">
            <card.icon className={`h-4 w-4 ${card.tone}`} aria-hidden />
            <p className="mt-2 text-2xl font-bold tabular-nums text-ink">{card.value}</p>
            <p className="mt-0.5 text-xs leading-snug text-ink-muted">{card.label}</p>
          </div>
        ))}
      </section>


      {summary.learners === 0 && (
        <section
          aria-labelledby="staff-import-heading"
          className="rounded-card border border-warn/40 bg-warn/10 p-5 shadow-panel"
        >
          <h2 id="staff-import-heading" className="text-sm font-bold text-warn">
            No staff accounts yet — the seed does not create people
          </h2>
          <p className="mt-1 max-w-[80ch] text-sm leading-relaxed text-ink">
            <code className="rounded bg-surface px-1 py-0.5 text-xs">npm run db:seed</code> writes regions, districts,
            facilities and the programme taxonomy from this repository. The people come from the GHS staff sheet,
            which is personal data and is never committed — so it is a separate, explicit step:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-control border border-hairline bg-surface px-4 py-3 text-xs leading-relaxed text-ink">
{`npm run staff:import -- --file "C:\\path\\to\\Staff Data.csv" --dry-run
npm run staff:import -- --file "C:\\path\\to\\Staff Data.csv"
npm run staff:status`}
          </pre>
          <p className="mt-2 text-xs text-ink-muted">
            Every imported person arrives with the Staff role and chooses a password at first sign-in. Check the
            result with <code className="rounded bg-surface px-1 py-0.5">npm run staff:status</code>.
          </p>
        </section>
      )}

      <DirectoryFilters
        query={query}
        role={role}
        status={status}
        group={group}
        districtId={districtId}
        facilityId={facilityId}
        signIn={signIn}
        districts={filterOptions.districts}
        facilities={filterOptions.facilities}
        roleOptions={STAFF_ROLE_VALUES.map((value) => ({ value, label: STAFF_ROLE_LABELS[value] }))}
        summary={directory.total === 0 ? "No matches" : `${directory.total.toLocaleString("en-GB")} ${directory.total === 1 ? "person" : "people"}`}
      />

      {directory.items.length === 0 ? (
        <ListEmptyState
          title={filtered ? "No one matches those filters" : "The directory is empty"}
          description={
            filtered
              ? "Try the staff ID instead of the name, or clear a filter to widen the list. Counts above always describe everybody in scope, not just this page."
              : "Add the first staff member above. Nothing can be published until someone can sign in."
          }
        />
      ) : (
        <TableShell label="Staff directory">
            <caption className="sr-only">
              Staff directory, {firstOnPage}–{lastOnPage} of {directory.total}
            </caption>
            <thead>
              <tr className="border-b border-hairline text-left text-[11px] uppercase tracking-[0.14em] text-ink-muted">
                <th scope="col" className="px-5 py-3 font-semibold">Person</th>
                <th scope="col" className="px-4 py-3 font-semibold">Role</th>
                <th scope="col" className="hidden px-4 py-3 font-semibold md:table-cell">Posting</th>
                <th scope="col" className="px-4 py-3 font-semibold">Account</th>
                <th scope="col" className="hidden px-4 py-3 font-semibold md:table-cell">Last sign-in</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {directory.items.map((row) => {
                const isSelf = row.id === session.sub;
                const posting = row.facilityName ?? row.facility;
                const districtLabel = row.districtName ?? row.district;
                return (
                  <tr key={row.id} className="border-b border-hairline/60 align-top last:border-0 hover:bg-surface-2/40">
                    <td className="px-5 py-4">
                      <div className="flex items-start gap-3">
                        <span
                          aria-hidden
                          className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary"
                        >
                          {initials(row.fullName)}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-ink break-words">{row.fullName}</p>
                          {/* The Posting column carries the grade from `md` up; on a phone it is hidden,
                              so the name cell shows it instead. */}
                          {row.grade && (
                            <p className="text-xs font-semibold text-ink-muted md:hidden">{row.grade}</p>
                          )}
                          {row.email && <p className="truncate text-xs text-ink-muted">{row.email}</p>}
                          <p className="mt-0.5 font-mono text-xs text-ink-muted">{row.staffId}</p>
                          <p className="mt-1 text-xs leading-relaxed text-ink-muted md:hidden">
                            {posting ?? "Posting not recorded"}
                            {districtLabel ? ` · ${districtLabel}` : ""} · {formatSignIn(row.lastLoginAt)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <Badge variant={row.role === "SYSTEM_ADMIN" ? "danger" : row.role === "DISTRICT_HR" ? "outline" : "default"}>
                        {STAFF_ROLE_LABELS[staffRoleOf({ role: row.role, unitHead: row.isUnitHead })]}
                      </Badge>
                    </td>
                    <td className="hidden px-4 py-4 md:table-cell">
                      <p className="text-ink">{posting ?? "Posting not recorded"}</p>
                      <p className="text-xs text-ink-muted">
                        {districtLabel ? `${districtLabel} · Upper West` : "District not recorded"}
                      </p>
                      {row.grade && <p className="mt-0.5 text-xs text-ink-muted">{row.grade}</p>}
                    </td>
                    <td className="px-4 py-4">
                      <Badge variant={row.isActive ? "success" : "danger"}>{row.isActive ? "Active" : "Deactivated"}</Badge>
                      {!row.lastLoginAt && <p className="mt-1.5 text-xs text-ink-muted">Never signed in</p>}
                    </td>
                    <td className="hidden px-4 py-4 md:table-cell">
                      <p className="text-ink">{formatSignIn(row.lastLoginAt)}</p>
                      <p className="text-xs text-ink-muted">
                        {row.lastLoginAt ? "Successful sign-in" : `Added ${formatDate(row.createdAt)}`}
                      </p>
                    </td>
                    {/* The buttons align with `justify-end`; `text-right` here would also cascade into the row's dialogs. */}
                    <td className="px-4 py-4">
                      <div className="flex justify-end">
                        <UserRowActions
                          compact
                          userId={row.id}
                          fullName={row.fullName}
                          email={row.email ?? ""}
                          role={row.role}
                          region={row.region}
                          grade={row.grade}
                          facility={row.facility}
                          /*
                           * The posting ids are what the filters match on, so the
                           * editor opens on them — and on the sub-district too,
                           * which is what a row created before the establishment
                           * selects existed never had.
                           */
                          posting={{
                            districtId: row.districtId,
                            subDistrictId: row.subDistrictId,
                            facilityId: row.facilityId,
                          }}
                          districts={filterOptions.districts}
                          subDistricts={filterOptions.subDistricts}
                          facilities={filterOptions.facilities}
                          lockedDistrict={
                            scope.scoped && scope.districtId
                              ? { id: scope.districtId, name: scopedDistrict ?? "Your district" }
                              : null
                          }
                          isActive={row.isActive}
                          isUnitHead={row.isUnitHead}
                          isSelf={isSelf}
                          fields={fieldOptions}
                          grants={grants.get(row.id) ?? { fieldIds: [], areaIds: [] }}
                          assignableRoles={assignable}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
        </TableShell>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink-muted">
        <p>
          Showing {firstOnPage.toLocaleString("en-GB")}–{lastOnPage.toLocaleString("en-GB")} of{" "}
          {directory.total.toLocaleString("en-GB")}
          {filtered ? " matching" : ""} · page {directory.page} of {directory.pageCount}
        </p>
        <div className="flex gap-2">
          {directory.page > 1 && (
            <Link href={pageHref({ ...pagination, page: directory.page - 1 })} className={buttonClass({ variant: "ghost", size: "sm" })}>
              Previous
            </Link>
          )}
          {directory.page < directory.pageCount && (
            <Link href={pageHref({ ...pagination, page: directory.page + 1 })} className={buttonClass({ variant: "ghost", size: "sm" })}>
              Next
            </Link>
          )}
        </div>
      </div>

      <section aria-labelledby="account-security-heading" className="rounded-card border border-hairline bg-surface-2 p-5">
        <h2 id="account-security-heading" className="text-xs font-bold uppercase tracking-[0.14em] text-ink-muted">
          How accounts work here
        </h2>
        <ul className="mt-3 space-y-2 text-sm leading-relaxed text-ink-muted">
          <li>
            <span className="font-semibold text-ink">Accounts are closed, never deleted.</span> The audit trail has to keep
            naming the person behind past changes, so a deactivated account keeps its role, its record and its history —
            and can be reactivated from the same menu.
          </li>
          <li>
            <span className="font-semibold text-ink">Active is not the same as signed in.</span> An open account may never
            have been used; the two are shown separately so a dormant account is easy to spot.
          </li>
          <li>
            <span className="font-semibold text-ink">Roles are authority, not job title.</span> A nurse, a pharmacist and an
            accountant are all Staff unless they are given a programme duty. Every change is capability-checked on the
            server and written to the audit trail.
          </li>
        </ul>
      </section>
    </div>
  );
}
