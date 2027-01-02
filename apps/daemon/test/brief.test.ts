import { expect, it } from "vitest";
import { briefFor } from "../src/orchestrator/brief.ts";
import { NOK_TOOLS } from "../src/tools/names.ts";

const repos = [
  { name: "shop-api", path: "/dev/shop-api" },
  { name: "shop-web", path: "/dev/shop-web" },
];

it("names every repo, and says whose copy it is", () => {
  const own = briefFor({ repos, worktree: false, tools: true });
  expect(own).toContain("- shop-api: /dev/shop-api\n- shop-web: /dev/shop-web");
  expect(own).toContain("the user's own copy");
  expect(briefFor({ repos, worktree: true, tools: true })).toContain("worktrees made for this");
});

it("asks for a look in the browser only when that's on, and there are tools for it", () => {
  const brief = (tools: boolean, check?: boolean) =>
    briefFor({ repos, worktree: false, tools, check });
  expect(brief(true)).not.toContain("check your work");
  expect(brief(true, true)).toContain("check your work in the browser");
  expect(brief(false, true)).not.toContain("check your work");
});

it("only names tools that exist, and none when there are none", () => {
  const named =
    briefFor({ repos, worktree: false, tools: true, check: true }).match(
      /\bnok_\w+\b(?! tools)/g,
    ) ?? [];
  expect(named.length).toBeGreaterThan(2);
  for (const name of named) expect(NOK_TOOLS).toContain(name);
  expect(briefFor({ repos, worktree: false, tools: false })).not.toContain("nok_");
});
