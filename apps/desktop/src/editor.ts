import type { Editor } from "@nok/client-runtime";

export interface EditorCommand {
  command: string;
  args: string[];
  /** macOS app to fall back on with `open -a` when the CLI isn't on PATH. */
  macApp: string;
}

/** How to open `path` at `line` in each editor's own CLI. "system" uses the OS default instead. */
export function editorCommand(
  editor: Exclude<Editor, "system">,
  path: string,
  line?: number,
): EditorCommand {
  const target = line ? `${path}:${line}` : path;
  switch (editor) {
    case "vscode":
      return { command: "code", args: ["-g", target], macApp: "Visual Studio Code" };
    case "cursor":
      return { command: "cursor", args: ["-g", target], macApp: "Cursor" };
    case "zed":
      return { command: "zed", args: [target], macApp: "Zed" };
  }
}
