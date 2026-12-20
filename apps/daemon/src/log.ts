import { appendFileSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { nokHome } from "./paths.ts";

export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogFields = Record<string, string | number | boolean | null | undefined>;

export interface Logger {
  debug(msg: string, fields?: LogFields): void;
  info(msg: string, fields?: LogFields): void;
  warn(msg: string, fields?: LogFields): void;
  error(msg: string, fields?: LogFields): void;
}

export interface LoggerOptions {
  /** File name inside `dir`, e.g. "daemon.log". */
  name: string;
  dir?: string;
  maxBytes?: number;
  keep?: number;
  /** Also write each line here (the console in a CLI run). */
  echo?: (line: string) => void;
}

export function logsDir(home?: string): string {
  return join(nokHome(home), "logs");
}

/** Shifts name.log → name.1.log → … and drops the oldest past `keep`. */
export function rotate(path: string, keep: number): void {
  const numbered = (n: number) => path.replace(/\.log$/, `.${n}.log`);
  rmSync(numbered(keep), { force: true });
  for (let n = keep - 1; n >= 1; n--) {
    if (existsSync(numbered(n))) renameSync(numbered(n), numbered(n + 1));
  }
  if (existsSync(path)) renameSync(path, numbered(1));
}

/**
 * JSON-lines logger with size-based rotation. Callers pass ids and counts, never prompts,
 * file contents or credentials. A failing disk never breaks the caller.
 */
export function createLogger({
  name,
  dir = logsDir(),
  maxBytes = 5 * 1024 * 1024,
  keep = 5,
  echo,
}: LoggerOptions): Logger {
  const path = join(dir, name);
  let size = -1;

  const write = (level: LogLevel, msg: string, fields?: LogFields) => {
    const line = `${JSON.stringify({ t: new Date().toISOString(), level, msg, ...fields })}\n`;
    echo?.(line.trimEnd());
    try {
      if (size < 0) {
        mkdirSync(dir, { recursive: true });
        size = existsSync(path) ? statSync(path).size : 0;
      }
      if (size + line.length > maxBytes) {
        rotate(path, keep);
        size = 0;
      }
      appendFileSync(path, line);
      size += Buffer.byteLength(line);
    } catch {}
  };

  return {
    debug: (msg, fields) => write("debug", msg, fields),
    info: (msg, fields) => write("info", msg, fields),
    warn: (msg, fields) => write("warn", msg, fields),
    error: (msg, fields) => write("error", msg, fields),
  };
}

export const silentLogger: Logger = { debug() {}, info() {}, warn() {}, error() {} };
