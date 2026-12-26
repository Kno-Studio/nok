import { expect, it } from "vitest";
import { fixCodingWords, insertWords } from "./spoken";

it.each([
  ["Ask Codex to rebase the work tree on staging", "Ask Codex to rebase the worktree on staging"],
  ["add a vitus test for the SQLIT migration", "add a Vitest for the SQLite migration"],
  ["the SQ light migration", "the SQLite migration"],
  ["Then run PNPM lint", "Then run pnpm lint"],
  ["PNPM lint fails", "pnpm lint fails"],
  ["UM, can you make it smaller?", "Can you make it smaller?"],
  ["Fix the use effect hook", "Fix the useEffect hook"],
  ["We use state machines here", "We use state machines here"],
  ["open a pull request against Maine.", "open a pull request against main."],
  ["The web socket reconnects", "The WebSocket reconnects"],
])("%j", (heard, said) => {
  expect(fixCodingWords(heard)).toBe(said);
});

it("adds spaces only where they're missing", () => {
  expect(insertWords("Fix", "the bug", "")).toEqual({ text: "Fix the bug", caret: 11 });
  expect(insertWords("Fix ", "the bug", "now")).toEqual({ text: "Fix the bug now", caret: 11 });
  expect(insertWords("Fix", "it", ".").text).toBe("Fix it.");
  expect(insertWords("Fix", "", "").text).toBe("Fix");
});

it("hears a daemon, and leaves people called Damon alone", () => {
  expect(fixCodingWords("The Damon crashes")).toBe("The daemon crashes");
  expect(fixCodingWords("Ask Damon")).toBe("Ask Damon");
});
