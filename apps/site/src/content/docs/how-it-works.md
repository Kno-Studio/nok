---
title: How it works
description: The parts of Nok, for anyone reading or changing the code.
group: Reference
order: 11
---

Nok is one local program, the daemon, with windows onto it. The daemon runs agents and stores threads. The desktop and web apps only show what it says and send it what you do.

## The parts

| Part | What it does |
| --- | --- |
| Adapters | One for each way of talking to an agent. Each turns what its agent says into the same set of events |
| Orchestrator | Runs threads and turns, changes agents, rewinds and forks. It sees only those shared events |
| Permissions | Maps Nok's modes to each agent's own, and holds the always-allow rules |
| MCP server | Gives agents Nok's search, terminal and browser tools, on localhost, with a token for each thread |
| Storage | An event log in SQLite. What you see is worked out from it |

Claude Code runs as `claude -p`, Codex through `codex app-server`, and Antigravity and Grok Build over the [Agent Client Protocol](https://agentclientprotocol.com).

## Rules it keeps

- **Nok has no agent loop.** The agents do the thinking. Nok gives them context and shows their work.
- **It never touches credentials.** It only starts the official apps, which use your own sign-in.
- **What's odd about an agent stays in its adapter.** Nothing else in the code should need to know which agent is running.
- **Context goes in through MCP and the prompt.** Nok never patches an agent.
- **Memory is files.** You can read, edit and copy them without Nok.

## Change the code

The [readme](https://github.com/Kno-Studio/nok#develop) has the commands and folders. The [contributing guide](https://github.com/Kno-Studio/nok/blob/main/CONTRIBUTING.md) has the branch and commit rules. The [roadmap](/roadmap) shows what's planned.
