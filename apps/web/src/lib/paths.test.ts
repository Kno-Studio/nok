import { describe, expect, it } from "vitest";
import { shortPath } from "./paths";

describe("shortPath", () => {
  it("shortens home folders on macOS and Linux", () => {
    expect(shortPath("/Users/ana/dev/api")).toBe("~/dev/api");
    expect(shortPath("/home/ana")).toBe("~");
    expect(shortPath("/opt/repo")).toBe("/opt/repo");
  });
});
