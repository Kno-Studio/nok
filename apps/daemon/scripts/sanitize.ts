/**
 * Strips a recorded Claude stream down to what tests need, so fixtures carry nothing
 * about the recording machine: installed skills, plugins, MCP servers, usage numbers,
 * credential metadata or temp paths.
 */
type Msg = Record<string, unknown>;

const DROP_KEYS = new Set([
  "credential_expires_at",
  "startup_timing",
  "memory_paths",
  "scratchpad_path",
  "messaging_socket_path",
]);

const NEUTRAL_RATE_LIMIT = {
  status: "allowed",
  resetsAt: 1800000000,
  rateLimitType: "five_hour",
  utilization: 0.5,
  isUsingOverage: false,
};

function sanitizeMessage(msg: Msg): Msg {
  const out: Msg = {};
  for (const [key, value] of Object.entries(msg)) {
    if (!DROP_KEYS.has(key)) out[key] = value;
  }
  if (out.type === "system" && out.subtype === "init") {
    out.tools = (out.tools as string[]).filter((t) => !t.startsWith("mcp__"));
    out.mcp_servers = [];
    out.plugins = [];
    out.skills = [];
    out.slash_commands = ["compact", "review"];
    out.agents = ["general-purpose", "Explore", "Plan"];
  }
  if (out.type === "system" && out.subtype === "commands_changed") out.commands = [];
  if (out.type === "rate_limit_event") out.rate_limit_info = NEUTRAL_RATE_LIMIT;
  return out;
}

const PATH_PATTERNS: [RegExp, string][] = [
  [/\/private\/var\/folders\/[^"\\\s]+/g, "/tmp/nok-tmp"],
  [/\/var\/folders\/[^"\\\s]+/g, "/tmp/nok-tmp"],
  [/\/private\/tmp\/[^"\\\s]+/g, "/tmp/nok-tmp"],
  [/-private-var-folders-[A-Za-z0-9-]+/g, "-tmp-nok"],
];

export function sanitizeLine(line: string): string {
  let text = JSON.stringify(sanitizeMessage(JSON.parse(line) as Msg));
  for (const [pattern, replacement] of PATH_PATTERNS) text = text.replace(pattern, replacement);
  return text;
}
