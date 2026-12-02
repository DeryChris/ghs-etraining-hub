import type { Metadata } from "next";
import Link from "next/link";
import { LifeBuoy, UserPlus } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";
import { buttonClass } from "@/components/ui/button";
import { AuthSplit } from "../auth-split";
import { GettingStarted } from "@/components/auth/getting-started";
import { safeNextPath } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  "link-expired": "That link has expired or was already used. Request a new one.",
};

/**
 * Sign in, on one card, with the explanation beside it.
 *
 * The form is the right half and holds only what a returning visitor needs: their
 * staff ID, their password, and two ways out — "create an account" for people the
 * directory knows but who have never signed in, and the Complaint Hub for people
 * the form has failed.
 *
 * The ways out are two buttons of equal weight — an account for people the
 * directory knows, and the Help & Complaint Hub for people the form has failed.
 * The hub used to be a link buried in a sentence, which is where a person who is
 * already locked out stops looking; it is a button now, and the sentence above it
 * only explains when to use it. Neither is gold or red: two loud calls to action
 * on a sign-in card read as an emergency.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const initialError = params.error ? (ERRORS[params.error] ?? null) : null;

  return (
    <AuthSplit aside={<GettingStarted />}>
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">Sign in</h1>
          <p className="text-[13px] leading-relaxed text-ink-muted">
            Use your GHS Staff ID and the password you chose.
          </p>
        </div>

        <LoginForm next={next} initialError={initialError} />

        <div className="space-y-3">
          <Link
            href="/register"
            className={buttonClass({ variant: "secondary", className: "min-h-11 w-full text-[15px]" })}
          >
            <UserPlus className="h-4 w-4" aria-hidden />
            Create an account
          </Link>

          <p className="text-center text-[13px] leading-relaxed text-ink-muted">
            Locked out, or used the wrong contact details during account setup? Ask for help and keep the
            reference number you are given.
          </p>

          <Link
            href="/help"
            className={buttonClass({ variant: "secondary", className: "min-h-11 w-full text-[15px]" })}
          >
            <LifeBuoy className="h-4 w-4" aria-hidden />
            Visit the Help &amp; Complaint Hub
          </Link>
        </div>

      </div>
    </AuthSplit>
  );
}
