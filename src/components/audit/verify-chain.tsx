"use client";

import { useActionState } from "react";
import { Loader2, ShieldAlert, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { verifyChainAction, type ChainState } from "@/lib/server/actions/audit";

/**
 * Verify the hash chain, from the page.
 *
 * The same check as `npm run db:verify-chain`, run where the reader already is —
 * an administrator investigating an entry should not have to open a terminal to
 * find out whether the trail around it still adds up.
 */
export function VerifyChain() {
  const [state, action, pending] = useActionState(verifyChainAction, { error: null } as ChainState);

  return (
    <div className="space-y-3">
      <form action={action}>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ShieldCheck className="h-4 w-4" aria-hidden />}
          {pending ? "Checking every entry…" : "Verify chain"}
        </Button>
      </form>

      {state.error && (
        <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}

      {state.result && (
        <div
          role="status"
          className={`flex items-start gap-3 rounded-control border px-4 py-3 text-sm ${
            state.result.valid ? "border-primary/30 bg-primary/10 text-ink" : "border-danger/40 bg-danger/10 text-danger"
          }`}
        >
          {state.result.valid ? (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          ) : (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          )}
          <div>
            <p className="font-semibold">
              {state.result.valid
                ? `Chain intact — ${state.result.checked} entries verified.`
                : `Chain broken — ${state.result.breaks} of ${state.result.checked} entries failed verification.`}
            </p>
            <p className="mt-1 text-xs leading-relaxed">
              {state.result.valid
                ? "Every entry's hash still matches the one before it. The check itself is now an entry in the trail."
                : "A row has been edited, removed or re-ordered since it was written. Treat everything after the first break as unproven and restore from backup."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
