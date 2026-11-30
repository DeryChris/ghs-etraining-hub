"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";

/**
 * A row menu that floats above the page instead of inside its container.
 *
 * The first version of the directory's action menu was an absolutely positioned
 * `<details>` panel inside the table's scroll box. A box that scrolls horizontally
 * also scrolls vertically — so the menu was clipped at the card's edge and dragged
 * a scrollbar into a one-row table. Nothing about that is specific to the
 * directory: any menu rendered inside a scrolling or clipped ancestor has the same
 * problem.
 *
 * So the menu is portalled to `document.body` and positioned `fixed` against the
 * trigger's measured rectangle. It cannot be clipped by a card, a table, an
 * `overflow-hidden` panel or a sticky header; it flips upwards near the bottom of
 * the viewport, and it closes on Escape, on an outside click, and when the page
 * scrolls under it (a menu pinned to coordinates that have moved would otherwise
 * point at the wrong row).
 */

const MENU_WIDTH = 240;
const GAP = 6;
const MARGIN = 8;

export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  /*
   * A menu opened inside a modal belongs *inside* that modal.
   *
   * `<dialog>` is rendered in the browser's top layer, and nothing portalled to
   * `document.body` can paint above it — not even `z-[60]`. A row menu in the
   * district drawer would therefore open underneath the panel that asked for it
   * and look like a button that does nothing. Inside a dialog the portal target
   * is the dialog itself; everywhere else it stays the document body.
   */
  const [mount, setMount] = useState<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  /** Anchored to the trigger at the moment it was opened; measured, not guessed. */
  const openMenu = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const left = Math.min(
      Math.max(MARGIN, rect.right - MENU_WIDTH),
      Math.max(MARGIN, window.innerWidth - MENU_WIDTH - MARGIN),
    );
    setPosition({ top: rect.bottom + GAP, left });
    setMount(trigger.closest<HTMLElement>("dialog") ?? document.body);
    setOpen(true);
  }, []);

  /*
   * Flip upwards when there is not room below. This adjusts the DOM node directly
   * rather than going through state: it is a correction to a position already
   * committed, and a second render pass would flash the menu in the wrong place.
   */
  useLayoutEffect(() => {
    if (!open || !position) return;
    const menu = menuRef.current;
    const trigger = triggerRef.current;
    if (!menu || !trigger) return;
    const height = menu.offsetHeight;
    const rect = trigger.getBoundingClientRect();
    const overflowsBelow = position.top + height > window.innerHeight - MARGIN;
    if (overflowsBelow) {
      menu.style.top = `${Math.max(MARGIN, rect.top - height - GAP)}px`;
    }
  }, [open, position]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const close = () => setOpen(false);

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", close);
    // Capture phase: scroll events do not bubble out of inner scroll boxes.
    window.addEventListener("scroll", close, true);

    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => (open ? setOpen(false) : openMenu())}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden />
      </button>

      {open &&
        position &&
        mount &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={label}
            style={{ position: "fixed", top: position.top, left: position.left, width: MENU_WIDTH }}
            className="z-[60] space-y-1 rounded-card border border-hairline bg-surface p-1.5 shadow-lift"
            onClick={(event) => {
              // Choosing an action opens its own dialog; the menu has done its job.
              if ((event.target as HTMLElement).closest("button")) setOpen(false);
            }}
          >
            {children}
          </div>,
          mount,
        )}
    </>
  );
}
