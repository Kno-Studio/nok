---
title: Permissions
description: Choose how much an agent may do without asking you.
group: Use Nok
order: 5
---

Each thread has a mode. Change it under the message box, or press `⌘⇧A`.

| Mode | Editing files | Running commands |
| --- | --- | --- |
| Supervised | Asks | Asks |
| Auto-edit | Goes ahead | Asks |
| Auto | Goes ahead | Goes ahead, with the agent's own safety check |
| Full access | Goes ahead | Goes ahead |

New threads start in Auto. To change that, go to **Settings > Permissions**.

## When an agent asks

A card shows the exact command or edit. Besides approving or declining, its menu lets you:

- **Allow it for the session.** Similar requests go through until you quit Nok.
- **Always allow it in this repo.** The rule is saved in the repo's `.nok/settings.json`. If you commit that file, the rule reaches others who clone the repo, but counts only once they trust it.

You can also just type a reply. That declines the request and tells the agent what to do instead.

## Full access and trust

Full access works only when you trust every folder in the project or space. Nok asks the first time.

Trust only code you know. Text hidden in a project can tell an agent to do something harmful, and in Full access nothing stops to ask you. You can take trust back in **Settings > Permissions**.

## Terminals and websites

- Reading one of your terminals asks once for each thread. Typing in one asks every time, and shows the text.
- In the browser pane, pages on your own computer are free to use. Any other site asks once for each thread.
- Full access skips these questions. Plan refuses typing and clicking.
