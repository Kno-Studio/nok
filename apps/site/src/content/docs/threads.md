---
title: Threads
description: Rewind or fork a thread, see an agent's plan before it changes anything, and run tasks side by side in git worktrees.
group: Use Nok
order: 4
---

A thread is one task.

## Dictate

Click the microphone in the message box, or press `⌘⇧D`, and speak. Your words appear as you talk.

- Click again or press Esc to stop. You can then edit the text.
- Press Enter to stop and send.

You need macOS 26 or later. The first time, macOS asks to let Nok use the microphone.

Your Mac turns the sound into text. The sound isn't saved or sent anywhere.

## Go back

These are under each message you sent:

- **Edit:** change the message and run it again.
- **Rewind to here:** go back to before this message. Everything after it is removed.
- **Fork from here:** start a new thread from this point.

Your files don't change back. Undo those in the Changes pane or with git.

## Plan

Turn on **Plan** to see the agent's plan before it changes anything. When the plan is ready, approve it or ask for changes.

## Worktree

Turn on **Worktree** to give the thread its own copy of the code, on a new branch. Several threads can then work on one repo.

- The copy starts from your last commit.
- Deleting the thread doesn't delete this copy of the code. It stays in `~/.nok/worktrees`.

## Run a command from a reply

Code in a reply has a **Copy** button. Commands also have **Run**.

- **Run** uses the thread's terminal, or opens one.
- When the command is done, the agent gets the command and what it printed.
- If the agent is busy, it gets them when it finishes.
- A server doesn't end, so the agent gets what it printed at the start.

## Servers

Servers an agent starts keep running until you click **Stop** or quit Nok.
