import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

/*
 * One control shape for the whole product: 6px corners, 44px tall at `md`, a
 * 2px focus ring at 2px offset, and no shadow. Buttons used to be capsules with
 * a drop shadow; a capsule is a consumer-app shape, and the shadow made every
 * action look like it was floating above the page rather than belonging to it.
 */
const BASE =
  "inline-flex items-center justify-center gap-2 rounded-control font-semibold transition-[background-color,border-color,color] duration-fast ease-out-quint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50";

// Hover states darken or tint the brand colour. They never swap to a colour that fails
// contrast in the other theme.
const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary text-primary-ink hover:bg-[var(--primary-hover)]",
  secondary: "border border-hairline bg-surface text-ink hover:border-primary hover:text-primary",
  ghost: "text-ink-muted hover:bg-surface-2 hover:text-ink",
  danger: "border border-danger/40 bg-danger/10 text-danger hover:bg-danger/20",
};

// md = 44px tall: the touch target size the accessibility contract requires.
const SIZES: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3 text-xs",
  md: "min-h-11 px-4 text-sm",
};

export function buttonClass(options: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}): string {
  const { variant = "primary", size = "md", className } = options;
  return cn(BASE, VARIANTS[variant], SIZES[size], className);
}

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button type={type} className={buttonClass({ variant, size, className })} {...props} />;
}
