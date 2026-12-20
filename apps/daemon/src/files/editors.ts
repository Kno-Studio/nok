import { execFile, spawn } from "node:child_process";
import type { EditorId } from "@nok/contracts";
import { rpcError } from "../rpc-error.ts";

const COMMANDS: Record<EditorId, string> = { vscode: "code", cursor: "cursor", zed: "zed" };
const ORDER: EditorId[] = ["vscode", "cursor", "zed"];

function onPath(command: string): Promise<boolean> {
  return new Promise((done) => execFile("which", [command], (err) => done(!err)));
}

export async function listEditors(): Promise<EditorId[]> {
  const found = await Promise.all(ORDER.map((id) => onPath(COMMANDS[id])));
  return ORDER.filter((_, i) => found[i]);
}

/** All three take `file:line`; VS Code and Cursor need -g to read it as a position. */
export function editorArgs(editor: EditorId, path: string, line?: number): string[] {
  const target = line ? `${path}:${line}` : path;
  return editor === "zed" ? [target] : ["-g", target];
}

export async function openInEditor(editor: EditorId, path: string, line?: number): Promise<void> {
  const command = COMMANDS[editor];
  if (!(await onPath(command))) throw rpcError("not_found", `${command} isn’t on your PATH.`);
  const child = spawn(command, editorArgs(editor, path, line), { detached: true, stdio: "ignore" });
  child.on("error", () => {});
  child.unref();
}
