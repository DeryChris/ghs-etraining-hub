/**
 * What this deployment will accept as a file.
 *
 * These rules used to live in `material-workflow.ts`, next to the state machine
 * of the material library. The library retired (ADR-0031) and a file now belongs
 * to a training; what survived is the part both uploads shared — the allowlist,
 * the per-type ceiling and the extension map. Stated once here, checked three
 * times: in the browser for a fast answer, in the action for the record, and
 * again when the bytes land, because a content-type header is a claim until
 * somebody reads the file.
 *
 * Pure: no database, no React.
 */
import { extensionForMime } from "@/lib/file-name";
import { MAX_UPLOAD_BYTES, MIME_ALLOWLIST } from "@/lib/ghs-constants";
import { formatBytes } from "@/lib/format";

const OFFICE_MIMES = new Set([
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

function uploadLimit(mimeType: string): number {
  if (mimeType === "application/pdf") return MAX_UPLOAD_BYTES.pdf;
  if (OFFICE_MIMES.has(mimeType)) return MAX_UPLOAD_BYTES.office;
  if (mimeType.startsWith("video/")) return MAX_UPLOAD_BYTES.video;
  if (mimeType.startsWith("audio/")) return MAX_UPLOAD_BYTES.audio;
  if (mimeType.startsWith("image/")) return MAX_UPLOAD_BYTES.image;
  if (mimeType === "application/json") return MAX_UPLOAD_BYTES.json;
  return MAX_UPLOAD_BYTES.text;
}

export type UploadCheck = { ok: true; extension: string } | { ok: false; message: string };

const REFUSED =
  "That file type is not accepted. Upload a PDF, Word, PowerPoint or Excel file, a video, an audio recording, an image, or a text file — and save older .doc, .ppt and .xls files in the modern format first.";

/** Validated in the browser for a fast answer and again on the server for truth. */
export function checkUpload(mimeType: string, sizeBytes: number): UploadCheck {
  const normalised = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!(MIME_ALLOWLIST as readonly string[]).includes(normalised)) {
    return { ok: false, message: REFUSED };
  }
  const extension = extensionForMime(normalised);
  if (!extension) return { ok: false, message: REFUSED };
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { ok: false, message: "That file appears to be empty." };
  }
  const limit = uploadLimit(normalised);
  if (sizeBytes > limit) {
    return { ok: false, message: `That file is ${formatBytes(sizeBytes)}. The limit for this type is ${formatBytes(limit)}.` };
  }
  return { ok: true, extension };
}
