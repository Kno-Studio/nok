# Nok

Nok is a local-first desktop coding agent that runs on the user's own Claude Code and Codex subscriptions. It adds multi-repo context, layered memory and skills, and a phone app for remote sessions. Nok has no model loop of its own: it drives the official agent CLIs and feeds them context through MCP.

Read `docs/architecture.md` before any structural change. It is the source of truth for decisions, scope and phases.

## Current phase: V1 (real app)
Plan and order: `docs/plans/v1.md`. Build only this:
- Web UI redo on `@nok/tokens` + `@nok/ui`; shared `@nok/client-runtime`
- Electron desktop app (`apps/desktop`) that starts the daemon itself
- Codex adapter via `codex app-server`; switching agents mid-thread
- Profiles and the Arc-style sidebar
- Permission modes (Plan, Supervised, Auto-edit, Full access) and always-allow rules
- Workbench panels: terminal (xterm.js + node-pty), file viewer (CodeMirror 6 + Shiki), image viewer, open in editor
- First-run onboarding: detect `claude` / `codex`, import CLAUDE.md / AGENTS.md, skills, recent sessions
- `nok export` / `nok import`; notifications; ⌘K palette and ⌘/ shortcut sheet

Not in V1: mobile, relay, cloud, code signing, auto-update, ACP agents. Don't add them.

## Styling
- The app never styles ad hoc: a new look is a token in `packages/tokens` or a component in `packages/ui`.
- Primitives come from the shadcn CLI (run in `packages/ui`), then get restyled with tokens.

## Stack
- TypeScript strict everywhere, Node 22+
- zod for all contracts (`packages/contracts`); clients and daemon share them
- React + Vite + shadcn/ui + Tailwind v4 for the web UI
- SQLite (better-sqlite3) + Drizzle for storage
- Vitest for tests; a fake provider adapter replays recorded event streams, so tests never call real agents

## Commands
- `pnpm install`
- `pnpm dev`: daemon + web
- `pnpm dev:try`: the same on http://localhost:5191 with its own data in `~/.nok-try`; delete that folder to start over
- `pnpm nok export <file>` / `pnpm nok import <file>`: back up and restore `~/.nok`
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
- Commit messages: `type(scope): summary`. Types: feat, fix, refactor, perf, test, docs, style, build, ci, chore, revert. Scopes: daemon, web, desktop, contracts, client-runtime, ui, tokens, adapter-claude, adapter-codex, orchestrator, mcp, memory, design, deps, repo.
