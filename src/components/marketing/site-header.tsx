"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BrandLockup } from "@/components/brand/brand-mark";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { primaryNavFor, SITE } from "@/lib/site";

/**
 * The public header: a solid paper band under three pixels of the Ghana flag.
 * The bar is opaque on purpose — a translucent masthead over a coloured hero
 * turns the navigation into a smear. On scroll the hairline and a soft shadow
 * appear, which is enough of a signal that the page is moving underneath it.
 * The full institutional lockup appears from `xl`; below that the compact
 * wordmark keeps the bar from crowding the navigation items.
 */
export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);


  const elevated = scrolled || open;
  const ctaHref = signedIn ? "/dashboard" : "/login";
  const ctaLabel = signedIn ? "Open dashboard" : "Sign in";
  const navItems = primaryNavFor(signedIn);

  return (
    <header className="sticky top-0 z-40">
      {/* Three pixels of the Ghana flag: one authentic band of colour, and the
          cheapest way to make a government masthead recognisable. */}
      <div aria-hidden className="flag-stripe h-[3px] w-full" />
      <div className={`border-b transition-[background-color,border-color,box-shadow] duration-base ${elevated ? "border-hairline bg-surface shadow-panel" : "border-transparent bg-surface"}`}>
      <div className="mx-auto max-w-7xl">
        <div className="flex h-16 items-center justify-between gap-4 px-4 sm:h-[76px] sm:px-6">
          <Link href="/" className="rounded-control focus-visible:outline-2 focus-visible:outline-primary" aria-label={`${SITE.name} home`}>
            <BrandLockup size={40} className="hidden xl:inline-flex" />
            <BrandLockup size={32} compact className="xl:hidden" />
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-0.5 lg:flex">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative rounded-[var(--radius-pill)] px-3.5 py-2 text-sm font-semibold transition-colors duration-fast ${
                    active
                      ? "bg-primary-soft text-primary"
                      : "text-ink-muted hover:bg-surface-2 hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle className="hidden md:inline-flex" />
            <Link
              href={ctaHref}
              className="hidden items-center gap-2 rounded-[var(--radius-pill)] bg-primary px-4 py-2.5 text-sm font-semibold text-primary-ink shadow-[0_10px_24px_-14px_rgb(11_107_67/0.9)] transition-colors duration-fast hover:bg-[var(--primary-hover)] md:inline-flex"
            >
              {ctaLabel}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={open ? "Close menu" : "Open menu"}
              className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-hairline bg-surface text-ink lg:hidden"
            >
              {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              id="mobile-menu"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="mt-2 overflow-hidden rounded-card border border-hairline bg-surface shadow-lift lg:hidden"
            >
              <nav aria-label="Mobile" className="flex flex-col gap-1 p-3">
                {navItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="flex min-h-12 items-center justify-between rounded-control px-3 text-base font-semibold text-ink hover:bg-surface-2"
                  >
                    {item.label}
                    <ArrowRight className="h-4 w-4 text-ink-muted" aria-hidden />
                  </Link>
                ))}
                <div className="mt-2 flex items-center justify-between gap-3 border-t border-hairline px-3 pt-4 pb-1">
                  <ThemeToggle />
                  <Link
                    href={ctaHref}
                    onClick={() => setOpen(false)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-pill)] bg-primary px-5 text-sm font-semibold text-primary-ink shadow-panel"
                  >
                    {ctaLabel}
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                </div>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      </div>
    </header>
  );
}
