# Nok architecture

Decisions and plan. V0 and V1 are built; later phases are plans. Where this and the code disagree, the code is right: fix this file.

Nok is a local-first coding agent that runs on the user’s own Claude and Codex subscriptions, adds multi-repo context, layered memory and skills, and organises work as Profiles → Workspaces (spaces) → Repos → Threads, with a phone app for remote sessions. Nok does not run its own model loop: Claude Code and Codex are the engines, and Nok is the context, memory, orchestration and UI around them.

## What exists today

| Built (V0, V1) | Not built yet |
| --- | --- |
| Daemon, web app, macOS desktop app (not notarised) | Phone app, relay, cloud, accounts, sync |
| Claude Code, Codex, Antigravity and Grok Build adapters, switching mid-thread | More agents through ACP |
| Profiles, spaces, threads, optional worktree per thread, diff, commit | Push and pull requests from Nok |
| Permission modes, trusted repos, always-allow rules | Skills reaching agents, the reviewer, the cross-repo linker |
| Memory: `GLOBAL.md` and one `MEMORY.md` per profile | Workspace, repo and user memory; the memory editor |
| MCP tools: `nok_search` (ripgrep), `nok_repo_map` (file tree), `nok_terminal_*`, `nok_browser_*` | Symbol index, ranked map, file watcher, session search |
| Terminal, background jobs, browser, file and image viewer, open in editor | Markdown and PDF viewer |
| Images in prompts, usage limits, notifications, export and import | Signing, auto-update, Windows, crash reports, analytics |

## Key decisions

| Question | Decision | Why |
| --- | --- | --- |
| Build RAG / vector search? | No. Search is ripgrep and a file tree over MCP today; V2 adds tree-sitter symbols and a ranked repo map. Embeddings only if that misses. | Claude Code and Codex already search code agentically; exact symbol and text search beats fuzzy vectors for code and has no staleness problem. |
| Personal AI agent with semantic memory, durable stores? | Not in Nok. Memory = small capped markdown files per scope + SQLite FTS5 session search (the Hermes pattern). | A coding agent needs rules and conventions, not a knowledge graph. Revisit only if users ask for recall the files cannot hold. |
| Does T3 Code have memory? | Nothing in its repo or docs shows a memory layer; it relies on each agent’s own files (CLAUDE.md, AGENTS.md). This is a gap Nok fills. | Its value is the GUI and orchestration only. |
| Electron or Tauri? | Electron. | The daemon is Node anyway (spawns CLIs, node-pty, tree-sitter, SQLite); Tauri would need a Node sidecar plus Rust, and Linux WebKitGTK rendering differs. T3 Code made the same call. Cost: \~100 MB larger installer. |
| Monorepo tool | pnpm workspaces + Turborepo. | Standard for TS, cached builds. Changesets joins when a package is first published. |
| Design system: separate repo? | Same monorepo, own package (`packages/ui`), MIT-licensed; published to npm and as a shadcn registry after V2. | One PR changes app and component together; publishing still makes it reusable. Split it out later only if outside contributors need it. |
| Profiles | Yes: Global → Profile → Workspace. | Work vs personal separation of rules, accounts and repos; maps cleanly onto memory and skill scopes. |
| Shared server-side threads | Later. The relay and account service built for the phone app are designed so shared threads plug into them. | Nothing built now is thrown away. |

## Name, business model and repos

The product is called Nok, the app is free and open source, and money comes later from cloud features and credits that cost something to run.

| Topic | Decision |
| --- | --- |
| Name | Nok. Short for “nothing obvious to knock”: a tool so polished there is nothing obvious to criticise. The name doubles as the quality bar for every screen. Before branding: check `nok.dev` / `nok.sh`, the `@nok` npm scope, a `nok` GitHub org, and a software trademark search (US classes 9 and 42, India). Product and lab names stay changeable until the V3 public beta; keep the product name and data-folder path in one constant in packages/contracts. |
| Data storage | Local-first in `~/.nok/` (memory, skills, SQLite), which survives uninstall and reinstall. Repo memory and skills live in each repo’s `.nok/`, so git backs them up. `nok export` / `nok import` in V1. Optional end-to-end encrypted cloud sync in V5. |
| Switching from other agents | First run imports from `~/.claude` and `~/.codex`: existing `CLAUDE.md` / `AGENTS.md` are shown and left in place, chosen skills are copied to `~/.nok/skills`, and recent sessions show per repo and resume through the agent’s own resume command. V1. |
| Business model | Free, open-source app that works fully with the user’s own subscription. **Nok credits**: pay-as-you-go model access for users without a subscription, routed through a gateway (OpenRouter or Vercel AI Gateway) with a small markup; an on-ramp, not the business. **Nok Pro** (monthly): relay, push, encrypted sync. **Nok Teams** (per seat): shared threads, team skills and memory, admin, SSO. No billing before V3; regional pricing for India. |
| Credits need an agent mode | Users without a subscription need Nok to run the agent: use the Claude Agent SDK or Codex with a Nok-supplied API key rather than writing a custom loop early. |
| Licence | App, `@nok/ui`, `@nok/tokens`: MIT. Cloud server code: closed. |
| Repos | Two. `nok`: public monorepo with everything open source. `nok-cloud`: private repo for relay, accounts, sync, billing and the credits gateway; it installs `@nok/contracts` from npm so both sides share one protocol. Create `nok-cloud` when relay work starts. Both repos live in a GitHub org named after the umbrella lab (Kno Studio; check the org name is free on GitHub), owned by the personal account. |

### Engines for paid plans (revisit at V5)

Paid plans mean Nok pays for model APIs, but that does not force Nok to build its own tools: start with existing harnesses on Nok’s API key and build a Nok engine only if there is a clear reason.

| Option | Agent loop and tools come from | Nok builds | Models | When |
| --- | --- | --- | --- | --- |
| 1. Same harnesses, Nok’s key | Claude Agent SDK (Claude Code’s engine as a library) or Codex CLI, run with Nok’s API key | Almost nothing: same adapters, different credentials | Claude, OpenAI | First paid release |
| 2. Embedded open-source harness | OpenCode via ACP | The ACP adapter (already planned for V4) | Any model via OpenRouter, including cheap open models | When users want cheaper or other models |
| 3. Own Nok engine | Nok’s own loop | Loop, tools (read, edit, bash, search, web), sandboxing, compaction, permission plumbing | Anything | Only for a feature no harness supports, or margins that need it |

- Check Anthropic’s and OpenAI’s commercial terms on reselling API usage before option 1 ships.
- Any engine is just another adapter: approvals, permission modes and the Nok MCP tools already sit outside the agent, so nothing from V0–V3 is thrown away.

## Core model: profiles, workspaces, scopes

Everything in Nok hangs off five nested levels, and memory, skills and settings resolve from the most specific level up to Global, like CSS.

1. **Global** — rules that apply everywhere (“always use TypeScript strict”, “reply concisely”).
2. **Profile** — a context such as Work or Personal. Owns its workspaces, provider accounts to prefer, git identity (name, email, SSH key), and its own memory and skills. Switching profile is like switching Arc profiles.
3. **Workspace (space)** — a named group of repos that make up one system, e.g. “Storefront” = app + api + shared-types + infra. The unit of multi-repo context.
4. **Repo** — one git repository. Owns build, test and lint commands, its index, and repo memory. Repo skills live inside the repo (`.nok/skills/`) so a team shares them through git.
5. **Thread** — one task. Runs on one agent at a time, in your checkouts by default, or in worktrees of its own when its Worktree toggle is on.

| Scope | Memory file | Skills folder | Example rule |
| --- | --- | --- | --- |
| Global | `~/.nok/memory/GLOBAL.md` | `~/.nok/skills/` | Prefer pnpm; never commit .env |
| Profile | `~/.nok/profiles/<p>/MEMORY.md` | `~/.nok/profiles/<p>/skills/` | Work: conventional commits, Jira keys in branch names |
| Workspace | `~/.nok/profiles/<p>/workspaces/<w>/MEMORY.md` | `.../workspaces/<w>/skills/` | API is source of truth for types; regenerate client after schema change |
| Repo | `<repo>/.nok/MEMORY.md` (committed) | `<repo>/.nok/skills/` | Run `pnpm test:unit` before commit; migrations via Drizzle |
| User profile (about you) | `~/.nok/USER.md` | — | Senior TS dev; explain only non-obvious things |

Only the Global and Profile memory files are read today; the rest of this table is V2, and skills are V4.

Precedence on conflict: Repo > Workspace > Profile > Global. Each file is capped (8 KB) so it stays a sharp rule list, not a dump. The thread gets a frozen snapshot of all applicable files at start, as Hermes does, which keeps the provider’s prompt cache warm.

## System architecture

One local Node daemon does all the work; every UI (desktop, web, phone, CLI) is a thin client talking to it over a typed WebSocket protocol. This is T3 Code’s shape plus Hermes’s memory and skills plus a context engine neither has.

*Diagram: One local daemon does the work; every UI is a thin client (Kno architecture · clients, daemon, agents)*

Clients talk only to the daemon; the daemon drives the official agent CLIs and feeds them Nok’s context through MCP, so code goes straight from the machine to the provider.

### Daemon modules (`apps/daemon`, Node 22+, TypeScript)

| Module | Job | Built with | Status |
| --- | --- | --- | --- |
| API gateway | JSON-RPC over WebSocket for all clients; one access token per launch (per paired device in V3) | `ws`, zod contracts from `packages/contracts` | Built |
| Claude adapter | Runs Claude Code under the user’s own login, streams events | `claude -p`, with stream-json in and out | Built |
| Codex adapter | Talks to Codex’s official harness | `codex app-server` (JSON-RPC: threads, turns, items) | Built |
| ACP adapter | Antigravity and Grok Build; OpenCode and others next ([plan](plans/providers.md)). One process per session; a small profile holds what differs per agent | Agent Client Protocol (`agy acp`, `grok agent stdio`) | Antigravity built; Grok Build built, live check unfinished |
| Orchestrator | Threads, turns, agent switching, rewinding and forking; append-only event log, projections for the UI | Plain functions over SQLite events | Built |
| Prompt composer | Builds each thread’s context: a memory snapshot now, a skill index and workspace map later | `--append-system-prompt` (Claude), developer instructions (Codex), `--add-dir` for sibling repos | Built (memory) |
| Context engine | Indexes repos: symbols, file tree, ranked repo map, text search; file watcher for incremental updates | `@vscode/ripgrep` now; `web-tree-sitter` and `@parcel/watcher` in V2 | Text search and file tree built; rest V2 |
| Cross-repo linker | Links routes ↔ client calls, shared packages, env vars, DB schema ↔ models | Rules per framework (NestJS, Next.js, FastAPI first) | V4 |
| Nok MCP server | Exposes Nok to every agent: `nok_search` and `nok_repo_map`; later `nok_symbol`, `nok_memory`, `nok_session_search` (V2), `nok_skill_view`, `nok_impact` (V4) | MCP TypeScript SDK, localhost HTTP with a per-thread token | Two tools built |
| Git service | Optional worktree per thread per repo, diff, commit; push and PRs later | `git` CLI | Built (no push or PRs) |
| Permissions | Nok modes (Supervised, Auto-edit, Auto, Full access, and Plan as its own switch) mapped to each agent’s flags; always-allow rules; trusted repos | Claude `--permission-mode`, Codex approval policy + sandbox, ACP session modes | Built |
| Reviewer | After a thread, proposes memory and skill patches for you to approve | A cheap headless run on the user’s own provider | V4 |
| Storage | Events, threads, spaces, profiles; transcript search (FTS5) in V2 | SQLite (`better-sqlite3`) + Drizzle | Built (no search) |

### Rules that keep it simple

- **Adapters absorb the mess.** Each provider differs; the orchestrator only sees one normalised event type (message, tool call, diff, usage, done). Copied from T3 Code.
- **Nok never touches credentials.** It spawns the official CLI, which uses the user’s own login. Check each provider’s terms before shipping; never extract OAuth tokens to call APIs directly.
- **Context goes in through MCP and the prompt, never by patching the agent.** That works for any agent that supports MCP, which all the major ones do.
- **Files are the source of truth for memory and skills** (plain markdown, editable by hand, committable). SQLite holds everything else, except always-allow rules (`<repo>/.nok/settings.json`).
- **Keep the loop dumb.** Nok has no agent loop of its own. The V4 reviewer will be the only place Nok starts a model run by itself.

### Workbench panels

The app gets a panel area beside the thread for looking at what the agent touched. The rule: Nok *shows* and *runs* things but is not an editor; one-off edits open in the user’s own editor.

| Panel | What it does | Built with | Phase |
| --- | --- | --- | --- |
| Terminal | Real shell in the thread’s worktree; run dev servers, tests, git | `xterm.js` + `node-pty` in the daemon, streamed over the WebSocket | V1 |
| File viewer | Browse the worktree tree, read files with highlighting, jump from a diff or tool call to the file | `@pierre/diffs` read-only view (Shiki), our own tree | V1 |
| Image viewer | PNG, JPG, SVG, GIF; screenshots the agent produced or read | Plain `<img>` with zoom/pan | V1 |
| Document viewer | Rendered Markdown, PDF | `react-markdown` + `pdf.js` | V2 |
| Built-in browser | Preview the app the agent is building (localhost), with back, forward and reload | Electron `WebContentsView` | V1 |
| Agent-driven browser | Let the agent click through and screenshot the app to check its work | `nok_browser_*` tools on Nok’s MCP server | V1 |
| Commits | A repo’s history as a graph: the branch, its upstream and the main one, or every branch; a commit opens to its message and files | `git log`, lanes laid out in the web app | V1 |
| Pull requests | List a project’s pull requests, or all projects’, filtered by state, search or thread; a thread’s own also show on its sidebar row | GitHub’s own CLI, `gh`, on the user’s sign-in | V1 |
| Open in editor | Hand any file to VS Code / Cursor / Zed at the right line | `code -g file:line` and equivalents | V1 |

On the phone, the terminal and viewers are read-only views; the built-in browser is desktop only.

### Layout and first run

Nok uses the familiar three-pane layout, but the right pane stays closed until there is something to show, so a new user sees only a sidebar and a chat box.

*Diagram: Three panes: spaces left, the thread in the middle, the workbench right (Nok window layout · sidebar, thread, workbench)*

The sidebar has a page per profile, swiped with two fingers (on a Mac, a small native addon, `apps/desktop/src/native/fingers.m`, says when fingers touch and lift; elsewhere the scroll speed is the clue) or picked from the name at the top, and lists spaces and their threads; the thread holds the conversation, plan, tool calls and approvals; the workbench opens by itself on the first diff.

**Panes**

- **Sidebar (left):** a page per profile (swipe, dots, or the menu at the top); projects and spaces, each with its threads; “Open folder” (⌘O), or drop a folder on it. Bottom: Search (⌘K), Settings. Collapses with ⌘B.
- **Thread (centre):** messages, the agent’s plan, one “Working / Worked for” row per turn with its latest step beside it and all of them inside, a changed-files card, approval cards, and the composer. Under the composer: repo, agent with its model and effort, permission mode, and the Plan and worktree toggles. `@` names files; images can be attached.
- **Workbench (right):** closable tabs, kept per thread: Changes, Files, each open file, each terminal, a Browser, Commits, and Pull requests. Closed at first; opens to Changes on the first diff; toggles with ⌘L, and the terminal alone with ⌘J; can expand over the thread. Tabs, open panes and unsent text survive a restart.

**First run (a short welcome, no tour)**

1. A full-window welcome of five pages, each of which can be skipped. The first checks which agents are installed and shows a command for anything missing or signed out, to run in a terminal over the app or to copy. With no agent at all it says so, and so does the start screen.
2. The next three pick a theme, a layout and the mode new threads start in. The last lists the agents’ recent sessions from every project; picking one opens its project and carries it on. Skills are copied in Settings > Agents.
3. Otherwise the user opens a folder and lands in a new thread with the composer focused. A project is a space with that one folder; it needn’t be a git repo, but changes, commits and worktrees do.
4. ⌘K works everywhere: switch space, thread or repo, change agent or mode, run any command.

### Tools and permissions

The agents bring their own tools; Nok adds context tools and is the place where every permission decision is shown and made.

- **Agent tools:** Claude Code and Codex already read files, edit, run shell commands, search the web and run background commands. Nok does not rebuild these; it renders each call as a row.
- **Nok tools:** the Nok MCP server adds search and a repo map. They are read-only or Nok-scoped, so they run without prompts.
- **Approvals:** when an agent wants an action that needs permission, the request comes through the agent’s own approval channel (Claude’s permission hook, Codex app-server approval requests). Nok shows it as a card in the thread (and, from V3, on the phone): Approve, Decline, or, from its menu, allow for the session or the repo, or stop the agent. Typing a reply while it waits declines and says what to do instead. Claude gets those words with the no; Codex gets them as a steer of the running turn, ACP agents as the next message of the same turn.
- **Allowed for the session:** kept in memory per thread and shared with its sub-threads, until Nok quits. It covers only the same kind of thing: a command’s family (`pnpm test …`), edits inside the thread’s folders but not hidden files, one site, or one tool of an MCP server (`permissions/session.ts`).
- **Questions:** Claude’s `AskUserQuestion`, Codex’s `requestUserInput` and Antigravity’s choices show as a card with options and a field for your own answer. Codex usually ends its turn on its questions instead (a message with `questions`), and the answer goes as the next message. Secret answers never reach the event log. Grok has no way to ask.
- **Modes (composer chip or ⌘⇧A, per thread):** Supervised (ask before edits and commands; Codex also runs in a read-only sandbox), Auto-edit (edits go through, commands ask), Auto (nothing asks; the agent’s own safety check, Claude’s auto mode or Codex’s reviewer, stops risky actions), Full access (nothing asks; only when every repo in the space is trusted). Each maps to the agent’s own flags. New threads start in Auto; the welcome asks, and Settings > Permissions changes it, for everything or for one space.
- **Plan:** a separate switch. The agent only reads and proposes; approving the plan turns the switch off and goes on in the thread’s mode.
- **Always-allow rules:** “always allow `pnpm test` in this repo” is saved in the repo’s `.nok/settings.json`, so the same command never asks twice.
- **Background jobs:** dev servers and watchers the agent starts appear in the Terminal tab, each as its own tab with live output. Each also has a row above the composer, with Stop. They go on between messages: the turn ends when the agent answers. Claude Code only runs them while it’s open, so Nok keeps that process and sends it the next message; when a job ends by itself, Claude starts a turn of its own to report on it. Closing a job’s tab or deleting its thread stops it, and so does quitting Nok. The user’s own shell is a separate tab in the same worktree.
- **The user’s terminals:** an agent can list and read its thread’s terminals and type in its shells. Reading a shell asks once per thread; typing asks every time and shows the exact text.
- **The browser:** one page per thread, seen by the user and used by the agent (open, read, click, fill in, screenshot). Pages on this computer are free to use; each other site asks once per thread. It has its own storage, apart from the user’s browser, and gives pages no camera, location, notifications or downloads. Nok’s own page can’t be opened in it.
- **Who asks:** the CLIs let Nok’s tools through, and the tools ask through Nok (`apps/daemon/src/tools`), so every agent behaves the same. Plan mode refuses typing and clicking; Full access doesn’t ask.
- **How a browser command travels:** the tool → daemon → `browser_command` push → the desktop app’s page → Electron, and back as `browser.finish`. With no desktop app open, the agent is told so.

## Remote sessions and the phone app (V3, V5)

The phone never runs agents; it is just another client of the daemon on your computer, so the only problem to solve is how the phone reaches that daemon. Build it in three stages, each reusing the last.

1. **Same Wi-Fi (V3).** The daemon, which listens only on localhost until then, listens on your LAN IP. The desktop app shows a QR code holding the address plus a one-time pairing secret. The phone scans it, gets a long-lived device token, and connects over WebSocket. Every request is checked against the token; unpaired devices get nothing.
2. **Tailscale (V3, zero code).** If both devices are on Tailscale, the same pairing works from anywhere using the Tailscale IP. Document it as the power-user path; T3 Code offers the same.
3. **Nok Relay (V5).** For everyone else: the daemon opens an *outbound* WebSocket to `relay.nok.<domain>`, so no ports are opened at home. The phone connects to the relay too, and the relay pipes messages between the two by device ID. Messages are end-to-end encrypted with keys exchanged in the QR pairing, so the relay only sees ciphertext. The relay also sends push notifications (“thread needs approval”, “thread done”) via Expo push.

**Phone app (`apps/mobile`, Expo + React Native):** thread list, live transcript, approve or deny tool calls, send a follow-up, view diffs, start a new thread on a workspace. It shares the protocol and client state (`packages/contracts`, `packages/client-runtime`) with the web UI, so most logic is written once.

**What you will learn building it:** WebSocket auth and reconnection, QR pairing, an outbound tunnel, E2E encryption with libsodium (`crypto_box`), and push notifications. Build stage 1 first; stage 3 is a few hundred lines once stage 1 works.

## Deployment: what runs where

Almost all of Nok runs on the user’s machine; the cloud holds only accounts, the relay, downloads and websites, and user code never passes through it. None of the cloud pieces exist yet. Each starts small and is the same piece that later carries shared threads and teams.

| Piece | Runs on | Phase | Grows into later |
| --- | --- | --- | --- |
| Daemon + desktop app | User’s machine (Electron bundles the daemon) | V1, built | Same |
| Desktop releases + auto-update | GitHub Releases + `electron-updater` | V3 | Same; add a staged-rollout channel |
| Website | Astro, built to static files; Vercel (not deployed yet) | Built ahead of V3 | Docs join it as pages, with Starlight |
| Nok Design docs + registry (after V2) | Next.js on Vercel (`ui.nok.<domain>`) | After V2 | Public component site |
| `@nok/ui` package | npm | After V2 | Same |
| Mobile app | Expo EAS Build → Play Store / App Store, EAS Update for OTA fixes | V3 | Same |
| Accounts (only needed for the relay) | Auth service: Better Auth inside the relay app, or Clerk | V5 | Team accounts, billing |
| Database | Postgres on Neon: users, devices, pairings, push tokens | V5 | Shared threads, team skills, billing |
| Relay | Node WebSocket service on Fly.io (always-on, close to users; pick the Mumbai or Singapore region first) | V5 | Shared-thread sync service |
| Crash and error reporting | Sentry, opt-in | V3 | Same |
| Product analytics | PostHog, opt-in, no code or prompts ever sent | V3 | Same |

**Why this layout avoids rework:** the relay already authenticates devices, routes messages between a user’s clients and stores device records in Postgres. Shared threads later means adding a `threads` table and letting the daemon upload a thread *when the user chooses to share it*. Nothing built so far assumes the cloud exists, so the cloud can be added without touching the daemon’s core.

## Monorepo layout and tooling

The public monorepo, `nok`, managed with pnpm workspaces + Turborepo; apps depend on packages, never the other way round.

```
nok/
├─ apps/
│  ├─ daemon/         # adapters, orchestrator, MCP server, storage, the `nok` command
│  ├─ desktop/        # Electron shell; bundles the daemon and the web build
│  ├─ site/           # the public website: Astro, static, no React
│  └─ web/            # React + Vite UI, used in the browser and by desktop
├─ packages/
│  ├─ contracts/      # zod schemas: RPC methods, events, settings
│  ├─ client-runtime/ # connection and state, shared by every client
│  ├─ ui/             # @nok/ui components
│  └─ tokens/         # @nok/tokens: colours, type, spacing
├─ docs/              # this file, the design rules, finished plans
└─ CLAUDE.md          # AGENTS.md links to it
```

Later: `apps/mobile` (V3), `apps/ui-docs` (after V2), `packages/skills-spec` (V4), `evals/` (V2).

| Concern | Choice |
| --- | --- |
| Package manager | pnpm |
| Task runner and cache | Turborepo |
| Versioning and npm publish | None yet. Changesets once `@nok/ui` and `@nok/tokens` go public |
| Language | TypeScript strict everywhere |
| Validation and contracts | zod |
| Lint and format | Biome, plus `scripts/check-styles.mjs` for raw colours and sizes |
| Tests | Vitest; a fake provider adapter that replays recorded event streams, so tests never spend quota |
| CI | GitHub Actions: typecheck, lint, tests on every PR; a weekly check against the latest agent CLIs. A signing and release workflow comes in V3 |
| Licensing | `@nok/ui`, tokens and the app MIT (a `LICENSE` file is still missing); relay, sync and billing live in the private nok-cloud repo |

## Design system

Nok’s design lives in two internal workspace packages that nothing outside the app depends on yet: `@nok/tokens` (the design language) and `@nok/ui` (components built on shadcn/ui), and only components Nok actually uses get added.

**Layers**

1. **Tokens** (`packages/tokens`): colours for light and dark, type scale, spacing, radius, motion durations. Written once as TS, exported as CSS variables + a Tailwind v4 theme for web, and a plain object for React Native. This is what keeps desktop and phone looking like one product.
2. **Primitives** (`packages/ui`): shadcn/ui components on Base UI copied in and restyled with Nok tokens (Button, Input, Dialog, Tabs, Command palette, Tooltip, Resizable panels).
3. **Nok components** (`packages/ui`): the parts that make Nok feel like Nok — rows, notices, ask cards, work rows, meters, side panes and more. The full list is in `docs/design/README.md`. Screens that need app state, such as the transcript, live in `apps/web`.
4. **Mobile**: reuses tokens, not components; React Native gets its own small set built from the same tokens.

**Publishing (later, as Nok Design, after V2):** Storybook or the `ui-docs` site shows every component; the same site serves a shadcn registry so anyone can run `npx shadcn add https://ui.nok.<domain>/r/diff-viewer.json`; npm gets `@nok/ui` for people who prefer a package. Changesets versions both.

**Rule:** the app never styles anything ad hoc. A new look means a new token or a new component in `packages/ui`, which keeps the library honest and reusable.

### Design opinions

Nok follows no outside design system; it follows five opinions taken from Linear, Raycast, Arc and Zed, encoded as tokens.

1. **Calm by default.** Black, white and greys, flat. Colour appears only where it carries meaning: green and red in diffs, red for errors, and three tints for what the agent did (editing, running, looking).
2. **Quiet until needed.** Panels, tool-call details and the workbench stay hidden until there is something to show.
3. **Keyboard first.** Every action is in ⌘K; most have a shortcut; the mouse is optional.
4. **Fast is a feature.** Instant feedback, optimistic UI, no spinner under 300 ms, no layout shift while text streams.
5. **Dense but breathable.** Compact like a pro tool, with consistent spacing so it never feels cramped.

### Tokens

Values live in `packages/tokens/src`; what each is for is in `docs/design/README.md`. Themes follow the system, designed dark-first. There is no brand accent colour, though a theme may colour its solid buttons.

### Interaction and voice

- Design every state: empty, loading, streaming, error, offline.
- Visible focus rings; WCAG AA contrast.
- Confirm only what can’t be undone.
- Long threads should scroll at 60 fps. The transcript isn’t virtualised yet.
- Copy: sentence case, short, plain, no exclamation marks. Example: “Claude isn’t logged in. Run `claude auth login`, then retry.”
- Approvals get a subtle sound and a card; nothing decorative.

### UI libraries

The base is shadcn/ui on Base UI, the same choice T3 Code made.

| Need | Library | Note |
| --- | --- | --- |
| Headless behaviour and accessibility | Base UI (`@base-ui/react`) | shadcn’s default base since July 2026; built by the Radix authors |
| Styled components | shadcn/ui, copied into `packages/ui` | Owned code; becomes Nok Design later |
| Styling | Tailwind v4, `class-variance-authority`, `tailwind-merge` |  |
| Icons | `lucide-react` |  |
| Diffs and file view | `@pierre/diffs` | The file tree is our own |
| Markdown | `react-markdown` |  |
| Terminal | `xterm.js` + `node-pty` |  |

Add primitives with `pnpm dlx shadcn@latest add <name>` from `packages/ui`, then restyle them with tokens. The phone app shares tokens only; these web components do not run in React Native.

## Skills 101

A skill is a folder with a `SKILL.md`: a short description that is always visible to the agent, and instructions it reads only when the description matches the task. Nok will use the open Agent Skills format that Claude Code already reads. Today Nok only copies skills into `~/.nok/skills`; agents get them in V4.

**Memory vs skill:** memory = short rules that always apply (“use pnpm”). Skill = a procedure for a kind of task (“how to add a DB migration”). If it has steps, it is a skill.

**Anatomy**

```markdown
---
name: add-db-migration
description: Use when adding or changing a database table or column in the api repo. Covers Drizzle schema edit, migration generation, and client type regeneration.
---

# Add a DB migration

## When to use
Any change to tables, columns, indexes or enums in apps/api.

## Procedure
1. Edit the schema in `apps/api/src/db/schema.ts`.
2. Run `pnpm --filter api db:generate` and read the generated SQL.
3. Run `pnpm --filter api db:migrate` against the local database.
4. Regenerate shared types: `pnpm --filter shared-types build`.
5. Update affected queries; run `pnpm test`.

## Pitfalls
- Renaming a column drops data unless the SQL uses RENAME; check the file.
- Never edit an already-applied migration; add a new one.

## Verification
Migration applies cleanly on a fresh database and all tests pass.
```

**Writing good ones**

- The **description** is the trigger: say *when* to use it, with the words a task would contain. A vague description means the skill never loads.
- Keep `SKILL.md` under \~500 lines; put long reference material in `references/*.md` and scripts in `scripts/`, linked from the body, so they load only when needed.
- Write pitfalls as general rules, not stories of one incident.
- End with how to verify, so the agent can check its own work.

## Build phases: V0 to V5

Nok ships in six phases; each ends with something you use daily, and nothing in a later phase requires rewriting an earlier one. Times assume 15–20 hours a week alongside a full-time job, with Claude Code doing most of the typing.

1. **V0 — Thin slice. Done, `v0.1.0`.** Monorepo + daemon + web UI (browser, no Electron yet). Claude Code adapter with streaming transcript, tool-call cards, approve/deny. Optional worktree per thread, diff view, commit. A workspace of several repos passed via `--add-dir`. One global memory file added to the prompt. Basic Nok MCP server: `nok_search` (ripgrep) and `nok_repo_map` (file tree). *Exit:* you fix a real bug across two repos from Nok. *Gate:* provider terms checked before going further.
2. **V1 — Real app. Built, `v0.2.0`.** Codex adapter via `codex app-server`, agent switching mid-thread. Electron desktop app. Profiles + Arc-style workspace sidebar. Permission modes. Workbench panels: terminal, file viewer, image viewer, open in editor. First-run onboarding that detects `claude` and `codex` logins and imports existing CLAUDE.md / AGENTS.md, skills and recent sessions from \~/.claude and \~/.codex. nok export / import for backups. `@nok/tokens` + first `@nok/ui` components; design language decided. *Exit:* Nok replaces your terminal for daily agent work.
3. **V2 — Context and memory (3–4 weeks).** Tree-sitter index, ranked repo map, file watcher, full Nok MCP tools. Scoped memory files (global, profile, workspace, repo, user) with frozen snapshots, `nok_memory` tool, memory editor. FTS5 session search across agents. Markdown and PDF viewer. *Exit:* agents in Nok make fewer wrong guesses about your codebase than the same agents in a terminal.
4. **V3 — Phone + first release (3–4 weeks).** Expo app over LAN and Tailscale with QR pairing: thread list, live transcript, approvals, diffs. Code signing, auto-update, Sentry, landing page. *Exit:* public beta on macOS (Linux if easy), 10 outside users.
5. **V4 — Skills and cross-repo (4–6 weeks).** Skills for agents, with progressive disclosure at every scope, slash commands, post-thread reviewer that proposes memory and skill patches. Cross-repo linker (routes ↔ client calls, shared types) and `nok_impact`. ACP agents, more `nok` commands, Windows. *Exit:* Nok learns from use and catches cross-repo breakage.
6. **V5 — Cloud (6+ weeks).** Nok Relay with accounts, E2E encryption and push notifications. Skill curator, agent router, parallel runs. Nok Pro (relay, push, encrypted sync) and Nok credits, built in the private nok-cloud repo; groundwork for Teams and shared threads. *Exit:* phone works from anywhere; first paying users.

Rough total: V0–V3 (the MVP) in about 3–4 months; V5 at about 7–9 months.

## Evals and ops

Nok’s evals measure one thing: whether Nok’s context, memory and skills make Claude Code and Codex succeed more often, in fewer turns and tokens, than the same agent without Nok. Ops keep the local app and the later relay reliable, with the agent CLIs’ own updates as the biggest outage risk.

### Evals

| Eval | What it checks | Phase |
| --- | --- | --- |
| Adapter replay tests | Recorded Claude and Codex event streams replayed through each adapter: correct events, approvals, interrupts, errors. Run in CI at no model cost. | V0 |
| Task suite, with vs without Nok | 20–50 real tasks on real repos (bug fix, field added across api and web, cross-repo rename), each run with plain Claude Code and with Nok. Tracks pass rate (tests green), turns, tokens, time. The core metric. | V2 |
| Context retrieval | For each task the relevant files are known; checks that `nok_search` and the repo map rank them near the top. Deterministic, no model. | V2 |
| Cross-repo impact | Seeded changes with known breakage; checks that `nok_impact` finds every affected file in the other repos. | V4 |
| Memory and skill reviewer | Past transcripts in; checks proposed memory lines are true, short and non-duplicate, and proposed skills reusable. Human spot checks plus an LLM grader. | V4 |

Evals live in an `evals/` package: one folder per task (repo snapshot, prompt, test command), results as JSON so runs compare. Paid suites run by hand or nightly, never on every push.

### Ops

| Area | Practice | Phase |
| --- | --- | --- |
| CI | Typecheck, lint, unit tests and adapter replay tests on every PR | V0 |
| CLI update watch | Scheduled CI job installs the latest `claude` and `codex` and runs the replay tests, so upstream changes are caught before users hit them | V1 |
| Releases | Tag-driven workflow that signs, notarises and publishes desktop builds; stable and beta channels; staged rollout and rollback | V3 |
| Crash and error reporting | Sentry in the desktop app and daemon, opt-in, with paths and code stripped | V3 |
| Local logs and health | Structured, rotated logs in `~/.nok/logs`; a “Copy debug info” button; agent sign-in in Settings | V1 |
| Product analytics | PostHog, opt-in, events only (threads started and finished, approvals, agent switches), never code or prompts | V3 |
| Relay operations | Uptime monitoring and alerts, a dashboard of connected devices, latency and error rate, and a one-page incident runbook (check, restart, roll back) | V5 |

## Screens still to design

| Screen or state | What it covers | Phase |
| --- | --- | --- |
| Memory and Skills settings | See, edit and forget what Nok remembers; turn skills on and off | V2, V4 |
| Narrow window | When the sidebar and workbench collapse | V2 |
| Phone app | Pairing by QR, a list of sessions, approving from the lock screen | V3 |
| Menu bar or tray | Running threads and approvals without opening the window | V3+ |

Brand files still to make: Windows `.ico`, and a social preview for GitHub (1280×640).

## Gaps to close before launch

The biggest open risk is provider terms. Both were checked for personal use (below); ask both companies before shipping to other people.

| Gap | Why it matters | What to do |
| --- | --- | --- |
| Provider terms of service | Anthropic and OpenAI decide whether third-party apps may drive their CLIs on consumer subscriptions; rules have changed before | Read current terms for Claude Code and Codex; only spawn official CLIs; never handle tokens; keep an API-key mode as fallback |
| Security | Nok runs code and reads repos; a malicious README can prompt-inject the agent | New threads start in Auto, where the agent’s own safety check stops risky actions; Full access needs trusted folders, scope MCP tokens per thread, redact `.env` values from context, ask for trust before loading a repo’s skills (Full access already needs a trusted repo) |
| Code signing | Unsigned apps get blocked or scary warnings | Apple Developer Program (US$99/year) for notarisation; a Windows signing certificate or Azure Trusted Signing |
| Windows support | Worktrees, PTYs and path handling break differently on Windows | macOS first, Linux if easy, Windows in V4, and say so |
| Name and domain | “Nok” overlaps with NOK (Norwegian krone, Nokia’s ticker) and Nok Air; no dev tool found by that name so far | Check trademark, npm scope `@nok`, GitHub org, domain before branding work |
| Licence file | The repo says MIT but has no `LICENSE` file | Add one before the repo or a package is shared |
| Telemetry and privacy policy | Needed for app stores and trust | Opt-in only; a privacy page that says code never leaves the machine |

### Provider terms check (V0 gate)

Checked on 20 December 2026 against [Claude Code legal and compliance](https://code.claude.com/docs/en/legal-and-compliance) and [Use the Claude Agent SDK with your Claude plan](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan) (updated 30 October 2026). This is a reading of the pages, not legal advice.

- **Personal use is allowed.** The legal page doesn't stop "an end user from signing in to the unmodified Claude Code binary with their own Claude subscription". The support page says `claude -p` and the Agent SDK still draw from the plan's limits (the planned split into a separate pool was paused on 15 June 2026).
- **Nok's design fits the product conditions.** It runs the binary as published, never collects, stores or intermediates credentials (sign-in goes through Claude Code's own flow), and each user signs in with their own plan. Nok doesn't pay for, resell or route usage on anyone's behalf.
- **Before distributing Nok to others (V1 and later):** the legal page says running Claude Code in your products "requires agreeing to our Commercial Terms of Service", and third-party apps may not "route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users". Whether a local app that spawns each user's own CLI counts as either isn't spelled out. Accept the Commercial Terms, or ask Anthropic, before shipping to other people. Keep the "API key" sign-in path the CLI offers, and never name Nok after Claude Code or Anthropic.

### Codex terms check (V1)

Checked on 20 December 2026 against OpenAI's [App Server](https://developers.openai.com/codex/app-server) and [Authentication](https://developers.openai.com/codex/auth) pages and [Unlocking the Codex harness](https://openai.com/index/unlocking-the-codex-harness) (4 February 2026). This is a reading of the pages, not legal advice.

- The App Server page says app-server authentication "has never been permitted for commercial or hosted services". Local or open-source apps that use it may continue, but OpenAI recommends moving to Sign in with ChatGPT (a client ID from `developers.openai.com/siwc`, with a partner waitlist for commercial use).
- Nok in V1 is local, open source and used on the user's own plan, which fits. Nok never reads `~/.codex/auth.json` or any token; sign-in stays inside Codex.
- **Before Nok Pro, credits or any commercial release:** get a Sign in with ChatGPT client ID or ask OpenAI. Keep the API-key sign-in path.
