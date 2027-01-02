import { execFile } from "node:child_process";

export interface Listener {
  pid: number;
  port: number;
}

/** `lsof -F` prints a line per field: p is the process, n the address or the folder. */
export function readListeners(out: string): Listener[] {
  const found = new Map<string, Listener>();
  let pid = 0;
  for (const line of out.split("\n")) {
    if (line.startsWith("p")) pid = Number(line.slice(1));
    const port = line.startsWith("n") && Number(line.match(/:(\d+)$/)?.[1]);
    if (pid && port) found.set(`${pid}:${port}`, { pid, port });
  }
  return [...found.values()];
}

export function readFolders(out: string): Map<number, string> {
  const folders = new Map<number, string>();
  let pid = 0;
  for (const line of out.split("\n")) {
    if (line.startsWith("p")) pid = Number(line.slice(1));
    else if (line.startsWith("n")) folders.set(pid, line.slice(1));
  }
  return folders;
}

/** Empty when lsof isn't there. It also fails when only some of what was asked is found. */
const lsof = (args: string[]) =>
  new Promise<string>((resolve) => {
    execFile("lsof", ["-nP", ...args], { timeout: 5000, maxBuffer: 8 << 20 }, (_err, stdout) =>
      resolve(stdout ?? ""),
    );
  });

/** What listens on this computer, and the folder each process runs in. */
export async function listening(): Promise<(Listener & { cwd: string })[]> {
  const listeners = readListeners(await lsof(["-iTCP", "-sTCP:LISTEN", "-Fpn"]));
  const pids = [...new Set(listeners.map((l) => l.pid))].filter((pid) => pid !== process.pid);
  if (pids.length === 0) return [];
  const folders = readFolders(await lsof(["-a", "-d", "cwd", "-p", pids.join(","), "-Fpn"]));
  return listeners.flatMap((l) => {
    const cwd = folders.get(l.pid);
    return cwd ? [{ ...l, cwd }] : [];
  });
}
