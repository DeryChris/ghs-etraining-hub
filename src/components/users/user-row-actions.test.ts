import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The row menu may only *ask* an action to run; it must never own the thing that
 * runs.
 *
 * The first version of the directory's action menu drew the dialogs inside the
 * portalled menu. Choosing "Details" opened a dialog and unmounted it in the same
 * click, because closing the menu unmounted its children — the button appeared to
 * do nothing at all. The dialogs now stay mounted in the row and register their
 * open function with the menu, so this test pins the structure that makes that
 * work.
 */

const source = readFileSync("src/components/users/user-row-actions.tsx", "utf8");

describe("row actions", () => {
  it("keeps every dialog outside the menu it is opened from", () => {
    const start = source.indexOf("<RowMenu");
    const end = source.indexOf("</RowMenu>");
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);

    const menuContents = source.slice(start, end);
    expect(menuContents).not.toMatch(/<DetailsDialog/);
    expect(menuContents).not.toMatch(/<AccessDialog/);
    expect(menuContents).not.toMatch(/<ResetPasswordDialog/);
    expect(menuContents).not.toMatch(/<ActiveToggle/);
  });

  it("gives each action a registered opener the menu can call", () => {
    expect(source).toContain("openDetails.current = open");
    expect(source).toContain("openAccess.current = open");
    expect(source).toContain("openPassword.current = open");
    // The account-closing control submits a mounted form rather than being one.
    expect(source).toContain("triggerRef");
  });
});
