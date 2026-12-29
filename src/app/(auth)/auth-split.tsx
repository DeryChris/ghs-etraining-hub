"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

/**
 * The signed-out card, in two halves.
 *
 * Left: what this is and how to get in — the getting-started steps, the note for
 * people who used the old manual portal, what the complaint hub is for. Right:
 * the form and nothing else. Below `lg` the aside collapses to a short summary
 * at the top of the card.
 */
export function AuthSplit({ aside, children }: { aside: ReactNode; children: ReactNode }) {
  const reduce = useReducedMotion();

  const panel = (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 14, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="w-full overflow-hidden rounded-card border border-hairline bg-surface shadow-lift"
    >
      <div className="grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        {/* Flat forest, not a gradient with two blurred discs behind the copy. */}
        <div className="bg-[var(--band)] px-6 py-7 text-[var(--band-ink)] sm:px-8 lg:py-10">
          <div>{aside}</div>
        </div>

        <div className="px-6 py-7 sm:px-9 sm:py-9">{children}</div>
      </div>
    </motion.div>
  );

  return panel;
}
