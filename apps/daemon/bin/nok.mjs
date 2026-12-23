#!/usr/bin/env node
import { register } from "tsx/esm/api";

register();
const { runCli } = await import("../src/cli.ts");
const code = await runCli(process.argv.slice(2), {
  // `pnpm nok` changes folder; INIT_CWD is where the user typed it.
  cwd: process.env.INIT_CWD ?? process.cwd(),
  dbPath: process.env.NOK_DB,
  print: console.log,
  startDaemon: () => import("../src/main.ts"),
});
if (code !== undefined) process.exitCode = code;
