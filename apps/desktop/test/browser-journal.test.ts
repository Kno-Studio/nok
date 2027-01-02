import { expect, it } from "vitest";
import { plainUrl } from "../src/browser/journal.ts";

it("hides what may sign someone in", () => {
  expect(plainUrl("https://me:pw@shop.test/cb?code=abc&page=2&access_token=x#id_token=y")).toBe(
    "https://shop.test/cb?code=hidden&page=2&access_token=hidden",
  );
});

it("keeps long addresses short", () => {
  expect(plainUrl(`https://shop.test/${"a".repeat(900)}`).length).toBeLessThan(310);
  expect(plainUrl("data:image/png;base64,AAAA")).toBe("data:…");
});
