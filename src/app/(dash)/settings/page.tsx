import Link from "next/link";
import { desc } from "drizzle-orm";
import { CheckCircle2, CircleDashed } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { DataUnavailable } from "@/components/ui/data-unavailable";
import { PageHeader } from "@/components/ui/page-header";
import { AppearanceForm } from "@/components/settings/appearance-form";
import { MaintenanceBannerForm } from "@/components/settings/maintenance-banner-form";
import { NotificationPreferencesForm } from "@/components/settings/notification-preferences-form";
import { SettingsNav, isSettingsSection, type SettingsSectionId } from "@/components/settings/settings-nav";
import { SupportContactsForm } from "@/components/settings/support-contacts-form";
import { db } from "@/db/index";
import { auditLogs } from "@/db/schema";
import { displayOrigin } from "@/lib/app-url";
import { BANNER_LEVEL_LABELS } from "@/lib/maintenance-banner";
import { formatDateTime } from "@/lib/format";
import { addressOf, STAFF_ROLE_LABELS } from "@/lib/labels";
import { staffRoleOf } from "@/lib/rbac/capabilities";
import { getDirectorySummary } from "@/lib/server/directory-queries";
import { requireSession } from "@/lib/server/rbac";
import { describeRateLimit, DOCUMENT_RETENTION_YEARS, PASSWORD_HASH_COST, RATE_LIMIT_RULES } from "@/lib/server/operating-limits";
import {
  getMaintenanceBanner,
  getOperationsStatus,
  getPreferences,
  getSupportContacts,
} from "@/lib/server/settings-queries";
import { SESSION_TTL_MS } from "@/lib/server/session-token";
import { SITE } from "@/lib/site";
import { mapLimit, withDeadline } from "@/lib/server/page-data";

export const dynamic = "force-dynamic";

export const metadata = { title: "Settings" };

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-hairline/60 py-3 last:border-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
      <dt className="text-sm text-ink-muted">{term}</dt>
      <dd className="text-sm font-semibold text-ink sm:text-right">{children}</dd>
    </div>
  );
}

function Pending({ done, children }: { done: boolean; children: React.ReactNode }) {
  const Icon = done ? CheckCircle2 : CircleDashed;
  return (
    <li className="flex items-start gap-3 text-sm">
      <Icon className={done ? "mt-0.5 h-4 w-4 shrink-0 text-primary" : "mt-0.5 h-4 w-4 shrink-0 text-ink-muted"} aria-hidden />
      <span className={done ? "text-ink" : "text-ink-muted"}>{children}</span>
    </li>
  );
}

function Panel({ id, title, description, children }: { id: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`${id}-heading`} className="space-y-4 rounded-card border border-hairline bg-surface p-5 shadow-panel sm:p-6">
      <div>
        <h2 id={`${id}-heading`} className="text-lg font-bold text-ink">
          {title}
        </h2>
        {description && <p className="mt-1 text-sm leading-relaxed text-ink-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * Settings.
 *
 * Two things share this page because they share a question — "how should this
 * look and behave?" — but they have different owners. Everything that changes
 * the deployment is behind `SYSTEM_ADMIN` and writes an audit entry; everything
 * that changes one person's screen belongs to that person and needs neither a
 * role nor a record.
 */
export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const [session, params] = await Promise.all([requireSession(), searchParams]);
  const isAdmin = session.role === "SYSTEM_ADMIN";
  const requested: SettingsSectionId = isSettingsSection(params.section) ? params.section : "general";
  /* An administrator-only section is not a 404 for everybody else: they land on General. */
  const section: SettingsSectionId = !isAdmin && requested === "operations" ? "general" : requested;

  const loaded = await withDeadline("settings", () =>
    mapLimit([
      () => getPreferences(session.id),
      () => getSupportContacts(),
      () => (isAdmin ? getDirectorySummary() : Promise.resolve(null)),
      () =>
        isAdmin
          ? db
              .select({ action: auditLogs.action, entity: auditLogs.entity, createdAt: auditLogs.createdAt })
              .from(auditLogs)
              .orderBy(desc(auditLogs.createdAt))
              .limit(1)
          : Promise.resolve([]),
      () => (isAdmin ? getMaintenanceBanner() : Promise.resolve(null)),
      () => (isAdmin ? getOperationsStatus() : Promise.resolve(null)),
    ]),
  );

  if (!loaded.ok) {
    return (
      <DataUnavailable
        title="Settings did not load"
        description="Your preferences and the platform's configured contacts could not be read in time. Nothing was changed."
        requestId={loaded.requestId}
      />
    );
  }

  const [prefs, contacts, summary, latestAudit, banner, operations] = loaded.data;
  const origin = displayOrigin();
  const lastAudit = latestAudit[0];
  const roleLabel = addressOf(session.grade, STAFF_ROLE_LABELS[staffRoleOf({ role: session.role, unitHead: session.unitHead })]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description={
          isAdmin
            ? "Your own preferences, and the deployment settings only an administrator can change."
            : "Your own preferences and the record this platform holds about you."
        }
        actions={
          isAdmin ? (
            <Link href="/users" className={buttonClass({ variant: "ghost" })}>
              Manage users
            </Link>
          ) : undefined
        }
      />

      <div className="grid gap-6 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-8">
        <SettingsNav active={section} isAdmin={isAdmin} />

        <div className="min-w-0 space-y-6">
          {section === "general" && (
            <>
              <Panel
                id="support"
                title="Support contacts"
                description="Shown on the sign-in page, the complaint hub and the footer, so somebody who cannot get in knows who to ask."
              >
                {isAdmin ? (
                  <SupportContactsForm email={contacts.email} phone={contacts.phone} stored={contacts.stored} />
                ) : (
                  <dl>
                    <Fact term="Support e-mail">{contacts.email ?? "Not configured"}</Fact>
                    <Fact term="Support phone">{contacts.phone ?? "Not configured"}</Fact>
                    <p className="pt-2 text-xs text-ink-muted">Only an administrator can change these.</p>
                  </dl>
                )}
              </Panel>

              <Panel id="platform" title="Platform" description="Read only: these come from the deployment itself.">
                <dl>
                  <Fact term="Service">
                    {SITE.fullName} <span className="font-normal text-ink-muted">({SITE.code})</span>
                  </Fact>
                  <Fact term="Public address">
                    {origin ? (
                      <span className="font-mono text-xs">{origin}</span>
                    ) : (
                      <span className="text-warn">NEXT_PUBLIC_APP_URL is not set</span>
                    )}
                  </Fact>
                  <Fact term="Regional scope">{SITE.regionName}</Fact>
                  <Fact term="Policies last updated">{SITE.policyUpdated}</Fact>
                  <Fact term="Health probe">
                    <a href="/api/health" className="text-primary underline-offset-4 hover:underline">
                      /api/health
                    </a>
                  </Fact>
                </dl>
              </Panel>
            </>
          )}

          {section === "appearance" && (
            <Panel
              id="appearance"
              title="Appearance"
              description="These apply to your account, not the deployment: they follow you to whatever device you sign in from."
            >
              <AppearanceForm stored={prefs} />
            </Panel>
          )}

          {section === "notifications" && (
            <Panel
              id="notifications"
              title="Notifications"
              description="In-app notices only. Turning a category off hides it from your bell and your list — the notice itself is still published to everyone else, and the audit entry that recorded it is untouched."
            >
              <NotificationPreferencesForm prefs={prefs.notifications} />
            </Panel>
          )}

          {section === "account" && (
            <Panel id="account" title="My account" description="What this platform holds about you, and what it will not change without you.">
              <dl>
                <Fact term="Name">{session.name}</Fact>
                <Fact term="Grade">{session.grade ?? <span className="text-ink-muted">Not recorded</span>}</Fact>
                <Fact term="Staff ID">{session.staffId}</Fact>
                <Fact term="E-mail">
                  <span className="font-mono text-xs">{session.email}</span>
                </Fact>
                <Fact term="Role">
                  <Badge variant="outline">{STAFF_ROLE_LABELS[staffRoleOf({ role: session.role, unitHead: session.unitHead })]}</Badge>
                </Fact>
                {isAdmin && summary && (
                  <>
                    <Fact term="People in the directory">{summary.total}</Fact>
                    <Fact term="Active administrators">
                      {summary.admins} <span className="font-normal text-ink-muted">(the last one cannot be removed)</span>
                    </Fact>
                  </>
                )}
              </dl>
              <div className="flex flex-wrap items-center gap-3 pt-4">
                <Link href="/change-password" className={buttonClass({ variant: "secondary" })}>
                  Change your password
                </Link>
                <p className="text-xs leading-relaxed text-ink-muted">
                  Signed in as {roleLabel}. Your grade, staff ID and posting come from the GHS staff directory; an administrator
                  changes those, not you.
                </p>
              </div>
            </Panel>
          )}

          {section === "operations" && isAdmin && operations && (
            <>
              <Panel
                id="health"
                title="Service health"
                description="Read on this request from the database and the deployment's own configuration — not from a status file somebody forgot to update."
              >
                <dl>
                  <Fact term="Database">
                    {operations.database.reachable ? (
                      "Answering"
                    ) : (
                      <span className="text-danger">{operations.database.message ?? "Not answering"}</span>
                    )}
                  </Fact>
                  <Fact term="Schema">
                    {operations.migrations.state === "unknown"
                      ? "Built outside the migration chain"
                      : `${operations.migrations.applied} of ${operations.migrations.expected} migrations applied`}
                  </Fact>
                  {operations.migrations.pending.length > 0 && (
                    <Fact term="Not yet applied">
                      <span className="font-mono text-xs">{operations.migrations.pending.join(", ")}</span>
                    </Fact>
                  )}
                </dl>
                {operations.migrations.remedy && (
                  <p className="rounded-control border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-ink">
                    {operations.migrations.remedy}
                  </p>
                )}
                <dl className="pt-2">
                  {operations.configuration.map((fact) => (
                    <Fact key={fact.label} term={fact.label}>
                      <span className={fact.ok === false ? "text-warn" : undefined}>{fact.value}</span>
                      {fact.note && <span className="block text-xs font-normal text-ink-muted">{fact.note}</span>}
                    </Fact>
                  ))}
                  <Fact term="Health probe">
                    <a href="/api/health" className="text-primary underline-offset-4 hover:underline">
                      /api/health
                    </a>{" "}
                    <span className="text-xs font-normal text-ink-muted">— add ?deep=pages to time a page&rsquo;s own reads</span>
                  </Fact>
                </dl>
              </Panel>

              <Panel
                id="banner"
                title="Maintenance banner"
                description="One sentence above every page while something is being fixed. Info is a sentence; a warning pulses; a service interruption replaces every page for everybody except administrators, who need to be able to lift it. Saving also pushes the same sentence to everybody's notification centre."
              >
                <MaintenanceBannerForm banner={banner} />
                {banner && (
                  <dl className="pt-2">
                    <Fact term="Level">{BANNER_LEVEL_LABELS[banner.level]}</Fact>
                    <Fact term="From">{formatDateTime(banner.startsAt)}</Fact>
                    <Fact term="Until">
                      {banner.endsAt ? formatDateTime(banner.endsAt) : "Until somebody clears it"}
                    </Fact>
                  </dl>
                )}
              </Panel>

              <Panel
                id="limits"
                title="Limits in force"
                description="Fixed in code rather than tuned per deployment, so they are the same on every environment and can be quoted in support conversations."
              >
                <dl>
                  <Fact term="Session">{SESSION_TTL_MS / (24 * 60 * 60 * 1000)} days, then sign in again</Fact>
                  <Fact term="Password hashing">bcrypt, cost {PASSWORD_HASH_COST}</Fact>
                  <Fact term="Superseded documents">{DOCUMENT_RETENTION_YEARS} years, readable</Fact>
                  <Fact term="Audit trail">Never pruned by the application</Fact>
                </dl>
                <div className="pt-2">
                  <h3 className="text-sm font-semibold text-ink">Rate limits</h3>
                  <ul className="mt-2 space-y-1 text-sm text-ink-muted">
                    {Object.values(RATE_LIMIT_RULES).map((rule) => (
                      <li key={rule.scope} className="flex items-baseline justify-between gap-4 border-b border-hairline/60 pb-1 last:border-0">
                        <span>{rule.label}</span>
                        <span className="font-semibold text-ink">{describeRateLimit(rule)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Panel>

              <Panel
                id="integrations"
                title="Files and e-mail"
                description="What this deployment can and cannot do, said plainly rather than offered as a switch that would do nothing."
              >
                <dl>
                  <Fact term="File storage">
                    {operations.storage.backend}
                    {operations.storage.ceilingMb !== null && (
                      <span className="font-normal text-ink-muted"> — up to {operations.storage.ceilingMb} MB per file</span>
                    )}
                  </Fact>
                  <Fact term="Outgoing e-mail">
                    {operations.email.configured ? "Configured" : <span className="text-ink-muted">Not configured</span>}
                  </Fact>
                </dl>
                <p className="text-xs leading-relaxed text-ink-muted">{operations.storage.detail}</p>
                <p className="text-xs leading-relaxed text-ink-muted">{operations.email.note}</p>
              </Panel>
            </>
          )}

          {section === "policies" && (
            <Panel
              id="policies"
              title="Policies in force"
              description="Enforced in code and covered by tests. They are listed here so nobody has to read the source to know what the platform will and will not do."
            >
              <ul className="grid gap-3 sm:grid-cols-2">
                <Pending done>Two people to publish: the uploader cannot approve their own version.</Pending>
                <Pending done>Files are archived, never deleted; superseded versions stay readable.</Pending>
                <Pending done>Every privileged action is written to a hash-chained audit trail.</Pending>
                <Pending done>Staff are deactivated rather than deleted, so past changes keep their author.</Pending>
                <Pending done>Accounts are issued from the directory; there is no public sign-up.</Pending>
                <Pending done>Downloads of controlled files are recorded.</Pending>
              </ul>
              {lastAudit && (
                <p className="pt-2 text-xs text-ink-muted">
                  Latest audit entry: <span className="font-mono">{lastAudit.action}</span> on {lastAudit.entity} ·{" "}
                  {formatDateTime(lastAudit.createdAt)}
                </p>
              )}
            </Panel>
          )}

          {section === "pending" && (
            <Panel
              id="pending"
              title="Still to build"
              description="Each of these is a deliberate gap, not a hidden control. Where it is configured today is written beside it."
            >
              <ul className="space-y-3">
                <Pending done>
                  <strong className="font-semibold text-ink">Maintenance banner</strong> — built, on the Operations section,
                  with its window and the audit entry that records what people were told.
                </Pending>
                <Pending done>
                  <strong className="font-semibold text-ink">Retention and rate limits</strong> — shown read-only on the
                  Operations section; they are set in code rather than tuned per deployment.
                </Pending>
                <Pending done={false}>
                  <strong className="font-semibold text-ink">Audit log viewer</strong> — the trail is written and verified by{" "}
                  <span className="font-mono text-xs">npm run db:verify-chain</span>; browsing it in the UI is still to build.
                </Pending>
                <Pending done={false}>
                  <strong className="font-semibold text-ink">Outgoing e-mail</strong> — the pilot sends none: reset links are
                  handed over by an administrator.
                </Pending>
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
