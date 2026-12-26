---
title: Memory
description: Write your rules in a Markdown file once, and every agent reads them.
group: Use Nok
order: 6
---

Memory is plain Markdown that Nok gives to the agent when a thread starts. Use it for short rules that always apply, such as "use pnpm" or "write commit messages in the imperative".

## The files

| File | Used for |
| --- | --- |
| `~/.nok/memory/GLOBAL.md` | Everything you do |
| `~/.nok/profiles/<id>/MEMORY.md` | One profile |

The exact path for a profile is in **Settings > Profiles**. Nok gives the agent the global file first, then the profile's.

## Edit them

Open the file in any editor. If it isn't there yet, create it. For example:

```
- Use pnpm, never npm.
- Run the tests before you say you're done.
- Don't add a dependency without asking.
```

Nok uses the first 8 KB of each file, so keep them short.

## Rules for one repo

Put those in the repo, in the file your agent already reads: `CLAUDE.md` for Claude Code, or `AGENTS.md` for Codex. Nok leaves these files alone.
