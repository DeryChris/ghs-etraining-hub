"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { useActionToast } from "@/components/ui/toast";
import { inputClass, labelClass } from "@/components/ui/input";
import { saveSupportContactsAction } from "@/lib/server/actions/settings";

/**
 * The support address and phone the complaint hub and the footer point at.
 *
 * An empty field is a legitimate answer — "nothing is configured" — so the form
 * accepts it and says so underneath, rather than pretending a blank is an error.
 */
export function SupportContactsForm({
  email,
  phone,
  stored,
}: {
  email: string | null;
  phone: string | null;
  stored: boolean;
}) {
  const [state, formAction, pending] = useActionState(saveSupportContactsAction, { error: null });
  useActionToast(state, { success: "Support contacts saved, with the previous values in the trail." });

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      {state.done && (
        <p
          role="status"
          className="rounded-control border border-success/40 bg-success/10 px-3 py-2 text-sm font-semibold text-ink"
        >
          Saved, and recorded in the audit trail with the previous value.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="support-email" className={labelClass}>
            Support e-mail
          </label>
          <input
            id="support-email"
            name="supportEmail"
            type="email"
            inputMode="email"
            autoComplete="email"
            defaultValue={email ?? ""}
            placeholder="library@ghs.gov.gh"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="support-phone" className={labelClass}>
            Support phone
          </label>
          <input
            id="support-phone"
            name="supportPhone"
            type="tel"
            inputMode="tel"
            defaultValue={phone ?? ""}
            placeholder="0392 022 334"
            className={inputClass}
          />
        </div>
      </div>

      <p className="text-xs leading-relaxed text-ink-muted">
        {stored
          ? "These values are stored in the database and override the deployment's environment variables."
          : "Nothing is stored yet: these come from the deployment's environment. Saving here replaces them for everyone."}
      </p>

      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        Save support contacts
      </Button>
    </form>
  );
}
