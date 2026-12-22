import { expect, it } from "vitest";
import { readScreen } from "../../src/pty/screen.ts";

const read = (data: string, lines = 50, piped = false) =>
  readScreen({ data, cols: 20, rows: 5, piped }, lines);

it("shows a terminal as the user sees it, without colours or redraws", async () => {
  expect(await read("\x1b[32m$\x1b[0m ls\r\nsrc\r\n")).toBe("$ ls\nsrc");
  expect(await read("\r\n\r\n$ ls")).toBe("$ ls");
  expect(await read("10%\r50%\r100%\r\ndone")).toBe("100%\ndone");
});

it("joins wrapped lines and keeps the last ones", async () => {
  expect(await read("a line longer than twenty columns\r\nend")).toBe(
    "a line longer than twenty columns\nend",
  );
  expect(await read("one\ntwo\nthree\n", 2, true)).toBe("two\nthree");
});
