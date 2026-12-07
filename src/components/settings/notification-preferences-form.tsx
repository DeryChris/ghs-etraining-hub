"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { useActionToast } from "@/components/ui/toast";
import { CATEGORY_LABELS, categoryIsOptional } from "@/lib/notifications";
import { NOTIFICATION_CATEGORIES, type NotificationCategory } from "@/lib/schemas/settings";
import { saveNotificationPreferencesAction } from "@/lib/server/actions/settings";

/**
 * Which kinds of notice a person sees in the bell and on the notifications page.
 *
 * Turning a category off hides it from *this person's* list. It does not delete
 * anything, does not stop the notice being published to anybody else, and does
 * not touch the audit entry that recorded it.
 */
export function NotificationPreferencesForm({
  prefs,
}: {
  prefs: Record<NotificationCategory, boolean>;
}) {
  const [state, formAction, pending] = useActionState(saveNotificationPreferencesAction, { error: null });
  useActionToast(state, { success: "Notification preferences saved." });

  return (
    <form action={formAction} className="space-y-5">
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
          Saved. Your list and your bell now follow these choices.
        </p>
      )}

      <ul className="divide-y divide-hairline/60 rounded-card border border-hairline">
        {NOTIFICATION_CATEGORIES.map((category) => {
          const copy = CATEGORY_LABELS[category];
          const optional = categoryIsOptional(category);
          return (
            <li key={category}>
              <label
                className={`flex items-start gap-3 px-4 py-3.5 transition-colors ${
                  optional ? "cursor-pointer hover:bg-surface-2/50" : "cursor-default"
                }`}
              >
                <input
                  type="checkbox"
                  name={`notify.${category}`}
                  defaultChecked={optional ? prefs[category] : true}
                  disabled={!optional}
                  aria-describedby={optional ? undefined : `notify-${category}-fixed`}
                  className="mt-0.5 h-4 w-4 accent-[var(--primary)] disabled:opacity-70"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">
                    {copy.label}
                    {!optional && <span className="ml-2 text-xs font-normal text-ink-muted">always on</span>}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-ink-muted" id={`notify-${category}-fixed`}>
                    {copy.hint}
                    {!optional &&
                      " These are delivered whatever this page says: a service interruption or a password change is not something you can miss."}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        Save notification preferences
      </Button>
    </form>
  );
}
