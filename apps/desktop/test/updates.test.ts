import { describe, expect, it } from "vitest";
import { isNewer, readUpdate } from "../src/updates.ts";

const release = (tag: string, state = "uploaded", name = "Nok-arm64.dmg") => ({
  tag_name: tag,
  assets: [{ name, state }],
});

describe("isNewer", () => {
  it("compares numbers, not text", () => {
    expect(isNewer("0.2.10", "0.2.9")).toBe(true);
    expect(isNewer("1.0.0", "0.9.9")).toBe(true);
    expect(isNewer("0.2.9", "0.2.10")).toBe(false);
    expect(isNewer("0.2.9", "0.3.0")).toBe(false);
  });

  it("isn't newer than itself", () => {
    expect(isNewer("v0.2.7", "0.2.7")).toBe(false);
  });
});

describe("readUpdate", () => {
  it("gives the newer version", () => {
    expect(readUpdate(release("v0.2.8"), "0.2.7")).toBe("0.2.8");
  });

  it("stays quiet about the same or an older version", () => {
    expect(readUpdate(release("v0.2.7"), "0.2.7")).toBeNull();
    expect(readUpdate(release("v0.2.6"), "0.2.7")).toBeNull();
  });

  it("waits until the Mac app is uploaded", () => {
    expect(readUpdate(release("v0.2.8", "starter"), "0.2.7")).toBeNull();
    expect(readUpdate(release("v0.2.8", "uploaded", "notes.txt"), "0.2.7")).toBeNull();
    expect(readUpdate({ tag_name: "v0.2.8", assets: [] }, "0.2.7")).toBeNull();
  });

  it("refuses an answer it doesn't understand", () => {
    expect(() => readUpdate({ message: "rate limited" }, "0.2.7")).toThrow();
    expect(() => readUpdate(release("nightly"), "0.2.7")).toThrow();
  });
});
