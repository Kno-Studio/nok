import type { ClientRequest } from "@nok/contracts";
import { confine } from "./files/confine.ts";
import { listEditors, openInEditor } from "./files/editors.ts";
import { readFile } from "./files/read.ts";
import { type RootDeps, rootNamed, workRoots } from "./files/roots.ts";
import type { Terminals } from "./pty/terminals.ts";
import { unhandled } from "./rpc-error.ts";

export type WorkbenchRequest = Extract<
  ClientRequest,
  { method: `terminal.${string}` | "repo.read" | "editors.list" | "editor.open" }
>;

export interface WorkbenchDeps extends RootDeps {
  terminals: Terminals;
  openEditor?: typeof openInEditor;
}

/** Terminal, file and editor methods: everything the workbench panes ask the daemon for. */
export function createWorkbench({ terminals, openEditor = openInEditor, ...roots }: WorkbenchDeps) {
  const resolve = async (p: {
    spaceId: string;
    threadId: string | null;
    repo: string;
    path: string;
  }) => confine(rootNamed(workRoots(roots, p.spaceId, p.threadId), p.repo).path, p.path);

  return async function handle(req: WorkbenchRequest): Promise<unknown> {
    switch (req.method) {
      case "terminal.open": {
        const { spaceId, threadId, cols, rows } = req.params;
        const [first] = workRoots(roots, spaceId, threadId);
        if (!first) throw new Error("This space has no repos.");
        return terminals.open({ spaceId, threadId, cwd: first.path, cols, rows });
      }
      case "terminal.run":
        return terminals.run(req.params);
      case "terminal.list":
        return { terminals: terminals.list() };
      case "terminal.attach":
        return { buffer: terminals.attach(req.params.terminalId) };
      case "terminal.input":
        terminals.input(req.params.terminalId, req.params.data);
        return { ok: true };
      case "terminal.resize":
        terminals.resize(req.params.terminalId, req.params.cols, req.params.rows);
        return { ok: true };
      case "terminal.stop":
        terminals.stop(req.params.terminalId);
        return { ok: true };
      case "terminal.close":
        terminals.close(req.params.terminalId);
        return { ok: true };
      case "repo.read":
        return readFile(await resolve(req.params));
      case "editors.list":
        return { editors: await listEditors() };
      case "editor.open":
        await openEditor(req.params.editor, await resolve(req.params), req.params.line);
        return { ok: true };
      default:
        return unhandled(req);
    }
  };
}
