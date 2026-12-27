---
title: How it works
description: "How Nok runs Claude Code, Codex and other agents on your Mac: the daemon, permissions, MCP server and database."
group: Reference
order: 11
---

Nok runs one background program, the daemon. The daemon starts the agents and stores your threads. The app shows them.

| Part | Job |
| --- | --- |
| Adapters | Talk to each agent |
| Orchestrator | Runs threads |
| Permissions | Decides when to ask you |
| MCP server | Gives agents search, terminals and the browser |
| Database | Stores threads, in SQLite |

## What agents are told

Every agent gets the same short note from Nok first. It says:

- which repos the thread works in, and whether they're worktrees
- to start servers in Nok's terminal, where you can watch and stop them
- to open pages in Nok's browser

Your [memory](/docs/memory) comes after it.

## Rules

- Nok has no AI model. The agents do the work.
- Nok starts only the official agent apps, and never touches your sign-in.
- Code for one agent stays in that agent's adapter.

To change the code, start with the [readme](https://github.com/Kno-Studio/nok#develop).
