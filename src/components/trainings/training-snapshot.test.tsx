import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TrainingSnapshot } from "./training-snapshot";

/**
 * The attendee tile used to contradict the roster panel.
 *
 * The old summary printed "Not recorded" whenever the training was not marked as
 * held, even where a head count was saved, while the roster panel printed the same
 * column. A redesign that only changed the layout would have carried the
 * contradiction forward in nicer type.
 */

const base = {
  durationText: "2 days",
  namedCount: 0,
  resourceCount: 1,
  place: "Bussie Health Centre · Bussie · Daffiama Bussie Issa · Upper West Region",
  year: 2026,
};

describe("TrainingSnapshot", () => {
  it("shows a saved head count even when the roster names nobody", () => {
    const html = renderToStaticMarkup(<TrainingSnapshot {...base} attendeeCount={20} />);
    expect(html).toContain("20 recorded");
    expect(html).toContain("none named on the roster yet");
    expect(html).not.toContain("Not recorded</dd>");
  });

  it("says Not recorded only when the count really is missing", () => {
    const html = renderToStaticMarkup(<TrainingSnapshot {...base} attendeeCount={null} durationText={null} />);
    expect(html).toContain("Not recorded");
    expect(html).toContain("0 named on the roster");
    // No figure is invented for a count that was never saved.
    expect(html).not.toMatch(/\d+ recorded/);
  });

  it("keeps the count and the named roster apart", () => {
    const html = renderToStaticMarkup(<TrainingSnapshot {...base} attendeeCount={20} namedCount={4} />);
    expect(html).toContain("20 recorded");
    expect(html).toContain("4 named on the roster");
  });
});
