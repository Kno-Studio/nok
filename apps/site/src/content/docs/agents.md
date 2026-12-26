---
title: Agents
description: Install and sign in to Claude Code, Codex, Antigravity and Grok Build, and see how they differ in Nok.
group: Start
order: 2
---

Nok starts each agent's official command-line app and shows what it does. The agent signs in by itself, with your account and your plan's limits. **Settings > Agents** shows which ones are ready.

## Install and sign in

Run the first line to install an agent and the second to sign in.

**Claude Code**

```
curl -fsSL https://claude.ai/install.sh | bash
claude auth login
```

**Codex**

```
curl -fsSL https://chatgpt.com/codex/install.sh | sh
codex login
```

**Antigravity**

```
curl -fsSL https://antigravity.google/cli/install.sh | bash
agy login
```

**Grok Build**

```
curl -fsSL https://x.ai/cli/unified/install.sh | bash
grok login
```

## What differs

- **Claude Code** and **Codex** have everything Nok offers.
- **Antigravity** works like the others, but its past sessions aren't listed.
- **Grok Build** is experimental and not fully tested. In Auto it still asks before most commands, and it can't ask you multiple-choice questions.

## Change agents in a thread

Pick another agent under the message box at any time. Nok gives it the last ten messages, the current plan and the list of files changed. Very long messages are shortened. Your files stay where they are.

This also helps when you reach a plan's limit. Nok can offer to carry on with another agent, or to resume when the limit resets.

## What Nok adds

Every agent keeps its own tools. Nok gives them a few more:

- Search across all of a thread's folders, and a map of their files.
- The thread's terminals, which an agent can read and type in after you allow it.
- The [browser pane](/docs/panes), so it can open your app and check its own work.
