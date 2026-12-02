/**
 * Appearance preferences, applied to the document element.
 *
 * Three of the four are plain attributes on `<html>` and CSS does the work:
 *
 *   data-theme      light | dark   (absent = follow the device)
 *   data-density    compact        (absent = comfortable)
 *   data-text-size  large          (absent = default)
 *   data-motion     reduced        (absent = follow the device)
 *
 * Nothing here needs a round trip. The choice is stored on the person's row so
 * it follows them to another device, and applied from the shell on load.
 */
export interface AppearanceChoice {
  theme: "light" | "dark" | "system";
  density: "comfortable" | "compact";
  textSize: "default" | "large";
  motion: "system" | "reduced";
}

export const DEFAULT_APPEARANCE: AppearanceChoice = {
  theme: "system",
  density: "comfortable",
  textSize: "default",
  motion: "system",
};

export function applyAppearance(choice: AppearanceChoice): void {
  const root = document.documentElement;

  if (choice.theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice.theme);

  if (choice.density === "compact") root.setAttribute("data-density", "compact");
  else root.removeAttribute("data-density");

  if (choice.textSize === "large") root.setAttribute("data-text-size", "large");
  else root.removeAttribute("data-text-size");

  if (choice.motion === "reduced") root.setAttribute("data-motion", "reduced");
  else root.removeAttribute("data-motion");

  /*
   * The theme toggle reads and writes localStorage, and the boot script paints
   * from it before first paint. Keeping the two in step is what stops a stored
   * dark choice flashing light on the next page load.
   */
  try {
    if (choice.theme === "system") localStorage.removeItem("ghs-theme");
    else localStorage.setItem("ghs-theme", choice.theme);
  } catch {
    // Storage can be blocked; the attribute above still applies for this view.
  }
}
