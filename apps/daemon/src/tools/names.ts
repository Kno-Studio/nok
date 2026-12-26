/**
 * Every tool Nok gives an agent. The CLIs let them all through: the ones that need the user's
 * yes ask for it themselves, the same way for every agent.
 */
export const NOK_TOOLS = [
  "nok_search",
  "nok_repo_map",
  "nok_terminals",
  "nok_terminal_read",
  "nok_terminal_run",
  "nok_terminal_write",
  "nok_browser_open",
  "nok_browser_read",
  "nok_browser_click",
  "nok_browser_type",
  "nok_browser_screenshot",
] as const;
