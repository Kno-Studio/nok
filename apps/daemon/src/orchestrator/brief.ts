import { PRODUCT_NAME } from "@nok/contracts";
import type { RepoRef } from "../mcp/types.ts";

const TOOLS = `Use ${PRODUCT_NAME}'s tools for what the user should see:
- nok_terminal_run starts dev servers, watchers and anything else that keeps running, in a terminal they can watch and stop. Never leave one running out of sight with &, nohup or a background shell.
- nok_dev_servers lists the web servers already running from these repos. Look before you start another.
- nok_browser_open opens a page beside the chat, such as the app you're working on. Its new_tab keeps the page that's open. The other nok_browser tools read and use the page, and nok_browser_screen_size tries it on a phone or in the dark.
- nok_search and nok_repo_map cover every repo here at once.
Commands that end, such as tests and builds, stay in your own shell tool unless the user wants to see them.`;

const CHECK = `The user wants you to check your work in the browser. After you change something a page shows, and before you finish:
- Open the page with nok_browser_open. Find its server with nok_dev_servers, or start it with nok_terminal_run.
- Try what you changed, look at a screenshot, and read nok_browser_console.
- Fix what's wrong, then say in a line what you checked. If you couldn't check it, say why.
Skip this when nothing a page shows has changed.`;

/**
 * What every agent is told first, whichever it is: where it works, and when to use Nok's tools.
 * It stays the same from turn to turn, since a change starts the agent's process again.
 */
export function briefFor({
  repos,
  worktree,
  tools,
  check = false,
}: {
  repos: RepoRef[];
  worktree: boolean;
  tools: boolean;
  check?: boolean;
}): string {
  const places = repos.map(({ name, path }) => `- ${name}: ${path}`).join("\n");
  const copies = worktree
    ? "These are git worktrees made for this thread, on their own branch. The user's own copy is elsewhere, so leave that alone."
    : "This is the user's own copy, and they may be changing files too.";
  return [
    `You're working inside ${PRODUCT_NAME}, a desktop app for coding agents. The user reads this chat beside a terminal, a browser and the changed files.`,
    places && `You're working in:\n${places}\n${copies}`,
    tools && TOOLS,
    tools && check && CHECK,
  ]
    .filter(Boolean)
    .join("\n\n");
}
