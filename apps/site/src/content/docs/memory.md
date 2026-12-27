---
title: Memory
description: Write your rules once, and every coding agent you use in Nok reads them when a thread starts.
group: Use Nok
order: 6
---

Memory is a text file of rules. Agents read it when a thread starts.

| File | Applies to |
| --- | --- |
| `~/.nok/memory/GLOBAL.md` | Everything |
| `~/.nok/profiles/<id>/MEMORY.md` | One profile |

Find a profile's file path in **Settings > Profiles**. If the file doesn't exist, create it.

## Example

```
- Use pnpm, never npm.
- Run the tests before you finish.
- Ask before you add a dependency.
```

Nok reads the first 8 KB of each file.

For rules about one repo, use `CLAUDE.md` or `AGENTS.md` in that repo.
