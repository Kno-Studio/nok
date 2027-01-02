---
title: Privacy and data
description: Where your code and threads go when you use Nok, what it never reads, and how to back up and restore.
group: Reference
order: 9
---

- Your code goes only to the agent's provider.
- Nok has no server, no account and no tracking.
- Nok never reads your passwords or tokens.
- Nok asks GitHub if a new version is out, when it opens and every four hours. It sends nothing about you or your code.
- **Send feedback** opens GitHub in your browser. Nok adds only what the window shows you: your text, and versions if you leave them on.
- This website counts visits, without cookies. The app doesn't count anything.
- Your data is in `~/.nok`. Deleting the app doesn't delete it.

## Delete a thread

Deleting a thread erases its messages and images from Nok.

- If you forked the thread, Nok keeps what the fork came from until you delete the fork too.
- The agent's own app may still have the session.
- Backups you made before still have the thread.

## Back up

You need [Nok's code](https://github.com/Kno-Studio/nok), Node and pnpm. In that folder, run:

```
pnpm install
pnpm nok export nok-backup.tar.gz
```

The backup has your full conversations. Keep it private.

## Restore

Quit Nok, then run:

```
pnpm nok import nok-backup.tar.gz
```

This replaces your current data. Nok saves a copy of it first.
