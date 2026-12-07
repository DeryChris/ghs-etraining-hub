import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import { SITE } from "@/lib/site";

/**
 * The signed-out frame: a green field, and whatever card the page draws on it.
 *
 * The card is the page's own — sign in wants two halves, registration wants one
 * column — so this layout only centres, paints and signs the page. The lockup and
 * the recording notice sit on the page's own background, so they are set in ink:
 * they were white on a white surface and could not be read at all.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="relative isolate flex min-h-screen flex-col overflow-hidden">

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-4xl">
          <Link
            href="/"
            className="mb-5 flex items-center justify-center gap-3 rounded-control text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
          >
            <BrandMark size={36} />
            <span className="flex flex-col leading-none">
              <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-ink-muted">Ghana Health Service</span>
              <span className="mt-1 text-base font-extrabold tracking-tight">{SITE.name}</span>
            </span>
          </Link>

          <div className="flex justify-center">{children}</div>

          <p className="mt-5 text-center text-[13px] font-semibold leading-relaxed text-ink-muted">
            Internal platform. Access is monitored and recorded.
          </p>
        </div>
      </div>
    </main>
  );
}
