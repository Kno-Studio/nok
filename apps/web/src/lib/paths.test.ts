import type { Space } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { repoHolding, shortPath } from "./paths";

describe("repoHolding", () => {
  const repo = (path: string) => ({ path, name: path.slice(5), branch: "main", git: true });
  const space = {
    id: "s1",
    name: "Shop",
    profileId: "default",
    repos: [repo("/dev/shop"), repo("/dev/shop-api")],
  } as Space;

  it("finds the repo a folder is in, not one whose name it starts with", () => {
    expect(repoHolding(space, "/dev/shop")?.name).toBe("shop");
    expect(repoHolding(space, "/dev/shop-api/src")?.name).toBe("shop-api");
    expect(repoHolding(space, "/dev/shop-web")).toBeUndefined();
  });
});

describe("shortPath", () => {
  it("shortens home folders on macOS and Linux", () => {
    expect(shortPath("/Users/ana/dev/api")).toBe("~/dev/api");
    expect(shortPath("/home/ana")).toBe("~");
    expect(shortPath("/opt/repo")).toBe("/opt/repo");
  });
});
