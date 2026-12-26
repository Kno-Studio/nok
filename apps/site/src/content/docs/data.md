---
title: Your data and privacy
description: What Nok stores, where your code goes, and how to back up or move your data.
group: Reference
order: 9
---

## Where your code goes

From your Mac to the agent's provider, the same as when you run that agent in a terminal. Nok has no server in between, no account and no analytics.

## Sign-ins

Each agent keeps its own. Nok never reads, stores or logs your passwords or tokens.

## What Nok stores

| Place | What's in it |
| --- | --- |
| `~/.nok` | Threads, settings, profiles, memory, attached images and logs |
| `~/.nok/worktrees` | The folders of threads that use a worktree |
| `.nok` in a repo | That repo's always-allow rules |

Deleting the app leaves `~/.nok` in place, so a new version picks up where you left off.

## Back up, or move to another Mac

For now this needs a copy of [Nok's code](https://github.com/Kno-Studio/nok), Node 22 and pnpm. In that folder, run `pnpm install`, then:

```
pnpm nok export nok-backup.tar.gz
```

On the other Mac:

```
pnpm nok import nok-backup.tar.gz
```

Quit Nok before you import. Importing replaces the data that's there, and keeps a backup of it first. Folders you trusted aren't carried over, so Nok asks again.

The file holds your whole conversations, so keep it somewhere private.
