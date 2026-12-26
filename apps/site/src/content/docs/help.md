---
title: Fix a problem
description: What to do when Nok won't open, an agent isn't found, or something stops working.
group: Reference
order: 10
---

## macOS won't open Nok

Apple hasn't notarised it yet. Try to open it once, then go to **System Settings > Privacy & Security** and click **Open Anyway**.

## An agent isn't found or is signed out

Go to **Settings > Agents**. It shows the command that fixes it. You can find them all on the [Agents](/docs/agents) page.

## A folder is "too broad"

You picked your home folder, or one that holds it. Pick a folder inside it.

## A worktree can't start

The repo needs git and at least one commit.

## Pull requests don't show

Install the [GitHub CLI](https://cli.github.com) with `brew install gh`, then run `gh auth login`. If you have more than one GitHub account, `gh auth switch` changes which one it uses.

## Full access turned into Auto

At least one folder in the project isn't trusted. Pick Full access again, and Nok asks about it.

## Report a bug

[Open an issue on GitHub](https://github.com/Kno-Studio/nok/issues). In **Settings > General**, copy the debug info and paste it in. It has versions and agent status, and no file paths.
