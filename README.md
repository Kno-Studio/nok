<img src="apps/site/public/favicon.svg" width="56" alt="">

# Nok

**Your coding agents, in one app.**

Nok is a Mac app for Claude Code, Codex, Antigravity and Grok Build. It uses the accounts you already have.

![Nok with a finished change across two repos, asking before it runs the tests](apps/site/src/assets/app.jpg)

- **Many repos:** one task can change all of them.
- **Any agent:** switch in the middle of a thread.
- **Your approval:** choose what agents can do without asking.
- **One window:** changes, files, terminal, browser, commits and pull requests.

## Install

You need a Mac with an M1 chip or later, and one of the agents. Paste this in Terminal:

```bash
curl -fsSL https://nok.hmnsu.in/install.sh | sh
```

Or do it by hand:

1. Download the `.dmg` from the [latest release](https://github.com/Kno-Studio/nok/releases/latest).
2. Drag Nok to Applications and open it. macOS shows a warning, because Nok isn't signed with an Apple developer account yet. Click **Done**.
3. Open **System Settings > Privacy & Security** and click **Open Anyway**.

Grok Build support is experimental.

## Privacy

- Your code goes only to the agent's provider. Nok has no server and no tracking.
- Nok never reads your passwords or tokens.
- Your data stays on your Mac, in `~/.nok`.

## Develop

You need Node 22.23.4 or later and [pnpm](https://pnpm.io) 12.

```bash
pnpm install
```

```bash
pnpm dev:try
```

| Command | What it does |
| --- | --- |
| `pnpm dev:try` | Runs Nok with test data |
| `pnpm dev` | Runs Nok with your real data |
| `pnpm dev:site` | Runs the website |
| `pnpm typecheck` | Checks types |
| `pnpm test` | Runs the tests |
| `pnpm lint` | Checks style |

> [!WARNING]
> Quit the Nok app before you run `pnpm dev`. Two copies using the same data can damage it.

| Folder | What's in it |
| --- | --- |
| `apps/daemon` | Runs the agents and stores data |
| `apps/web` | The interface |
| `apps/desktop` | The Mac app |
| `apps/site` | The website |
| `packages` | Code the apps share |

## More

- [Docs](apps/site/src/content/docs)
- [Roadmap](ROADMAP.md)
- [Contributing](CONTRIBUTING.md)

## Licence

[MIT with the Commons Clause](LICENSE). You can use, change, host and share Nok for free. You can't sell it.

The types in `apps/daemon/src/adapters/codex/protocol` come from [Codex](https://github.com/openai/codex), under Apache 2.0.
