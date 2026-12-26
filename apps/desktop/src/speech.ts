import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { release } from "node:os";
import { createInterface } from "node:readline";
import type { SpeechNews } from "@nok/client-runtime";
import { systemPreferences } from "electron";

/** macOS 26, the first with this speech engine. */
const DARWIN = 25;
const FAILED = "Dictation stopped working. Try again.";

/** Runs the speech helper. Sound and text only pass through: nothing is saved or logged. */
export function createSpeech(helper: string, tell: (news: SpeechNews) => void) {
  const supported = process.platform === "darwin" && Number.parseInt(release(), 10) >= DARWIN;
  if (!supported || !existsSync(helper)) return undefined;
  let current: ChildProcessWithoutNullStreams | undefined;

  const cancel = () => {
    const child = current;
    current = undefined;
    child?.kill();
  };

  return {
    async start(): Promise<void> {
      if (!(await systemPreferences.askForMediaAccess("microphone"))) {
        throw new Error("no microphone");
      }
      cancel();
      const child = spawn(helper, [], { stdio: "pipe" });
      current = child;
      let error: string | undefined;
      const done = (failed: boolean) => {
        if (current !== child) return;
        current = undefined;
        tell({ kind: "done", ...(failed && { error: error ?? FAILED }) });
      };
      // Writing to a helper that has just ended is an error of its own.
      child.stdin.on("error", () => {});
      child.on("error", () => done(true));
      createInterface({ input: child.stdout }).on("line", (line) => {
        if (current !== child) return;
        const said = JSON.parse(line) as { state?: string; text?: string; error?: string };
        if (said.error) error = said.error;
        if (said.state === "downloading") tell({ kind: "downloading" });
        if (said.text !== undefined) tell({ kind: "text", text: said.text });
      });
      // Unlike `exit`, this waits for the last words.
      child.on("close", (code) => done(code !== 0));
    },
    sound: (chunk: ArrayBuffer) => void current?.stdin.write(new Uint8Array(chunk)),
    finish: () => void current?.stdin.end(),
    cancel,
  };
}

export type Speech = NonNullable<ReturnType<typeof createSpeech>>;
