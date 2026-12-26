---
title: Threads
description: Go back, fork, keep tasks apart with worktrees, and leave servers running.
group: Use Nok
order: 4
---

A thread is one task. It runs on one agent at a time, and you can have as many threads as you like.

## Go back or try another way

Each of your messages has these actions under it:

- **Edit** changes the message and runs it again.
- **Rewind to here** puts the message back in the box and removes everything after it.
- **Fork from here** starts a new thread from that point and leaves this one alone.

None of these undo changes to your files. Use the Changes pane or git for that.

## Worktrees

By default an agent edits your checkout, on the branch you're on. Turn on **Worktree** before the first message, and the thread gets its own folder and a new `nok/` branch in each repo. Two threads can then work on one repo without getting in each other's way.

- A worktree starts from your last commit, so changes you haven't committed aren't in it.
- Deleting a thread leaves its worktree on disk, in `~/.nok/worktrees`. Remove it with `git worktree remove` when you're done.

## Plan first

Turn on **Plan** and the agent only reads and proposes. When you approve the plan, it starts work in the thread's normal [permission mode](/docs/permissions).

## Sub-agents and background jobs

- When Claude Code or Codex starts a sub-agent, it opens as a thread of its own under the first one.
- Servers and watchers an agent starts keep running between messages. Each has a row above the message box with **Stop**, and its output is in a terminal tab. Quitting Nok stops them.
