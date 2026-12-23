import { describe, expect, it } from "vitest";
import { safeNext } from "./next-path";

describe("safeNext", () => {
  it("keeps paths on this site", () => {
    expect(safeNext("/progress")).toBe("/progress");
    expect(safeNext("/passages/a-b?x=1#q")).toBe("/passages/a-b?x=1#q");
  });
  it("sends everything else home", () => {
    for (const v of [null, "", "progress", "https://example.org", "//example.org", "/\\example.org/x", "/\t/example.org", "/\n/example.org", "\\\\example.org"])
      expect(safeNext(v)).toBe("/");
  });
  it("does not let a cleaned-up path point to another host", () => {
    expect(safeNext("/.//example.org")).toBe("/");
  });
});
