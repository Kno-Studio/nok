---
title: Panes
description: See changes, files, a terminal, a browser, commits and pull requests next to your coding agent.
group: Use Nok
order: 7
---

Press `⌘L` to show or hide them.

- **Changes:** see what changed and commit it.
- **Files:** read files, or open them in VS Code, Cursor or Zed.
- **Terminal:** run commands. Press `⌘J`. Commands in a reply can [run here](/docs/threads#run-a-command-from-a-reply) too. Agents start servers here, so you can watch and stop them.
- **Browser:** [open and try your app](#browser).
- **Commits:** see your git history.
- **Pull requests:** see them from GitHub. Needs the [GitHub CLI](https://cli.github.com).

Drag a pane to move it.

Press `⌘W` to close one thing at a time: the tab you're in, then each pane, the thread and the window. A closed thread keeps working, and stays in the sidebar.

## Browser

An empty tab lists the servers running from your repos. Click one to open it.

- **Tabs:** open more with **+**. A window that a page opens, such as a sign-in, gets a tab too.
- **Screen:** try a phone, tablet or laptop size, or dark mode.
- **Point:** click something on the page, or draw around it. It goes with your next message to the agent.
- **More:** open the developer tools, or the page in your own browser.

The agent can use the browser too. It clicks, types, drags, scrolls and waits like a person would. It can read the console and the network requests, but never headers, cookies or what a page sent.

To have the agent try its changes before it finishes, turn on **Settings > Permissions > Check changes in the browser** for a project. It's off at first.
