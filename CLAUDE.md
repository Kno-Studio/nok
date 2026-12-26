# Nok

Nok is a local-first desktop coding agent that runs on the user's own Claude Code, Codex, Antigravity and Grok Build subscriptions, with multi-repo spaces, profiles and layered memory. It has no model loop of its own: it drives the official agent CLIs and feeds them context through MCP.

V0 and V1 are built. Don't start later phases (memory editor, phone app, relay, cloud, signing, auto-update, ACP agents) unless asked. `docs/architecture.md` has the decisions and phases; `docs/design/README.md` has the UI rules. Where a doc and the code disagree, trust the code and fix the doc.

## Commands
- `pnpm install`: Node 22+
- `pnpm dev`: everything: the daemon, the web app on http://localhost:5173 and the desktop app, sharing one daemon and your real data in `~/.nok`
- `pnpm dev:try`: the same on http://localhost:5191 with its own data in `~/.nok-try`; use it for testing, and delete that folder to start over
- `pnpm dev:site`: the public website on http://localhost:4321
- `pnpm typecheck`, `pnpm test`, `pnpm lint` (`pnpm format` fixes formatting)
- `pnpm nok export <file>` / `pnpm nok import <file>`: back up and restore `~/.nok`

Never run two daemons on the same data folder: they don't see each other's threads and can clash when saving.

## Layout
- `apps/daemon` (Node: adapters, orchestrator, SQLite with Drizzle), `apps/web` (React, Vite), `apps/desktop` (Electron), `apps/site` (public website: Astro, static)
- `packages/contracts` (zod schemas shared by clients and daemon), `client-runtime` (connection and state), `ui`, `tokens`

## Rules
- Apps depend on packages, never the other way round.
- Provider-specific logic stays inside its adapter; the orchestrator sees only normalised events.
- Never read, store or log provider credentials. Only spawn the official CLIs.
- User data lives in `~/.nok/` (`NOK_HOME` moves it); repo-level config in `<repo>/.nok/`.
- TypeScript strict. Small, focused files; plain functions over classes; comments only for a non-obvious why.
- The app never styles ad hoc: a new look is a token in `packages/tokens` or a component in `packages/ui`. Primitives come from the shadcn CLI (run in `packages/ui`), then get restyled with tokens.
- Tests never call real agents: a fake adapter replays recorded event streams.
- Before a large change, propose a plan and wait for approval.
- After changes: run typecheck, lint and tests, then summarise what changed.

## Git
Full conventions in `CONTRIBUTING.md`.
- Branch from `staging` as `feat/<scope>-<topic>`, `fix/…`, `chore/…`. PRs go into `staging`, merged with a merge commit, never a squash. `staging` merges into `main` for releases.
- Never commit or push directly to `main` or `staging`; never force-push them.
- Commit messages: `type(scope): summary`, 72 characters at most.
