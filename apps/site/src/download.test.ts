import { expect, it, vi } from "vitest";

vi.mock("./releases.ts", () => ({ releases: () => [] }));
const { readRelease } = await import("./download.ts");

const dmg = {
  name: "Nok-0.2.3-arm64.dmg",
  size: 126_599_720,
  browser_download_url: "https://example.com/Nok-0.2.3-arm64.dmg",
};

it("reads the version, size and link from a release", () => {
  const notes = { name: "notes.txt", size: 1, browser_download_url: "https://example.com/notes" };
  expect(readRelease({ tag_name: "v0.2.3", assets: [notes, dmg] })).toEqual({
    version: "0.2.3",
    url: dmg.browser_download_url,
    megabytes: 127,
  });
});

it("finds nothing without a Mac download", () => {
  expect(readRelease({ tag_name: "v0.2.3", assets: [] })).toBeUndefined();
  expect(readRelease({ message: "Not Found" })).toBeUndefined();
});
