import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus } from "lucide-react";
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
 * The ways out are one quiet button and one sentence. They used to be two more
 * full-width buttons in gold and red, so the page offered three equally loud
 * actions and a divider that repeated the sentence underneath it.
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
            Cannot sign in, or used the wrong contact details during account setup?{" "}
            <Link href="/help" className="font-semibold text-primary underline underline-offset-4">
              Visit the Help &amp; Complaint Hub
            </Link>{" "}
            and keep your reference number.
          </p>
        </div>

      </div>
    </AuthSplit>
  );
}
