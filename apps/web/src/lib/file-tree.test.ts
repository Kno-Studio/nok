import { describe, expect, it } from "vitest";
import { ancestors, buildTree } from "./file-tree";

describe("buildTree", () => {
  it("nests paths, folders first, per repo", () => {
    const tree = buildTree([
      { repo: "shop-api", path: "README.md" },
      { repo: "shop-api", path: "src/login.ts" },
      { repo: "shop-api", path: "src/app.ts" },
      { repo: "shop-web", path: "index.html" },
    ]);
    expect(tree.map((r) => r.name)).toEqual(["shop-api", "shop-web"]);
    const api = tree[0]?.children ?? [];
    expect(api.map((n) => n.name)).toEqual(["src", "README.md"]);
    expect(api[0]?.children?.map((n) => n.path)).toEqual(["src/app.ts", "src/login.ts"]);
  });
});

describe("ancestors", () => {
  it("lists the repo and each folder above a file", () => {
    expect(ancestors("shop-api", "src/auth/login.ts")).toEqual([
      "shop-api:",
      "shop-api:src",
      "shop-api:src/auth",
    ]);
  });
});
