"use client";

import { useActionState, useState } from "react";
import { Download, FileText, Loader2, Paperclip, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FileDrop } from "@/components/ui/file-drop";
import { inputClass, labelClass } from "@/components/ui/input";
import { ResourceTile } from "@/components/trainings/resource-viewer";
import { MIME_ALLOWLIST } from "@/lib/ghs-constants";
import { formatBytes, formatDate } from "@/lib/format";
import {
  finaliseTrainingResourceAction,
  removeTrainingResourceAction,
  requestTrainingResourceAction,
  type TrainingActionState,
} from "@/lib/server/actions/trainings";

export interface ResourceRow {
  id: string;
  title: string;
  mimeType: string | null;
  sizeBytes: number | null;
  uploadedByName: string | null;
  createdAt: Date;
}

const ACCEPT = MIME_ALLOWLIST.join(",");

/**
 * One card for training materials: it lists them, opens them and is where they
 * are added and withdrawn.
 *
 * The page used to show the same files twice — a preview strip inside the
 * overview and a management list further down — so a reader who wanted a file had
 * to work out which of the two was the real one, and an editor had to scroll from
 * one to the other to fix a wrong upload. They are one section now, and the tab
 * bar leads here.
 *
 * Every file opens in the reading overlay (`resource-viewer.tsx`) rather than
 * downloading on a click: the download is a button inside that overlay. Opening
 * is also how a wrong file is discovered, so Replace lives there too. Withdrawing
 * is the only destructive action out here, and it asks first.
 */
export function TrainingResources({
  trainingId,
  trainingTitle,
  resources,
  canEdit,
  ceiling,
}: {
  trainingId: string;
  trainingTitle: string;
  resources: ResourceRow[];
  canEdit: boolean;
  /** What this deployment can actually accept, so the hint is not a guess. */
  ceiling: { bytes: number; detail: string };
}) {
  return (
    <section
      id="resources-heading"
      aria-labelledby="resources-heading-title"
      className="rounded-card border border-hairline bg-surface p-5 shadow-panel sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="resources-heading-title" className="flex items-center gap-2 text-base font-bold text-ink">
            <Paperclip className="h-4 w-4 text-primary" aria-hidden />
            Training materials
          </h2>
          <p className="mt-1 max-w-[75ch] text-sm leading-relaxed text-ink-muted">
            Browse and access the documents and materials associated with this training.
            {resources.length > 0 && (
              <>
                {" "}
                Opening one previews it; the download sits inside the preview.
              </>
            )}
            {canEdit
              ? " Files are added and withdrawn here."
              : " Only the facilitator who filed this training and its reviewers can change them."}
          </p>
        </div>

        {canEdit && (
          <Dialog
            size="sm"
            title="Add a resource"
            description="It is uploaded straight to storage. Nothing else about the training changes."
            trigger={({ open }) => (
              <Button type="button" size="sm" variant="secondary" onClick={open}>
                <UploadCloud className="h-4 w-4" aria-hidden />
                Add resource
              </Button>
            )}
          >
            {({ close }) => <UploadForm trainingId={trainingId} onDone={close} ceiling={ceiling} />}
          </Dialog>
        )}
      </div>

      {resources.length === 0 ? (
        <div className="mt-5 flex items-start gap-3 rounded-control border border-dashed border-hairline bg-surface-2/40 px-4 py-5">
          <FileText className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" aria-hidden />
          <div>
            <p className="text-sm font-semibold text-ink">No materials have been added to this training yet.</p>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-muted">
              {canEdit
                ? "The deck, the attendance sheet and the report belong here, and can be added now or at any time."
                : "The facilitator who filed this training can attach the slides, attendance sheet and report."}
            </p>
          </div>
        </div>
      ) : (
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {resources.map((resource) => (
            <li key={resource.id} className="flex min-w-0 flex-col gap-1.5">
              <ResourceTile
                trainingId={trainingId}
                trainingTitle={trainingTitle}
                resource={resource}
                layout="tile"
                canEdit={canEdit}
              />
              <div className="flex items-center justify-between gap-2 px-1">
                <p className="min-w-0 truncate text-xs text-ink-muted">
                  {[resource.uploadedByName, formatDate(resource.createdAt)].filter(Boolean).join(" · ")}
                </p>
                {canEdit && <WithdrawDialog trainingId={trainingId} resource={resource} />}
              </div>
            </li>
          ))}
        </ul>
      )}

      {resources.length > 0 && (
        <p className="mt-4 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
          <Download className="h-3.5 w-3.5" aria-hidden />
          {resources.length} file{resources.length === 1 ? "" : "s"} attached. Members of staff who can read this
          training can read them.
        </p>
      )}
    </section>
  );
}

/** Withdrawing a file asks first, and says exactly what goes and what stays. */
function WithdrawDialog({ trainingId, resource }: { trainingId: string; resource: ResourceRow }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="shrink-0 rounded-control px-1.5 py-0.5 text-xs font-semibold text-ink-muted underline-offset-2 hover:text-danger hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Withdraw
      </button>

      <Dialog
        open={open}
        onOpenChange={setOpen}
        size="sm"
        title="Withdraw this file?"
        description={`“${resource.title}” is removed from this training and the stored copy is deleted. The training record, its audit entries and the attendance stay.`}
      >
        <form action={removeTrainingResourceAction} className="flex flex-wrap justify-end gap-2">
          <input type="hidden" name="trainingId" value={trainingId} />
          <input type="hidden" name="resourceId" value={resource.id} />
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Keep it
          </Button>
          <Button type="submit" variant="danger">
            Withdraw file
          </Button>
        </form>
      </Dialog>
    </>
  );
}

function UploadForm({
  trainingId,
  onDone,
  ceiling,
}: {
  trainingId: string;
  onDone: () => void;
  ceiling: { bytes: number; detail: string };
}) {
  const [state, formAction, pending] = useActionState<TrainingActionState, FormData>(
    finaliseTrainingResourceAction,
    { ok: false, message: null },
  );
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [phase, setPhase] = useState<"idle" | "uploading">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError("Choose a file first.");
      return;
    }
    if (file.size > ceiling.bytes) {
      setError(ceiling.detail);
      return;
    }

    setError(null);
    setPhase("uploading");

    const target = await requestTrainingResourceAction({
      trainingId,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      sizeBytes: file.size,
      title: title.trim() || file.name,
    });
    if (!target.ok || !target.uploadUrl || !target.storageKey) {
      setPhase("idle");
      setError(target.message ?? "That file cannot be attached.");
      return;
    }

    try {
      const response = await fetch(target.uploadUrl, {
        method: "PUT",
        headers: { "content-type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    } catch {
      setPhase("idle");
      setError("The upload did not finish. Check your connection and try again.");
      return;
    }

    setPhase("idle");
    const data = new FormData();
    data.set("trainingId", trainingId);
    data.set("storageKey", target.storageKey);
    data.set("title", title.trim() || file.name);
    data.set("mimeType", file.type || "application/octet-stream");
    formAction(data);
  }

  if (state.ok && state.message) {
    return (
      <div className="space-y-4">
        <p className="rounded-control border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary">
          {state.message}
        </p>
        <Button type="button" className="w-full" onClick={onDone}>
          Done
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="resource-title" className={labelClass}>
          What is it? <span className="normal-case tracking-normal text-ink-muted">(optional)</span>
        </label>
        <input
          id="resource-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="e.g. Slide deck, attendance sheet"
          className={inputClass}
        />
        <p className="mt-1 text-xs text-ink-muted">Left empty, the file name is used.</p>
      </div>

      <FileDrop
        id="resource-file"
        name="file"
        label="File"
        accept={ACCEPT}
        onFile={setFile}
        hint={
          <>
            The deck, the attendance sheet, the report, the recording: PDF, Word, PowerPoint, Excel, video, audio,
            image or CSV, up to {formatBytes(ceiling.bytes)} per file here. {ceiling.detail}
          </>
        }
      />

      {(error || (state.message && !state.ok)) && (
        <p role="alert" className="text-sm text-danger">
          {error ?? state.message}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={pending || phase === "uploading"} aria-busy={phase === "uploading"}>
        {phase === "uploading" || pending ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <UploadCloud className="h-4 w-4" aria-hidden />
        )}
        {phase === "uploading" ? "Uploading…" : pending ? "Saving…" : "Attach file"}
      </Button>
    </form>
  );
}
