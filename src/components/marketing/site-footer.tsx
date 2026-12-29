import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BrandLockup } from "@/components/brand/brand-mark";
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
 * The footer is the page's one saturated block: deep forest, white copy, gold
 * column heads, the flag stripe closing it off. It is the visual full stop under
 * a light page, and it makes the crest read as an emblem rather than a logo.
 */
export function SiteFooter() {
  return (
    <footer className="mt-24 bg-[var(--band)] text-[var(--band-ink)]">
      <div aria-hidden className="flag-stripe h-[3px] w-full" />
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-14 sm:px-6 lg:grid-cols-[1.6fr_repeat(3,1fr)] lg:py-16">
        <div>
          <div className="inline-flex rounded-control bg-white/95 px-3 py-2 shadow-panel">
            <BrandLockup size={40} className="[--nav-muted:#47594f]" />
          </div>
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-[var(--band-ink-muted)]">{SITE.purpose}</p>
          <Link
            href="/login"
            className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-pill)] bg-gold px-5 text-sm font-bold text-gold-ink transition-transform duration-fast hover:-translate-y-0.5"
          >
            Sign in to the Library
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <p className="t-caption text-gold">{column.title}</p>
            <ul className="mt-4 space-y-3">
              {column.links.map((link, index) => (
                <li key={`${link.href}-${index}`}>
                  <Link
                    href={link.href}
                    className="text-sm font-medium text-[var(--band-ink-muted)] underline-offset-4 transition-colors duration-fast hover:text-[var(--band-ink)] hover:underline"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-[var(--band-hairline)]">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-6 text-xs text-[var(--band-ink-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            © <span className="t-mono">{new Date().getFullYear()}</span> {SITE.institution} – {SITE.authority}. All rights
            reserved.
          </p>
          <p>An institutional digital platform for authorised personnel.</p>
        </div>
      </div>
    </footer>
  );
}
