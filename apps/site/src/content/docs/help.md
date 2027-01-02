---
title: Fix a problem
description: Fix common problems with Nok, such as macOS refusing to open it.
group: Reference
order: 10
---

## macOS won't open Nok

Nok isn't signed with an Apple developer account yet, so macOS warns you.

Open **System Settings > Privacy & Security** and click **Open Anyway**.

You can read the code [on GitHub](https://github.com/Kno-Studio/nok) first.

## An agent is missing or signed out

Open **Settings > Agents** and run the command it shows.

## Nok says a folder is too broad

You picked your home folder or one above it. Pick a folder inside it.

## A worktree won't start

Make one commit in the repo first.

## Pull requests don't show

```
brew install gh
gh auth login
```

## Something else

Click **Send feedback** at the bottom of the sidebar. It fills in an issue on GitHub, and you see all of it before you post it.
