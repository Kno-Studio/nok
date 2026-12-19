# Nok

Nok is a local-first desktop coding agent that runs on the user's own Claude Code and Codex subscriptions. It adds multi-repo context, layered memory and skills, and a phone app for remote sessions. Nok has no model loop of its own: it drives the official agent CLIs and feeds them context through MCP.

Read `docs/architecture.md` before any structural change. It is the source of truth for decisions, scope and phases.

## Current phase: V0 (thin slice)
Build only this:
- pnpm + Turborepo monorepo: `apps/daemon`, `apps/web`, `packages/contracts`
- Daemon: Node WebSocket server, Claude Code adapter (`claude -p --output-format stream-json`)
- Web UI: thread view, streaming transcript, tool-call cards, Allow/Deny approval bar
- Git worktree per thread, diff view, commit
- Workspace = list of repo paths, passed with `--add-dir`
- `~/.nok/memory/GLOBAL.md` added via `--append-system-prompt`
- Tiny Nok MCP server: `nok_search` (ripgrep), `nok_repo_map` (file tree)

Not in V0: Electron, Codex, profiles, mobile, design system, cloud. Don't add them.

## Stack
- TypeScript strict everywhere, Node 22+
- zod for all contracts (`packages/contracts`); clients and daemon share them
- React + Vite + shadcn/ui + Tailwind v4 for the web UI
- SQLite (better-sqlite3) + Drizzle for storage
- Vitest for tests; a fake provider adapter replays recorded event streams, so tests never call real agents

## Commands
- `pnpm install`
- `pnpm dev`: daemon + web
- `pnpm test`
- `pnpm typecheck`
- `pnpm lint`

## Rules
- Apps depend on packages, never the other way round.
- Provider-specific logic stays inside its adapter; the orchestrator sees only normalised events.
- Never read, store or log provider credentials. Only spawn the official CLIs.
- User data lives in `~/.nok/`; repo-level config in `<repo>/.nok/`.
- Keep files small and focused. Prefer plain functions over classes.
- Before a large change, propose a plan and wait for approval.
- After changes: run typecheck and tests, then summarise what changed.

## Git
Full conventions in `CONTRIBUTING.md`.
- Branch from `staging` as `feat/<scope>-<topic>`, `fix/…`, `chore/…` etc. PRs go into `staging`; `staging` merges into `main` for releases. `hotfix/*` branches from `main` and merges into both.
- Never commit or push directly to `main` or `staging`; never force-push them.
- Commit messages: `type(scope): summary`. Types: feat, fix, refactor, perf, test, docs, style, build, ci, chore, revert. Scopes: daemon, web, contracts, adapter-claude, orchestrator, mcp, memory, design, deps, repo.
