import { expect, it } from "vitest";
import { split } from "./roadmap.ts";

it("splits a page into its sections and groups", () => {
  const page = split(
    '<h1>Roadmap</h1><h2 id="done">Done</h2><h3 id="a">A</h3><p>1</p><h2>Now</h2><p>2</p>',
    2,
  );
  expect(page.before).toBe("<h1>Roadmap</h1>");
  expect(page.parts.map(({ title }) => title)).toEqual(["Done", "Now"]);
  expect(split(page.parts[0]?.html ?? "", 3).parts).toEqual([{ title: "A", html: "<p>1</p>" }]);
  expect(split(page.parts[1]?.html ?? "", 3)).toEqual({ before: "<p>2</p>", parts: [] });
});
