import { describe, expect, it } from "vitest";
import { matchFiles, mention, mentionAt } from "./file-match";

const files = [
  { repo: "shop-api", path: "src/auth/login.ts" },
  { repo: "shop-web", path: "src/pages/login.tsx" },
  { repo: "shop-web", path: "README.md" },
];

describe("file mentions", () => {
  it("finds the @query under the caret", () => {
    expect(mentionAt("fix @log", 8)).toEqual({ start: 4, query: "log" });
    expect(mentionAt("@", 1)).toEqual({ start: 0, query: "" });
    expect(mentionAt("me@home", 7)).toBeNull();
  });

  it("ranks file-name matches first", () => {
    expect(matchFiles(files, "login").map((f) => f.path)).toEqual([
      "src/auth/login.ts",
      "src/pages/login.tsx",
    ]);
    expect(matchFiles(files, "rdm")).toEqual([files[2]]);
  });

  it("prefixes the repo only when the space has several", () => {
    expect(mention(files[0] as never, true)).toBe("@shop-api/src/auth/login.ts");
    expect(mention(files[0] as never, false)).toBe("@src/auth/login.ts");
  });
});
