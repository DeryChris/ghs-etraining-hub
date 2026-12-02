import Link from "next/link";
import { OctagonAlert } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { SITE } from "@/lib/site";
import type { MaintenanceBannerView } from "@/components/layout/maintenance-notice";

/**
 * What everybody sees while a service interruption is up.
 *
 * A CRITICAL banner means the platform is not usable — so the page is not shown.
 * Rendering the notice *and* the page would leave people clicking into forms
 * that cannot succeed, and every one of those clicks is a worse experience than
 * being told plainly.
 *
 * Administrators are let through (see the layouts): somebody has to be able to
 * lift the notice, and the person who put it up is the one who knows when it is
 * over. Signed-out visitors get the same screen with a way back in, so an
 * administrator arriving on the public site can still reach the sign-in form.
 */
export function ServiceInterruption({
  banner,
  signedIn,
}: {
  banner: MaintenanceBannerView;
  signedIn: boolean;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-5 py-16">
      <div className="w-full max-w-2xl">
        <div className="flex items-center gap-3">
          <OctagonAlert className="h-8 w-8 shrink-0 text-danger" aria-hidden />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-danger">Service interruption</p>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">{SITE.fullName}</h1>
          </div>
        </div>

        <p className="mt-6 text-lg leading-relaxed text-ink">{banner.message}</p>

        <p className="mt-4 text-sm leading-relaxed text-ink-muted">
          Nothing can be opened while this notice is up. Nothing has been lost: trainings, files and records are
          unchanged, and this page will work again the moment the notice is taken down.
        </p>

        <dl className="mt-8 space-y-2 border-t border-hairline pt-5 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <dt className="text-ink-muted">Who to ask</dt>
            <dd className="font-semibold text-ink">
              {SITE.supportEmail ?? SITE.supportPhone ?? "Your programme facilitator"}
            </dd>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <dt className="text-ink-muted">Status</dt>
            <dd className="font-mono text-xs text-ink">
              <a href="/api/health" className="text-primary underline-offset-4 hover:underline">
                /api/health
              </a>
            </dd>
          </div>
        </dl>

        <div className="mt-8">
          {signedIn ? (
            <p className="text-sm text-ink-muted">
              You are signed in. An administrator can lift this from Settings → Operations.
            </p>
          ) : (
            <Link href="/login" className={buttonClass({ variant: "secondary" })}>
              Sign in
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
