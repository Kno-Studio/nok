import { expect, it } from "vitest";
import { readTerminalReport, type TerminalReport, writeTerminalReport } from "./terminal-report.ts";

const reports: TerminalReport[] = [
  { command: "pnpm lint", output: "Checked 12 files.", state: "finished" },
  { command: "cd shop-api\npnpm dev", output: "ready\n\non :3000", state: "running" },
  { command: "true", output: "", state: "finished" },
  { command: "cat README.md", output: "```sh\npnpm i\n```\n````", state: "ended" },
];

it.each(reports)("reads back what it wrote: $command", (report) => {
  expect(readTerminalReport(writeTerminalReport(report))).toEqual(report);
});

it("leaves other messages alone", () => {
  expect(readTerminalReport("I ran this in the terminal: pnpm lint")).toBeNull();
  expect(
    readTerminalReport(`${writeTerminalReport(reports[0] as TerminalReport)}\n\nWhy?`),
  ).toBeNull();
});
