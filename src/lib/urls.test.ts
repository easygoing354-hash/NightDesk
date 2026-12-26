import { describe, expect, it } from "vitest";
import { viewFromPath, viewPath } from "./urls";

describe("screen addresses", () => {
  it("gives each screen its own address", () => {
    expect(viewPath({ fn: "DES", ticker: "AMD" })).toBe("/AMD/DES");
    expect(viewPath({ fn: "MKT", ticker: "AMD" })).toBe("/MKT");
    expect(viewPath({ fn: "COMP", ticker: "AMD" })).toBe("/AMD/COMP");
    expect(viewPath({ fn: "COMP", ticker: null })).toBe("/COMP");
    expect(viewPath({ fn: null, ticker: "AMD" })).toBe("/");
  });

  it("reads an address back", () => {
    expect(viewFromPath("/orcl/fa", null)).toEqual({ fn: "FA", ticker: "ORCL" });
    expect(viewFromPath("/BRK.B/DES", null)).toEqual({ fn: "DES", ticker: "BRK.B" });
    expect(viewFromPath("/MKT", "AMD")).toEqual({ fn: "MKT", ticker: "AMD" });
    expect(viewFromPath("/", "AMD")).toEqual({ fn: null, ticker: "AMD" });
  });

  it("rejects anything else", () => {
    for (const path of ["/FA", "/AMD", "/AMD/MKT", "/AMD/XYZ", "/a/b/c"]) {
      expect(viewFromPath(path, null)).toBeNull();
    }
  });
});
