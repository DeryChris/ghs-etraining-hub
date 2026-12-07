/**
 * Display formatting for the training library. Everything is shown in Africa/Accra time, 24-hour
 * clock, with the en-GB conventions the UI copy uses (docs/ui-ux.md §5).
 */
import { ACCRA_TIME_ZONE } from "@/lib/dates";

const ACCRA_TZ = ACCRA_TIME_ZONE;

export function formatDateTime(
  date: Date | string | null | undefined,
  opts: Intl.DateTimeFormatOptions = {},
): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: ACCRA_TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
    ...opts,
  }).format(d);
}

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: ACCRA_TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

/**
 * When somebody last signed in, in the words a person would use.
 *
 * A record with no sign-in has no sign-in date: it must never be rendered as
 * "today" because a column happened to be empty, and it must never be confused
 * with the account being active — an account can be open for months without
 * anybody logging into it.
 */
export function formatSignIn(date: Date | string | null | undefined): string {
  if (!date) return "Never signed in";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "Never signed in";

  const dayInAccra = (value: Date) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: ACCRA_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(value);

  const today = dayInAccra(new Date());
  if (dayInAccra(d) === today) return "Today";
  if (dayInAccra(d) === dayInAccra(new Date(Date.now() - 24 * 60 * 60 * 1000))) return "Yesterday";
  return formatDate(d);
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes && bytes !== 0) return "—";
  const sizes = ["B", "KB", "MB", "GB"];
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < sizes.length - 1) {
    size /= 1024;
    i++;
  }
  return `${size.toFixed(i === 0 ? 0 : 1)} ${sizes[i]}`;
}

export function formatMinutes(minutes: number | null | undefined): string {
  if (!minutes && minutes !== 0) return "—";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0) return `${h} h ${m} m`;
  return `${m} m`;
}

/** Friendly file-type label for a stored MIME type, e.g. "PDF document". */
export function formatMimeType(mime: string | null | undefined): string {
  const labels: Record<string, string> = {
    "application/pdf": "PDF document",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word document",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PowerPoint deck",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel workbook",
    "text/markdown": "Markdown document",
    "text/plain": "Text file",
    "text/csv": "CSV spreadsheet",
    "application/json": "JSON file",
    "video/mp4": "MP4 video",
    "video/webm": "WebM video",
    "video/x-matroska": "Matroska video",
    "video/quicktime": "QuickTime video",
    "audio/mpeg": "MP3 audio",
    "audio/mp4": "M4A audio",
    "image/png": "PNG image",
    "image/jpeg": "JPEG image",
    "image/webp": "WebP image",
    "image/gif": "GIF image",
  };
  if (!mime) return "Document";
  return labels[mime] ?? "Document";
}

export function maskStaffPin(pin: string): string {
  return pin.replace(/^GHS-(\d{2})\d{4}$/, "GHS-$1****");
}
