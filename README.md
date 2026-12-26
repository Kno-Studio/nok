<img src="apps/site/public/favicon.svg" width="56" alt="">

# Nok

**Your coding agents, in one app.** Nok is a Mac app that runs Claude Code, Codex, Antigravity and Grok Build with the accounts you already have.

![Nok with a finished change across two repos, asking before it runs the tests](apps/site/src/assets/app.jpg)

Nok has no AI model of its own. It starts the official command-line apps, shows what they do, and gives them context they don't have by themselves.

- **Work across repos.** Put the repos that belong together in a space, and one task can change all of them.
- **Change agents mid-thread.** The next agent gets the recent messages, the plan and the list of files changed.
- **Decide what runs.** Pick how much an agent may do without asking, from Supervised to Full access. When it asks, you see the exact command or edit.
- **Keep tasks apart.** A thread can have its own branch and folder in each repo, using git worktrees.
- **Write your rules once.** Keep a Markdown file for everything you do, and one for each profile, such as Work or Personal.
- **Stay in one window.** Changes, files, a terminal, a browser, commits and pull requests open next to the thread.

## Install

You need a Mac with Apple silicon (M1 or later), and at least one agent installed and signed in:

| Agent | State in Nok |
| --- | --- |
| Claude Code | Supported |
| Codex | Supported |
| Antigravity | Supported, but its past sessions aren't listed |
| Grok Build | Experimental |

1. Download the `.dmg` from the [latest release](https://github.com/Kno-Studio/nok/releases/latest) and drag Nok to Applications.
2. Open Nok. macOS says it can't check the app, because it isn't notarised by Apple yet. Click **Done**.
3. Go to **System Settings > Privacy & Security**, scroll down and click **Open Anyway**. You only do this once.

If an agent is missing or signed out, Nok shows the command that fixes it. Nok doesn't update itself yet: to update, quit it, then replace the app with the new version. Your data stays.

## Your code and data

- **Accounts:** the agents use their own sign-in. Nok never reads, stores or logs passwords or tokens.
- **Code:** it goes from your Mac to the agent's provider, as it does when you run that agent in a terminal. Nok has no server in between, and no analytics.
- **Data:** threads, settings and memory are in `~/.nok`. Settings for one repo are in that repo's `.nok` folder.

To back up `~/.nok`, or move it to another Mac, run these from a copy of this repo:

```bash
pnpm nok export nok-backup.tar.gz
```

```bash
pnpm nok import nok-backup.tar.gz
```

Importing replaces the data that's there, and keeps a backup of it first.

## Develop

You need Node 22 or later (22.23.4 or later for the website) and [pnpm](https://pnpm.io) 12.

```bash
pnpm install
```

```bash
pnpm dev:try
```

That starts the daemon, the web app on http://localhost:5191 and the desktop app, with test data in `~/.nok-try`. Delete that folder to start over.

| Command | What it does |
| --- | --- |
| `pnpm dev` | The same on http://localhost:5173, with your **real** data in `~/.nok` |
| `pnpm dev:site` | The website, on http://localhost:4321 |
| `pnpm build` | Builds everything |
| `pnpm typecheck` | Checks the types |
| `pnpm test` | Runs the tests. They replay recorded sessions, so they never use your plan |
| `pnpm lint` | Checks style and formatting. `pnpm format` fixes the formatting |
| `pnpm --filter @nok/desktop dist` | Builds the `.dmg` |

> [!WARNING]
> Never run two daemons on the same data folder. Quit the Nok app before `pnpm dev`, or use `pnpm dev:try`.

## How it's built

One local daemon does the work. The desktop app and the web app are windows onto it.

```mermaid
flowchart LR
  desktop[Desktop app] --> daemon
  web[Web app] --> daemon
  daemon[Nok daemon] --> agents[Claude Code, Codex, Antigravity, Grok Build]
  agents -- "search, terminal, browser (MCP)" --> daemon
  daemon --> data[("~/.nok")]
```

| Folder | What's in it |
| --- | --- |
| `apps/daemon` | Runs the agents and stores threads (Node, SQLite) |
| `apps/web` | The interface (React, Vite) |
| `apps/desktop` | The Mac app (Electron) |
| `apps/site` | The public website (Astro) |
| `packages/contracts` | The messages the apps and daemon send each other (zod) |
| `packages/client-runtime` | Connection and state, shared by the apps |
| `packages/ui`, `packages/tokens` | Components, and the colours, type and spacing they use |

- [How it works](apps/site/src/content/docs/how-it-works.md): the parts, and the rules the code keeps
- [Docs](apps/site/src/content/docs): the pages on the website, starting with [Get started](apps/site/src/content/docs/start.md)
- [Roadmap](ROADMAP.md): what's being worked on, and what comes after
- [Contributing](CONTRIBUTING.md): branches, commit messages and checks

## Licence

Free to use, but not to sell. Nok is under the [MIT licence with the Commons Clause](LICENSE):

- **You can** use it for anything, including at work, run it on your own servers, change it, and share your version for free.
- **You can't** sell it, or charge for a product or service that gets most of its value from Nok.

This makes Nok source-available rather than open source. The LICENSE file is what counts; this is a summary.

The types in `apps/daemon/src/adapters/codex/protocol` are generated from OpenAI's [Codex](https://github.com/openai/codex), which is under the Apache 2.0 licence.
