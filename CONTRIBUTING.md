# Contributing to Nok

## Branches

| Branch | Purpose | Takes merges from |
|---|---|---|
| `main` | Stable. Every commit here is releasable. | `staging` (releases), `hotfix/*` |
| `staging` | Integration. Work lands here first and gets tested together. | work branches, `hotfix/*` (back-merge) |
| `feat/<scope>-<topic>` | A new feature, e.g. `feat/daemon-approvals` | branched from `staging` |
| `fix/<scope>-<topic>` | A bug fix, e.g. `fix/web-scroll-pin` | branched from `staging` |
| `chore/…`, `refactor/…`, `docs/…`, `test/…` | Everything else, same pattern | branched from `staging` |
| `hotfix/<topic>` | An urgent fix for `main` | branched from `main`, merged into `main` **and** `staging` |

Flow:

1. Branch from an up-to-date `staging`: `git switch staging && git pull && git switch -c feat/web-markdown`.
2. Commit in small steps using the message format below.
3. Open a PR into `staging`. Typecheck, tests and lint must pass. Merge with a merge commit, never a squash, so every commit stays in the history. Keep each commit to one change, with a message in the format below.
4. Release: open a PR from `staging` into `main` and merge it with a merge commit too.
5. Delete work branches once merged. Never push directly to `main` or `staging`, and never force-push them.

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org/) with a scope:

```
<type>(<scope>): <summary>

<optional body: what and why, wrapped at 72>

<optional footer: BREAKING CHANGE: …, Refs #12>
```

**Types**

| Type | Use for |
|---|---|
| `feat` | A new user-facing capability |
| `fix` | A bug fix |
| `refactor` | A code change that neither fixes nor adds behaviour |
| `perf` | A performance improvement |
| `test` | Adding or fixing tests only |
| `docs` | Documentation only |
| `style` | Formatting only, no code change |
| `build` | Build system, dependencies, tooling (pnpm, turbo, vite, tsconfig) |
| `ci` | CI configuration |
| `chore` | Maintenance that fits nowhere else |
| `revert` | Reverting an earlier commit |

**Scopes:** `daemon`, `web`, `desktop`, `site`, `contracts`, `client-runtime`, `ui`, `tokens`, `adapter-claude`, `adapter-codex`, `orchestrator`, `mcp`, `memory`, `design`, `deps`, `repo` (root config). Pick the narrowest one that fits. Leave the scope out only for changes that span the whole repo.

**Summary line:** imperative mood ("add", not "added"), lowercase, no full stop, 72 characters at most.

**Breaking changes:** add `!` after the scope (`feat(contracts)!: rename thread.start`) and a `BREAKING CHANGE:` footer.

Examples:

```
feat(daemon): add approval bar via permission prompt tool
fix(web): keep transcript pinned to bottom while streaming
build(deps): bump vite to 8.4.5
docs(repo): add branching and commit conventions
refactor(adapter-claude): split normaliser by message type
```

## Git hooks

`pnpm install` points git at `.githooks/` (via the `prepare` script). Two hooks run locally:

- **commit-msg** rejects messages that don't match `type(scope): summary`, or whose summary is over 72 characters. Merge, revert and `fixup!` commits pass.
- **pre-push** refuses pushes straight to `main` or `staging`.

GitHub doesn't enforce branch protection on this plan, so these hooks are the guard. `--no-verify` skips them; keep that for real emergencies.

If you cloned before the hooks existed, run `pnpm install` once (or `git config core.hooksPath .githooks`).

## Before you push

```bash
pnpm typecheck && pnpm test && pnpm lint
```
