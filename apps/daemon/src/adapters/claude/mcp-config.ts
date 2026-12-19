import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MCP_SERVER_NAME } from "../../mcp/host.ts";
import { nokHome } from "../../paths.ts";

/** A whole day: approvals wait on a person, and Stop ends the turn anyway. */
const TOOL_TIMEOUT_MS = 24 * 60 * 60 * 1000;

/**
 * Writes the turn's --mcp-config to ~/.nok/run/, readable only by the user, so the turn
 * token never appears in a process listing. Returns the path and a remover.
 */
export function writeMcpConfig(
  { url, token }: { url: string; token: string },
  dir: string = join(nokHome(), "run"),
): { path: string; remove: () => void } {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const path = join(dir, `mcp-${token.slice(0, 12)}.json`);
  const config = {
    mcpServers: {
      [MCP_SERVER_NAME]: {
        type: "http",
        url,
        headers: { Authorization: `Bearer ${token}` },
        timeout: TOOL_TIMEOUT_MS,
      },
    },
  };
  writeFileSync(path, JSON.stringify(config), { mode: 0o600 });
  return { path, remove: () => rmSync(path, { force: true }) };
}
