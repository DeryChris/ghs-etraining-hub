"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Archive, Check, ChevronDown, ImagePlus, Link2, Trash2, UploadCloud } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FileDrop } from "@/components/ui/file-drop";
import { hintClass } from "@/components/ui/input";
import { useActionToast } from "@/components/ui/toast";
import {
  archiveTrainingAction,
  removeTrainingImageAction,
  uploadTrainingImageAction,
  type CommentActionState,
} from "@/lib/server/actions/trainings";

const INITIAL: CommentActionState = { ok: false, message: null };

/**
 * Everything that changes a training, in one menu.
 *
 * The page used to carry an upload panel above the title and an archive form at
 * the very bottom, so the destructive action sat under the discussion and the
 * picture uploader sat above the name of the event. Reading and managing are two
 * experiences; this is the second one, and it opens only for people who may use
 * it.
 *
 * Nothing here is destructive without a confirmation that names the record. The
 * archive dialog replaces the inline form — the policy is unchanged, the record
 * and its audit trail stay.
 */
export function TrainingActions({
  trainingId,
  title,
  imageSrc,
  canEdit,
  canArchive,
}: {
  trainingId: string;
  title: string;
  imageSrc: string | null;
  canEdit: boolean;
  canArchive: boolean;
}) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [copied, setCopied] = useState(false);
  /*
   * The two panels live here, beside the menu rather than inside it.
   *
   * A <dialog> opened from inside a closed <details> never appears: the closed
   * details sets `display: none` on everything in it, and an element inside a
   * hidden subtree is not painted even when it has been promoted to the top
   * layer by showModal(). The menu is therefore only a list of buttons; the
   * state that opens a panel belongs to the card, which outlives the menu.
   */
  const [coverOpen, setCoverOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);

  useEffect(() => {
    const found = detailsRef.current;
    if (!found) return;
    const element: HTMLDetailsElement = found;

    function onPointerDown(event: PointerEvent) {
      if (!element.open) return;
      if (!element.contains(event.target as Node)) element.open = false;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && element.open) {
        element.open = false;
        element.querySelector<HTMLElement>("summary")?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  if (!canEdit && !canArchive) return null;

  function close() {
    if (detailsRef.current) detailsRef.current.open = false;
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2_000);
    } catch {
      // A browser that refuses the clipboard still has the address bar.
    }
    close();
  }

  return (
    <>
      <details ref={detailsRef} className="group relative">
      <summary
        className={buttonClass({ variant: "secondary", className: "cursor-pointer list-none [&::-webkit-details-marker]:hidden" })}
        aria-label="More actions for this training"
      >
        More actions
        <ChevronDown className="h-4 w-4 transition-transform duration-base group-open:rotate-180" aria-hidden />
      </summary>

      <div className="glass absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-card border border-hairline p-1.5 shadow-lift">
        <button
          type="button"
          onClick={copyLink}
          className="flex min-h-10 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-sm font-medium text-ink hover:bg-surface-2"
        >
          {copied ? <Check className="h-4 w-4 text-primary" aria-hidden /> : <Link2 className="h-4 w-4 text-ink-muted" aria-hidden />}
          {copied ? "Link copied" : "Copy training link"}
        </button>

        {canEdit && (
          <button
            type="button"
            onClick={() => {
              close();
              setCoverOpen(true);
            }}
            className="flex min-h-10 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-sm font-medium text-ink hover:bg-surface-2"
          >
            <ImagePlus className="h-4 w-4 text-ink-muted" aria-hidden />
            {imageSrc ? "Change cover picture" : "Add a cover picture"}
          </button>
        )}

        {canArchive && (
          <button
            type="button"
            onClick={() => {
              close();
              setArchiveOpen(true);
            }}
            className="flex min-h-10 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-sm font-medium text-danger hover:bg-danger/10"
          >
            <Archive className="h-4 w-4" aria-hidden />
            Archive training
          </button>
        )}
      </div>
    </details>

    {canEdit && (
      <CoverDialog
        trainingId={trainingId}
        imageSrc={imageSrc}
        open={coverOpen}
        onOpenChange={setCoverOpen}
      />
    )}
    {canArchive && (
      <ArchiveDialog trainingId={trainingId} title={title} open={archiveOpen} onOpenChange={setArchiveOpen} />
    )}
    </>
  );
}

function CoverDialog({
  trainingId,
  imageSrc,
  open,
  onOpenChange,
}: {
  trainingId: string;
  imageSrc: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [state, formAction, pending] = useActionState(uploadTrainingImageAction, INITIAL);
  useActionToast(state, { success: "Cover picture updated." });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={imageSrc ? "Change the cover picture" : "Add a cover picture"}
        description="PNG, JPEG, WebP or GIF, under 4 MB. Everyone who can read this training sees it at the top of the page."
      >
        <div className="space-y-4">
          <form action={formAction} className="space-y-3">
            <input type="hidden" name="trainingId" value={trainingId} />
            <FileDrop
              id="training-cover"
              name="image"
              label="Cover picture"
              accept="image/png,image/jpeg,image/webp,image/gif"
              disabled={pending}
              hint="Dropped straight onto the dashed box, or chosen with the file picker."
            />
            <Button type="submit" variant="secondary" disabled={pending} aria-busy={pending}>
              <UploadCloud className="h-4 w-4" aria-hidden />
              {pending ? "Uploading…" : imageSrc ? "Replace picture" : "Add picture"}
            </Button>
          </form>

          {imageSrc && (
            <form action={removeTrainingImageAction} className="border-t border-hairline pt-3">
              <input type="hidden" name="trainingId" value={trainingId} />
              <button type="submit" className={buttonClass({ variant: "ghost", size: "sm" })}>
                <Trash2 className="h-4 w-4" aria-hidden />
                Remove the picture
              </button>
            </form>
          )}

          <p className={state.message ? `text-sm ${state.ok ? "text-primary" : "text-danger"}` : hintClass} role="status" aria-live="polite">
            {state.message ?? "Leaving it without a picture is fine: the page shows a branded placeholder."}
          </p>
        </div>
      </Dialog>
  );
}

function ArchiveDialog({
  trainingId,
  title,
  open,
  onOpenChange,
}: {
  trainingId: string;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Archive this training?"
        description={`“${title}” leaves Trainings and its filters. The record, its audit trail and any attendance already recorded are kept — nothing is deleted.`}
      >
        <form action={archiveTrainingAction} className="flex flex-wrap justify-end gap-2">
          <input type="hidden" name="trainingId" value={trainingId} />
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="danger">
            <Archive className="h-4 w-4" aria-hidden />
            Archive training
          </Button>
        </form>
      </Dialog>
  );
}
