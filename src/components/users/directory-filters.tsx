import Link from "next/link";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { labelClass } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

/**
 * Finding one person among six thousand.
 *
 * One search field, one panel of filters, and a row of chips showing what is
 * currently narrowing the list — the chips are the only place the page repeats
 * a filter value, so there is no second, contradictory set of labels. Everything
 * here is a plain GET form and plain links: the directory works with JavaScript
 * off, back and forward move between filter states, and every state is a URL
 * somebody can send to a colleague.
 */

export interface ActiveFilterChip {
  key: string;
  label: string;
  /** The query string without this chip. */
  href: string;
}

const FILTER_KEYS = ["role", "status", "district", "facility", "signin"] as const;

function buildHref(current: Record<string, string | null>, overrides: Record<string, string | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...current, ...overrides })) {
    if (value) search.set(key, value);
  }
  const suffix = search.toString();
  return suffix ? `/users?${suffix}` : "/users";
}

export function DirectoryFilters({
  query,
  role,
  status,
  group,
  districtId,
  facilityId,
  signIn,
  districts,
  facilities,
  roleOptions,
  summary,
}: {
  query: string;
  role: string | null;
  status: string | null;
  group: string | null;
  districtId: string | null;
  facilityId: string | null;
  signIn: string | null;
  districts: { id: string; name: string }[];
  facilities: { id: string; name: string; districtName: string | null }[];
  roleOptions: { value: string; label: string }[];
  /** "1,204 people", already counted by the query. */
  summary: string;
}) {
  const current: Record<string, string | null> = {
    q: query || null,
    role,
    status,
    district: districtId,
    facility: facilityId,
    signin: signIn,
    group,
  };

  const chips: ActiveFilterChip[] = [];
  if (query) chips.push({ key: "q", label: `“${query}”`, href: buildHref(current, { q: null, page: null }) });
  if (role) {
    const label = roleOptions.find((option) => option.value === role)?.label ?? role;
    chips.push({ key: "role", label, href: buildHref(current, { role: null, page: null }) });
  }
  if (status) {
    chips.push({
      key: "status",
      label: status === "active" ? "Active accounts" : "Deactivated accounts",
      href: buildHref(current, { status: null, page: null }),
    });
  }
  if (districtId) {
    const name = districts.find((district) => district.id === districtId)?.name ?? "Selected district";
    chips.push({ key: "district", label: name, href: buildHref(current, { district: null, page: null }) });
  }
  if (facilityId) {
    const facility = facilities.find((row) => row.id === facilityId);
    chips.push({
      key: "facility",
      label: facility ? `${facility.name}${facility.districtName ? ` · ${facility.districtName}` : ""}` : "Selected facility",
      href: buildHref(current, { facility: null, page: null }),
    });
  }
  if (signIn) {
    chips.push({
      key: "signin",
      label: signIn === "never" ? "Never signed in" : "Has signed in",
      href: buildHref(current, { signin: null, page: null }),
    });
  }

  const filterCount = FILTER_KEYS.filter((key) => current[key]).length;

  return (
    <section aria-labelledby="directory-search-heading" className="space-y-3">
      <h2 id="directory-search-heading" className="sr-only">
        Search and filter the directory
      </h2>

      <form action="/users" method="get" role="search" className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {/* Searching inside a group keeps you inside it. */}
        {group && <input type="hidden" name="group" value={group} />}
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Search by name, e-mail or staff ID…"
            aria-label="Search by name, e-mail or staff ID"
            className="w-full rounded-control border border-hairline bg-surface py-2.5 pl-10 pr-3 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          />
        </div>
        <div className="flex items-center gap-2">
          <button type="submit" className={buttonClass({ variant: "primary" })}>
            Search
          </button>
          <details className="relative">
            <summary
              className={`${buttonClass({ variant: "secondary" })} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
              Filters
              {filterCount > 0 && (
                <span className="ml-1 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-ink">{filterCount}</span>
              )}
            </summary>

            <div className="absolute right-0 z-30 mt-2 w-[min(28rem,90vw)] space-y-4 rounded-card border border-hairline bg-surface p-4 shadow-panel">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="filter-role" className={labelClass}>
                    Role
                  </label>
                  <Select
                    id="filter-role"
                    name="role"
                    defaultValue={role ?? ""}
                    options={[{ value: "", label: "All roles" }, ...roleOptions]}
                  />
                </div>
                <div>
                  <label htmlFor="filter-status" className={labelClass}>
                    Account status
                  </label>
                  <Select
                    id="filter-status"
                    name="status"
                    defaultValue={status ?? ""}
                    options={[
                      { value: "", label: "All accounts" },
                      { value: "active", label: "Active" },
                      { value: "inactive", label: "Deactivated" },
                    ]}
                  />
                </div>
                <div>
                  <label htmlFor="filter-district" className={labelClass}>
                    District
                  </label>
                  <Select
                    id="filter-district"
                    name="district"
                    defaultValue={districtId ?? ""}
                    options={[
                      { value: "", label: "All districts" },
                      ...districts.map((district) => ({ value: district.id, label: district.name })),
                    ]}
                  />
                </div>
                <div>
                  <label htmlFor="filter-signin" className={labelClass}>
                    Sign-in activity
                  </label>
                  <Select
                    id="filter-signin"
                    name="signin"
                    defaultValue={signIn ?? ""}
                    options={[
                      { value: "", label: "Any activity" },
                      { value: "never", label: "Never signed in" },
                      { value: "signed-in", label: "Has signed in" },
                    ]}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="filter-facility" className={labelClass}>
                    Facility or unit
                  </label>
                  <Select
                    id="filter-facility"
                    name="facility"
                    defaultValue={facilityId ?? ""}
                    options={[
                      { value: "", label: "All facilities" },
                      ...facilities.map((facility) => ({
                        value: facility.id,
                        label: facility.districtName ? `${facility.name} — ${facility.districtName}` : facility.name,
                      })),
                    ]}
                  />
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    Matched through each person&rsquo;s recorded posting. Somebody whose posting was never resolved to the
                    establishment list will not match a facility.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-hairline pt-3">
                <Link href={group ? `/users?group=${group}` : "/users"} className={buttonClass({ variant: "ghost", size: "sm" })}>
                  Reset
                </Link>
                <button type="submit" className={buttonClass({ variant: "primary", size: "sm" })}>
                  Apply filters
                </button>
              </div>
            </div>
          </details>
        </div>
      </form>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold tabular-nums text-ink-muted">{summary}</span>
        {chips.length > 0 && (
          <>
            <span aria-hidden className="text-ink-muted">
              ·
            </span>
            <ul className="flex flex-wrap items-center gap-1.5">
              {chips.map((chip) => (
                <li key={chip.key}>
                  <Link
                    href={chip.href}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-hairline bg-surface-2 px-2.5 py-1 font-semibold text-ink hover:border-primary/40"
                    aria-label={`Remove filter ${chip.label}`}
                  >
                    {chip.label}
                    <X className="h-3 w-3" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              href={group ? `/users?group=${group}` : "/users"}
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              Clear all
            </Link>
          </>
        )}
      </div>
    </section>
  );
}
