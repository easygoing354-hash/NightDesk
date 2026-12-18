import { describe, expect, it } from "vitest";
import { DEFAULT_PANELS, parsePanels, withActiveView, withLayout } from "./panels";

describe("panels", () => {
  it("falls back to one home panel when nothing is saved or it is broken", () => {
    expect(parsePanels(null)).toEqual(DEFAULT_PANELS);
    expect(parsePanels("not json")).toEqual(DEFAULT_PANELS);
  });

  it("keeps valid saved panels and repairs broken ones", () => {
    const saved = parsePanels(
      JSON.stringify({
        layout: 4,
        active: 3,
        views: [
          { fn: "FA", ticker: "ELF" },
          { fn: "HACK", ticker: null },
          { fn: "GP", ticker: null }, // GP needs a ticker
          { fn: "EQS", ticker: null }, // the old screener, now MKT
        ],
      }),
    );
    expect(saved.layout).toBe(4);
    expect(saved.active).toBe(3);
    expect(saved.views[0]).toEqual({ fn: "FA", ticker: "ELF" });
    expect(saved.views[1]).toEqual(DEFAULT_PANELS.views[1]);
    expect(saved.views[2]).toEqual(DEFAULT_PANELS.views[2]);
    expect(saved.views[3]).toEqual({ fn: "MKT", ticker: null });
    // The active panel must be one that is shown.
    expect(parsePanels(JSON.stringify({ layout: 2, active: 3 })).active).toBe(0);
  });

  it("changes layout and the active panel's view", () => {
    const four = withLayout({ ...DEFAULT_PANELS, layout: 4, active: 3 }, 2);
    expect(four.active).toBe(0);
    const changed = withActiveView(four, { fn: "CN", ticker: "CELH" });
    expect(changed.views[0]).toEqual({ fn: "CN", ticker: "CELH" });
    expect(changed.views[1]).toEqual(DEFAULT_PANELS.views[1]);
  });
});
