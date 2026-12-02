import Link from "next/link";

/**
 * The settings sections.
 *
 * A link list rather than client-side tabs: each section is a URL, so the page
 * works without JavaScript, a section can be bookmarked, and the back button
 * behaves. On a phone the same list scrolls horizontally above the panel.
 */
export const SETTINGS_SECTIONS = [
  { id: "general", label: "General", blurb: "Platform identity and support contacts." },
  { id: "appearance", label: "Appearance", blurb: "Theme, density, text size and motion." },
  { id: "notifications", label: "Notifications", blurb: "Which notices you want to see." },
  { id: "account", label: "My account", blurb: "Your record, role and password." },
  { id: "policies", label: "Policies in force", blurb: "What the platform will and will not do." },
  { id: "pending", label: "Still to build", blurb: "Deliberate gaps, and where each is set today." },
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]["id"];

export function isSettingsSection(value: string | undefined): value is SettingsSectionId {
  return SETTINGS_SECTIONS.some((section) => section.id === value);
}

export function SettingsNav({ active }: { active: SettingsSectionId }) {
  return (
    <nav aria-label="Settings sections" className="lg:sticky lg:top-20 lg:self-start">
      <ul className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
        {SETTINGS_SECTIONS.map((section) => {
          const current = section.id === active;
          return (
            <li key={section.id} className="shrink-0 lg:shrink">
              <Link
                href={`/settings?section=${section.id}`}
                aria-current={current ? "page" : undefined}
                className={`block whitespace-nowrap rounded-control px-3 py-2 text-sm font-semibold transition-colors ${
                  current
                    ? "bg-primary/[0.09] text-primary"
                    : "text-ink-muted hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {section.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
