import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** public/sw.js must never save uploaded (private) passage pages for offline use. */
describe("service worker caching rule", () => {
  const sw = readFileSync("public/sw.js", "utf8");
  const source = sw.match(/const READABLE = (\/.+\/);/)?.[1];
  const READABLE = new Function(`return ${source}`)() as RegExp;

  it("saves bank passages and library pages, never /passages/own-*", () => {
    expect(READABLE.test("/passages/night-trains")).toBe(true);
    expect(READABLE.test("/library/night-trains")).toBe(true);
    expect(READABLE.test("/passages/own-3fa9c0d1e2b3a4c5d6")).toBe(false);
    expect(READABLE.test("/library/own-3fa9c0d1e2b3a4c5d6")).toBe(false);
    expect(READABLE.test("/upload/12")).toBe(false);
  });

  it("was bumped so pages saved by the old rule are dropped", () => {
    expect(sw).toMatch(/const VERSION = "v2";/);
  });
});
