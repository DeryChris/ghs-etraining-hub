"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { useActionToast } from "@/components/ui/toast";
import { applyAppearance, type AppearanceChoice } from "@/lib/appearance";
import { saveAppearanceAction } from "@/lib/server/actions/settings";

/**
 * Appearance controls.
 *
 * The choice is saved to the person's row *and* applied to the document at once,
 * because a theme switch that needs a reload reads as a broken switch. The same
 * function runs from the shell on sign-in, so a choice made on a phone is the
 * choice on a desktop.
 */
export function AppearanceForm({ stored }: { stored: AppearanceChoice }) {
  const [state, formAction, pending] = useActionState(saveAppearanceAction, { error: null });
  useActionToast(state, { success: "Appearance saved. It follows you to whichever device you sign in from." });

  return (
    <form
      action={(formData) => {
        applyAppearance({
          theme: String(formData.get("theme") ?? stored.theme) as AppearanceChoice["theme"],
          density: String(formData.get("density") ?? stored.density) as AppearanceChoice["density"],
          textSize: String(formData.get("textSize") ?? stored.textSize) as AppearanceChoice["textSize"],
          motion: String(formData.get("motion") ?? stored.motion) as AppearanceChoice["motion"],
        });
        formAction(formData);
      }}
      className="space-y-6"
    >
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
          Saved. This browser and any other you sign in from will use it.
        </p>
      )}

      <ChoiceGroup
        legend="Theme"
        name="theme"
        value={stored.theme}
        options={[
          { value: "system", label: "Follow the device", hint: "Light or dark, as your computer is set." },
          { value: "light", label: "Light", hint: "Always light." },
          { value: "dark", label: "Dark", hint: "Always dark." },
        ]}
      />

      <ChoiceGroup
        legend="Interface density"
        name="density"
        value={stored.density}
        options={[
          { value: "comfortable", label: "Comfortable", hint: "Roomier rows and cards. The default." },
          { value: "compact", label: "Compact", hint: "Tighter tables, so more fits on one screen." },
        ]}
      />

      <ChoiceGroup
        legend="Text size"
        name="textSize"
        value={stored.textSize}
        options={[
          { value: "default", label: "Default", hint: "The size this page is set in." },
          { value: "large", label: "Larger", hint: "Every screen, about one step up." },
        ]}
      />

      <ChoiceGroup
        legend="Movement"
        name="motion"
        value={stored.motion}
        options={[
          { value: "system", label: "Follow the device", hint: "Animate unless your device asks us not to." },
          { value: "reduced", label: "Reduce animation", hint: "No sliding or fading, anywhere." },
        ]}
      />

      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        Save appearance
      </Button>
    </form>
  );
}

function ChoiceGroup({
  legend,
  name,
  value,
  options,
}: {
  legend: string;
  name: string;
  value: string;
  options: { value: string; label: string; hint: string }[];
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold text-ink">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-start gap-2.5 rounded-control border border-hairline bg-surface px-3 py-2.5 text-sm transition-colors hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary/[0.06]"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              defaultChecked={value === option.value}
              className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
            />
            <span className="min-w-0">
              <span className="block font-semibold text-ink">{option.label}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-ink-muted">{option.hint}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
