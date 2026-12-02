import { describe, expect, it } from "vitest";
import { checkUpload } from "./upload-rules";

/**
 * The rules a training attachment is held to.
 *
 * Moved here from the retired material pipeline (ADR-0031). They still guard two
 * real surfaces — the training resource upload and the storage endpoint that
 * receives the bytes — so they keep their tests.
 */

describe("checkUpload", () => {
  it("accepts the allowlisted types and returns the extension", () => {
    expect(checkUpload("application/pdf", 1024)).toEqual({ ok: true, extension: "pdf" });
    expect(checkUpload("video/mp4", 1024)).toEqual({ ok: true, extension: "mp4" });
    expect(checkUpload("text/markdown; charset=utf-8", 1024)).toEqual({ ok: true, extension: "md" });
  });

  it("refuses other types with a plain-English reason", () => {
    const result = checkUpload("application/x-msdownload", 1024);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/not accepted/i);
  });

  it("enforces the per-type size limits", () => {
    const tooBigPdf = checkUpload("application/pdf", 26 * 1024 * 1024);
    expect(tooBigPdf.ok).toBe(false);
    if (!tooBigPdf.ok) expect(tooBigPdf.message).toMatch(/limit/i);

    // A 16 MB video is fine; the limit is per type, not global.
    expect(checkUpload("video/mp4", 16 * 1024 * 1024).ok).toBe(true);
  });

  it("refuses empty files and non-finite sizes", () => {
    expect(checkUpload("application/pdf", 0).ok).toBe(false);
    expect(checkUpload("application/pdf", Number.NaN).ok).toBe(false);
  });
});
