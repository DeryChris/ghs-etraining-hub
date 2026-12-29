import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { SITE } from "@/lib/site";

const COLUMNS = [
  {
    title: "Explore",
    links: [
      { href: "/programmes", label: "Programme Areas" },
      { href: "/catalogue", label: "Resource Library" },
      { href: "/programmes", label: "Training Materials" },
    ],
  },
  {
    title: "Information",
    links: [
      { href: "/about", label: "About the Library" },
      { href: "/help", label: "Help Centre" },
      { href: "/contact", label: "Contact and Support" },
    ],
  },
  {
    title: "Policies",
    links: [
      { href: "/privacy", label: "Privacy Notice" },
      { href: "/terms", label: "Terms of Use" },
      { href: "/accessibility", label: "Accessibility" },
    ],
  },
];

/**
 * The colophon.
 *
 * A government site ends on a ledger, not on a call-to-action card: the crest and
 * the full institutional name at the left, three ruled columns of destinations,
 * then a bottom band carrying the notice and the copyright. Column heads sit on a
 * hairline so the block reads as a table of contents rather than a stack of
 * links, and nothing here is a pill or a floating panel.
 */
export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-hairline bg-surface">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-5 py-14 sm:px-6 lg:grid-cols-[1.6fr_repeat(3,1fr)] lg:gap-12 lg:py-16">
        <div>
          <div className="flex items-start gap-3">
            <BrandMark size={44} />
            <div className="min-w-0">
              <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-ink-subtle">
                {SITE.institution}
              </p>
              <p className="mt-1 text-[15px] font-semibold leading-snug text-ink">{SITE.authority}</p>
              <p className="text-[15px] font-semibold leading-snug text-ink">{SITE.tagline}</p>
            </div>
          </div>
          <p className="mt-5 max-w-sm text-[13.5px] leading-relaxed text-ink-muted">{SITE.purpose}</p>
          <Link
            href="/login"
            className="mt-5 inline-flex min-h-10 items-center gap-2 border border-hairline bg-surface px-4 text-[13.5px] font-semibold text-primary transition-colors duration-fast hover:border-primary hover:bg-primary hover:text-primary-ink"
          >
            Sign in to the Library
          </Link>
        </div>

        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <p className="t-caption border-b border-hairline pb-2 text-ink-subtle">{column.title}</p>
            <ul className="mt-3 space-y-2.5">
              {column.links.map((link, index) => (
                <li key={`${link.href}-${index}`}>
                  <Link
                    href={link.href}
                    className="text-[13.5px] text-ink-muted underline-offset-4 transition-colors duration-fast hover:text-primary hover:underline"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-hairline">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-2 px-5 py-5 text-[12px] text-ink-subtle sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            © <span className="t-mono">{new Date().getFullYear()}</span> {SITE.institution} –{" "}
            {SITE.authority}. All rights reserved.
          </p>
          <p>An institutional digital platform for authorised personnel.</p>
        </div>
      </div>
    </footer>
  );
}
