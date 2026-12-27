---
title: Permissions
description: Choose when Claude Code, Codex and other agents must ask before they edit files or run commands.
group: Use Nok
order: 5
---

Pick a mode under the message box, or press `⌘⇧A`.

| Mode | Edit files | Run commands |
| --- | --- | --- |
| Supervised | Asks | Asks |
| Auto-edit | Yes | Asks |
| Auto | Yes | Yes, with a safety check |
| Full access | Yes | Yes |

New threads use Auto. Change that in **Settings > Permissions**.

## When an agent asks

You see the exact command or edit. You can:

- Approve it: `⌘↵`
- Decline it: `⌘⌫`
- Allow it until you quit Nok
- Always allow it in this repo
- Type what to do instead

## Full access

Full access works only in folders you trust. Trust only code you know: hidden text in a project can make an agent do harm.
