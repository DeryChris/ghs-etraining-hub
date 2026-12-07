import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Tables grow with their rows and take the width they are given.
 *
 * A fixed pixel minimum on a `<table>` (the directory carried `min-w-[980px]`)
 * forces a horizontal scrollbar on a laptop that had room for the columns — the
 * number was chosen for a different screen. A fixed height on a table clips the
 * last row or scrolls a page of results into a letterbox. Menus and dialogs must
 * not live inside the scrolling box either; they portal out (see `RowMenu`).
 *
 * This test is the guard rail: the layouts are easy to get right once and easy to
 * break with one convenient class name.
 */

function tsxFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.name.endsWith(".tsx") ? [path] : [];
  });
}

function tableTags(source: string): string[] {
  return [...source.matchAll(/<table\b[^>]*>/g)].map((match) => match[0]);
}

describe("table layout", () => {
  const files = tsxFiles("src");

  it("finds the tables it is meant to be checking", () => {
    const withTables = files.filter((file) => tableTags(readFileSync(file, "utf8")).length > 0);
    expect(withTables.length).toBeGreaterThan(0);
  });

  it("never pins a table to a fixed pixel width", () => {
    const offenders = files.flatMap((file) =>
      tableTags(readFileSync(file, "utf8"))
        .filter((tag) => /min-w-\[\d+px\]/.test(tag))
        .map((tag) => `${file}: ${tag}`),
    );
    expect(offenders).toEqual([]);
  });

  it("never gives a table or its wrapper a fixed height", () => {
    const offenders = files.flatMap((file) => {
      const source = readFileSync(file, "utf8");
      return tableTags(source)
        .filter((tag) => /(max-h-|h-\[)/.test(tag))
        .map((tag) => `${file}: ${tag}`);
    });
    expect(offenders).toEqual([]);
  });

  it("keeps a scrollable table wrapper reachable by keyboard", () => {
    const shell = readFileSync("src/components/ui/table-shell.tsx", "utf8");
    expect(shell).toContain("overflow-x-auto");
    // A region that scrolls is focusable, so the keyboard can scroll it.
    expect(shell).toContain("tabIndex");
    // ...and it has no height ceiling of its own.
    expect(shell).not.toMatch(/max-h-/);
  });
});
