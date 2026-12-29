/**
 * Programme-code identity: the colour and glyph slot a taxonomy code owns.
 *
 * Kept out of `components/ui/field-tile-icon.tsx` on purpose. That file is a
 * client module, and a server component that imports a *function* from a client
 * module gets a client reference, not the function — calling it during render
 * throws "Attempted to call fieldTint() from the server". Anything a server
 * component needs to compute must live in a plain module like this one.
 */

export type FieldTint = { hue: string; tint: string; index: number };

/** Ten hues, declared in `globals.css` as `--hue-1 … --hue-10` (+ `-tint`). */
export const FIELD_HUE_COUNT = 10;

/** Small deterministic string hash: same code in, same number out, everywhere. */
export function hashCode(code: string): number {
  let hash = 0;
  for (let index = 0; index < code.length; index += 1) hash = (hash * 31 + code.charCodeAt(index)) % 9973;
  return hash;
}

/**
 * Stable per code: `PF-CLIN` is the same colour on the landing page, in the
 * directory and in the sidebar, and a code added tomorrow needs no code change.
 */
export function fieldTint(code: string): FieldTint {
  const slot = (hashCode(code) % FIELD_HUE_COUNT) + 1;
  return { hue: `var(--hue-${slot})`, tint: `var(--hue-${slot}-tint)`, index: slot };
}
