import { expect, it } from "vitest";
import { mayOpen } from "../src/browser/rules.ts";

const app = ["http://localhost:5173"];

it("opens web pages and nothing else", () => {
  expect(mayOpen("https://example.com/a", app)).toBe(true);
  expect(mayOpen("http://localhost:3000/", app)).toBe(true);
  expect(mayOpen("about:blank", app)).toBe(true);
  for (const url of ["file:///etc/passwd", "nok://app/", "javascript:alert(1)", "data:text/html,a"])
    expect(mayOpen(url, ["nok://app"])).toBe(false);
});

it("keeps Nok's own page out, by every local name", () => {
  for (const host of ["localhost", "127.0.0.1", "[::1]", "nok.localhost"])
    expect(mayOpen(`http://${host}:5173/`, app)).toBe(false);
});
