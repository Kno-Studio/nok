/** What the user ran from a thread, as its agent is told. */
export interface TerminalReport {
  command: string;
  output: string;
  state: "finished" | "running" | "ended";
}

const INTRO = "I ran this in the terminal:";
const STATES: Record<TerminalReport["state"], string> = {
  finished: "It finished.",
  running: "It's still running. This is the output so far.",
  ended: "The shell ended with it.",
};
const NO_OUTPUT = "It printed nothing.";
const SHAPE =
  /^I ran this in the terminal:\n\n(`{3,})sh\n([\s\S]*?)\n\1\n\n([^\n]+)\n\n(?:It printed nothing\.|(`{3,})text\n([\s\S]*)\n\4)$/;

/** Longer than any run of backticks in the text, so the text can't close it. */
function fenced(lang: string, text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}${lang}\n${text}\n${fence}`;
}

export const writeTerminalReport = ({ command, output, state }: TerminalReport): string =>
  [INTRO, fenced("sh", command), STATES[state], output ? fenced("text", output) : NO_OUTPUT].join(
    "\n\n",
  );

/** Reads one back out of a message, so the app can show it as a row. */
export function readTerminalReport(message: string): TerminalReport | null {
  const [, , command, said, , output = ""] = message.match(SHAPE) ?? [];
  const state = (Object.keys(STATES) as TerminalReport["state"][]).find((s) => STATES[s] === said);
  return command && state ? { command, output, state } : null;
}
