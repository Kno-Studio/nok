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
  "nok_dev_servers",
  "nok_browser_open",
  "nok_browser_read",
  "nok_browser_tabs",
  "nok_browser_switch_tab",
  "nok_browser_close_tab",
  "nok_browser_click",
  "nok_browser_type",
  "nok_browser_press",
  "nok_browser_hover",
  "nok_browser_scroll",
  "nok_browser_drag",
  "nok_browser_wait",
  "nok_browser_upload",
  "nok_browser_screen_size",
  "nok_browser_console",
  "nok_browser_requests",
  "nok_browser_screenshot",
] as const;
