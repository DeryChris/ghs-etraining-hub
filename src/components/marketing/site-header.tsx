"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BrandLockup } from "@/components/brand/brand-mark";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { primaryNavFor, SITE } from "@/lib/site";

/**
 * The public masthead.
 *
 * A state institution puts its name on a ruled band, not on a floating
 * translucent lozenge: solid surface, one hairline underneath, the emblem and the
 * two-tier lockup at the left, destinations in the middle, the way back in at the
 * right. Nothing here is a capsule, nothing blurs, and the bar does not change
 * height when the page scrolls — a header that resizes under the cursor is a
 * product trick, and this is a catalogue.
 *
 * The signed-in variant keeps exactly the same shape: the action becomes "Open
 * dashboard" and the Library link appears (see `primaryNavFor`).
 */
export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const ctaHref = signedIn ? "/dashboard" : "/login";
  const ctaLabel = signedIn ? "Open dashboard" : "Staff Sign In";
  const navItems = primaryNavFor(signedIn);

  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-surface">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-6 px-5 sm:h-[72px] sm:px-6">
        <Link
          href="/"
          aria-label={`${SITE.name} home`}
          className="shrink-0 rounded-chip focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
        >
          <BrandLockup size={38} className="hidden md:inline-flex" />
          <BrandLockup size={32} compact className="md:hidden" />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-7 lg:flex">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative py-1 text-[13.5px] font-semibold transition-colors duration-fast ${
                  active ? "text-ink" : "text-ink-muted hover:text-ink"
                }`}
              >
                {item.label}
                {active && (
                  <span aria-hidden className="absolute -bottom-1 left-0 right-0 h-0.5 bg-accent" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <ThemeToggle className="hidden sm:inline-flex" />
          <Link
            href={ctaHref}
            className="hidden min-h-10 items-center gap-2 rounded-control border border-primary bg-primary px-4 text-[13.5px] font-semibold text-primary-ink transition-colors duration-fast hover:bg-[var(--primary-hover)] md:inline-flex"
          >
            {ctaLabel}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-control border border-hairline bg-surface text-ink transition-colors duration-fast hover:border-primary lg:hidden"
          >
            {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      </div>

      {/* The mobile panel is part of the band: same surface, same hairline, indent
          to the same gutter as the page. It slides, it does not float. */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id="mobile-menu"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-t border-hairline bg-surface lg:hidden"
          >
            <nav aria-label="Mobile" className="mx-auto max-w-[1200px] px-5 py-2 sm:px-6">
              {navItems.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-12 items-center justify-between border-b border-hairline-soft text-[15px] font-semibold last:border-b-0 ${
                      active ? "text-ink" : "text-ink-muted"
                    }`}
                  >
                    {item.label}
                    <ArrowRight className="h-4 w-4 text-ink-subtle" aria-hidden />
                  </Link>
                );
              })}
              <div className="flex items-center justify-between gap-3 py-4">
                <ThemeToggle />
                <Link
                  href={ctaHref}
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-control border border-primary bg-primary px-5 text-sm font-semibold text-primary-ink"
                >
                  {ctaLabel}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
