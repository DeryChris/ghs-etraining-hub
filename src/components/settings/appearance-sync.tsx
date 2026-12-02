"use client";

import { useEffect } from "react";
import { applyAppearance, type AppearanceChoice } from "@/lib/appearance";

/**
 * Applies the saved appearance on every signed-in page.
 *
 * Without this, a choice made in Settings would only hold until the next full
 * load, and a choice made on one device would never reach another. It renders
 * nothing.
 */
export function AppearanceSync({ choice }: { choice: AppearanceChoice }) {
  useEffect(() => {
    applyAppearance(choice);
  }, [choice]);
  return null;
}
