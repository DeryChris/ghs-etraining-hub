"use client";

import { AnimatePresence, motion } from "framer-motion";
import { readFeedback, type ActionFeedback } from "@/lib/action-feedback";
import { CheckCircle2, CircleAlert, Info, TriangleAlert, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

/**
 * The short answer to "did that work?" — in the corner, then gone.
 *
 * A save on a long page returns its message at the bottom of the form, which on
 * a phone is off-screen and on a desktop is below the fold: the work happened
 * and nothing appeared to. These slide in from the top-right, say what happened
 * in the tone it deserves, and leave after a few seconds — long enough to read,
 * short enough not to become furniture. They pause while the pointer or the
 * keyboard is over them, and the colour is never the only signal: each carries
 * an icon and a word.
 */

export type ToastTone = "success" | "info" | "warning" | "error";

export interface ToastInput {
  tone: ToastTone;
  message: string;
  /** Optional bold first line: "Training saved". */
  title?: string;
  /** Milliseconds on screen. Errors stay longer, because they need reading. */
  durationMs?: number;
}

interface ToastRecord extends Required<Omit<ToastInput, "title">> {
  id: number;
  title?: string;
}

interface ToastContextValue {
  toast: (input: ToastInput) => void;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE: Record<ToastTone, { border: string; icon: typeof Info; iconClass: string; label: string }> = {
  success: { border: "border-success/40", icon: CheckCircle2, iconClass: "text-success", label: "Done" },
  info: { border: "border-primary/35", icon: Info, iconClass: "text-primary", label: "Note" },
  warning: { border: "border-warn/45", icon: TriangleAlert, iconClass: "text-warn", label: "Warning" },
  error: { border: "border-danger/45", icon: CircleAlert, iconClass: "text-danger", label: "Not saved" },
};

const DEFAULT_DURATION: Record<ToastTone, number> = {
  success: 5_000,
  info: 5_000,
  warning: 7_000,
  error: 9_000,
};

const MAX_VISIBLE = 4;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const schedule = useCallback(
    (id: number, durationMs: number) => {
      const timer = setTimeout(() => dismiss(id), durationMs);
      timers.current.set(id, timer);
    },
    [dismiss],
  );

  const toast = useCallback(
    (input: ToastInput) => {
      const id = nextId.current++;
      const record: ToastRecord = {
        id,
        tone: input.tone,
        title: input.title,
        message: input.message,
        durationMs: input.durationMs ?? DEFAULT_DURATION[input.tone],
      };
      setToasts((current) => [...current.slice(-(MAX_VISIBLE - 1)), record]);
      schedule(id, record.durationMs);
    },
    [schedule],
  );

  // A toast that is leaving with the page is a toast nobody read twice.
  useEffect(
    () => () => {
      for (const timer of timers.current.values()) clearTimeout(timer);
      timers.current.clear();
    },
    [],
  );

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-3 top-3 z-[80] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-4 sm:top-4 sm:w-[min(24rem,calc(100vw-2rem))]"
      >
        <AnimatePresence initial={false}>
          {toasts.map((item) => (
            <ToastCard
              key={item.id}
              toast={item}
              onDismiss={() => dismiss(item.id)}
              onHoverStart={() => {
                const timer = timers.current.get(item.id);
                if (timer) clearTimeout(timer);
                timers.current.delete(item.id);
              }}
              onHoverEnd={() => schedule(item.id, item.durationMs)}
            />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({
  toast,
  onDismiss,
  onHoverStart,
  onHoverEnd,
}: {
  toast: ToastRecord;
  onDismiss: () => void;
  onHoverStart: () => void;
  onHoverEnd: () => void;
}) {
  const tone = TONE[toast.tone];
  const Icon = tone.icon;
  const urgent = toast.tone === "error" || toast.tone === "warning";

  return (
    <motion.div
      layout
      role={urgent ? "alert" : "status"}
      data-tone={toast.tone}
      initial={{ opacity: 0, x: 40, scale: 0.98 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 40, scale: 0.98 }}
      transition={{ type: "spring", stiffness: 380, damping: 32, mass: 0.7 }}
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
      onFocusCapture={onHoverStart}
      onBlurCapture={onHoverEnd}
      className={`pointer-events-auto w-full rounded-card border ${tone.border} bg-surface p-3.5 shadow-panel`}
    >
      <div className="flex items-start gap-3">
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${tone.iconClass}`} aria-hidden />
        <div className="min-w-0 flex-1">
          {toast.title && <p className="text-sm font-semibold text-ink">{toast.title}</p>}
          <p className={`text-sm leading-relaxed text-ink ${toast.title ? "mt-0.5" : ""}`}>{toast.message}</p>
          <p className="sr-only">{tone.label}</p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="-m-1 shrink-0 rounded-control p-1 text-ink-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <X className="h-4 w-4" aria-hidden />
          <span className="sr-only">Dismiss</span>
        </button>
      </div>
    </motion.div>
  );
}

const NO_TOASTS: ToastContextValue = { toast: () => {}, dismiss: () => {} };

/**
 * The provider's hook, with a silent fallback.
 *
 * A toast is a second copy of an answer the form already shows inline, so a
 * component rendered outside the provider — a dialog test, a piece of another
 * app — must not fail because the corner is not wired up. The fallback says
 * nothing; the form still says what happened.
 */
export function useToast(): ToastContextValue {
  return useContext(ToastContext) ?? NO_TOASTS;
}


/**
 * Announce a server action's outcome, once.
 *
 * The message the action wrote is the one shown — a toast that invents its own
 * wording tells people something the server did not say. `success` is only the
 * fallback for actions that report completion without a sentence.
 */
export function useActionToast(
  state: ActionFeedback | null | undefined,
  options: { success: string; error?: string },
): void {
  const { toast } = useToast();
  const lastSeen = useRef<ActionFeedback | null | undefined>(null);

  useEffect(() => {
    if (!state || state === lastSeen.current) return;
    lastSeen.current = state;

    const outcome = readFeedback(state);
    if (outcome.kind === "idle") return;
    if (outcome.kind === "error") {
      toast({
        tone: "error",
        message: outcome.message ?? options.error ?? "That did not work. Nothing was changed.",
      });
      return;
    }
    toast({ tone: "success", message: outcome.message ?? options.success });
  }, [state, toast, options.success, options.error]);
}
