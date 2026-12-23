# V0 finish plan

> **Finished; kept as a record.** V0 is released as `v0.1.0`. Don't take rules or commands from this file.

V0 exit test (from `docs/architecture.md`): **fix a real bug across two repos from Nok.**
V0 gate: provider terms checked before going further.

## Where V0 stands

| V0 item | State |
| --- | --- |
| Monorepo: daemon, web, contracts | Done |
| Daemon WebSocket server, Claude Code adapter | Done |
| Thread view, streaming transcript, tool rows, Allow / Deny | Done |
| Nok MCP server: `nok_search`, `nok_repo_map` | Done |
| Git worktree per thread, diff view, commit | Done (M3): optional worktree per thread, Changes tab, commit |
| Workspace = list of repo paths, passed with `--add-dir` | Done (M2) |
| `~/.nok/memory/GLOBAL.md` via `--append-system-prompt` | Done (M1) |
| SQLite + Drizzle storage | Done (M1) |
| CI: typecheck, lint, tests, replay tests on every PR | Done (M1) |
| Designs listed as V0: Setup, Add space, thread states, usage limit, plan, dark mode | Done (M4–M6) |
| Exit test, provider terms check, release | Done (M7) |

## What the UI shows that isn't real yet

Nothing, as of M6: demo data, the do-nothing Search and Settings, the chip chevrons and the dead paperclip are gone, and loading and paused states exist.

**V0 UI rule: every visible control works, or it isn't shown.**

## Milestones

Each milestone is one PR into `staging`. They're ordered so each one builds on the last.

### M1 — Foundations: CI, global memory, storage
`ci(repo)`, `feat(memory)`, `feat(daemon)`

1. **CI.** Add `.github/workflows/ci.yml`: pnpm install (frozen), then typecheck, lint and test on every PR and on pushes to `staging` and `main`. No model calls: the replay tests already use fixtures.
2. **Global memory.** If `~/.nok/memory/GLOBAL.md` exists, pass it with `--append-system-prompt`.
   - Cap it at 8 KB and warn in the daemon log when it's cut.
   - Never create the file.
   - A test covers both cases (file present, file absent).
3. **SQLite + Drizzle** in `~/.nok/nok.db`:
   - Tables: `spaces`, `space_repos`, `threads`, `thread_events` (an append-only log of sequenced pushes).
   - On startup, the push log loads from `thread_events`, so threads and transcripts survive a restart.
   - Threads that were running when the daemon stopped load as `failed` with the note "The daemon restarted during this turn."
   - Pending approvals can't survive a restart; the turn they belonged to is gone.
   - Drizzle migrations live in the daemon.
   - Tests use an in-memory database.

**Exit:** restart the daemon and every thread is still there, transcript included.

**Decisions (M1, built):**
- GLOBAL.md is read once when a thread starts and reused for every turn of that thread (the frozen snapshot rule). After a restart, restored threads take a fresh read.
- The cap is 8 KB of UTF-8, cut on a character boundary; an empty file counts as absent.
- `message_delta` pushes are never stored: they're dropped once the final message lands anyway. A turn cut off by a restart loses its half-streamed text, and the thread shows as failed.
- `NOK_DB` overrides the database path (the replay dev config points it at a scratch file, so fake threads stay out of `~/.nok/nok.db`).
- A thread left mid-turn gets, in order: its open approvals resolved as `ended`, an error row, `done: failed`, then status `failed`. These are stored like any other push, so recovery runs once.
- `spaces` and `space_repos` exist from the first migration but stay empty until M2.

### M2 — Spaces: multi-repo workspaces
`feat(contracts)`, `feat(daemon)`, `feat(web)`

**Daemon:**
- RPCs: `spaces.list`, `space.create {name, repoPaths}`, `space.update`, `space.remove`, `repos.suggest`.
- `repos.suggest` offers git repos found in recent `~/.claude/projects` session folders. It reads folder names and session metadata only.
- Each thread belongs to a space.

**Claude adapter:**
- The first repo is the working folder; the other repos go in with `--add-dir`.
- The MCP turn context gets every repo, so `nok_search` searches across all of them. The tools already support several repos.

**Web:**
- The sidebar lists real spaces from the daemon, each with its threads; demo data goes.
- Profile switcher: removed (profiles are not in V0).
- "+ New space" opens the Add space dialog, a design gap to sketch first:
  - Name the space.
  - Add repos from suggestions, or paste a path. The daemon checks it's a git repo and shows its name and current branch.
- Each space row gets a menu with Rename and Remove. Removing a space never touches the repos on disk.
- The repo chip under the composer shows the space's repos, e.g. "shop-api +2". Clicking it lists them.

**Empty states:**
- No spaces yet: the start screen says "Add a repo to start" and has the Add space action.

**Exit:** a thread in a two-repo space can search and edit both repos.

**Decisions (M2, built):**
- Protocol version 2: `thread.start` takes a `spaceId`, and `hello` no longer returns a repo. `NOK_REPO` and the single-repo fallback are gone.
- One RPC beyond the list above: `repo.inspect {path}`, so the dialog can check a pasted path and show its name and branch. A subfolder resolves to its repo's top folder.
- A thread's space travels as a `thread_space` push in the thread log. Space changes go out as `spaces_changed`, which isn't part of the log.
- The space's repos are looked up at each turn, so a repo added mid-thread is there on the next turn (until M3 moves turns into worktrees).
- Repos with the same folder name are labelled `api`, `api-2` in Nok's tool output.
- Remove space hides the space and its threads (`removed_at`); nothing is deleted. It asks first, since there's no undo yet.
- Threads from before spaces join the first space created.
- `repos.suggest` reads only the `cwd` field from the first 64 KB of the newest session file in the 12 most recent `~/.claude/projects` folders, and skips temp folders.
- The demo "Pick up or start from" list is hidden until M4 brings the real one.
- Red stays off menus: Remove is ink, per the design rules.
- The sidebar's gradient wash is removed on request (it was kept when the grain went); the app background is plain. `docs/design/README.md` says so.
- The workbench is flat like the sidebar: no card, border or radius, full height. Sidebar, thread and workbench sit in a shadcn `resizable` group (react-resizable-panels). Limits: sidebar 208–360px (default 256), workbench 360–720px (default 470), thread at least 480px. Handles are invisible until hovered or dragged. Sizes are saved in localStorage per set of open panes.
- UI primitives (dialog, dropdown menu, popover, input) come from the shadcn CLI on Base UI and are restyled with Nok tokens, like button and tooltip.

### M3 — Worktrees, Changes and commit
`feat(daemon)`, `feat(web)`

**Daemon git service** (`src/git/`, plain functions over the `git` CLI):
- **When a thread starts:**
  - For each repo, `git worktree add -b nok/<thread-slug> ~/.nok/worktrees/<thread-id>/<repo> HEAD`.
  - The agent runs in those worktrees, never in your checkout.
  - The worktree base (commit) is saved on the thread.
- **Diff:**
  - Compares each worktree with its base, including untracked files.
  - Pushed to the client as a `thread_changes` push after any edit tool result and when the turn ends.
  - Gives the file list with +/− counts and per-file hunks.
- **`thread.commit {message}`:**
  - Commits every changed worktree on its `nok/…` branch.
  - Returns the short SHAs.
  - Uses your git identity, with no extra trailers.
- **`thread.discard`:**
  - Removes the thread's worktrees and branches.
  - This and push are the only actions that ask for confirmation.
- **Dirty or detached repos:** a worktree still works, since it's based on HEAD. The start screen notes when your checkout has uncommitted changes the thread won't see.

**Web Workbench, Changes tab** (from `Workbench.html`):
- Opens by itself on the first diff; ⌘J still toggles it.
- Lists files grouped by repo, with +/− counts. Clicking a file scrolls to its diff.
- Diff rendering: try `@pierre/diffs` first, as the architecture doc says; fall back to our own hunk renderer.
- Footer:
  - The branch name (`nok/fix-safari-login`).
  - Commit, which opens an inline message field pre-filled from the thread title. ⌘↵ commits.
  - The "Open PR" button from the design is hidden until V1.
- After a commit, the header shows "Committed a1b2c3d" and the tool rows link to the files.
- Thread menu: Discard changes (with confirmation, removes the worktrees).

**Exit test runs here:** fix a real bug across two repos, see the diff, commit.

#### Decisions (M3, built)
- **A Worktree toggle per thread, off by default** (like Claude Code desktop). It sits next to the repo chip on the start screen (shadcn `toggle`); each space remembers the last choice. Off, the thread edits your checkout ("Local" below, internally `mode: "local"`); on, it gets worktrees of its own. Once a thread starts its mode is fixed: worktree threads show a plain "Worktree" label, other threads show nothing. (A Local / Worktree menu was tried first and dropped: both are local, so a single toggle says it better.)
- **Local:** the agent edits your checkouts on their current branches. The Changes tab shows uncommitted changes against HEAD; files the thread's edit tools touched are the thread's, anything else is marked "yours". Commit stages and commits only the thread's files (`git commit --only`), so your own work stays out. No Discard, since it could throw away your edits.
- **Worktree:** one worktree per repo at `~/.nok/worktrees/<thread>/<repo>` on `nok/<slug>-<id4>` from HEAD, made on the thread's first turn (and for repos added to the space later). The repo's `node_modules` is linked and its top-level `.env*` files copied, so tests run there. Commit commits everything in the worktree; Discard resets it (`reset --hard` + `clean`, keeping the linked/copied setup) after a confirmation. Worktrees stay on disk; cleanup is V1.
- **Changes are uncommitted changes against HEAD**, not against the thread's start commit, so the list empties after a commit and the header shows "Committed a1b2c3d". They're pushed (`thread_changes`) after each edit and when a turn ends, kept in memory only, and read fresh with `thread.changes` when a thread is opened.
- **The adapter reports edits** as a normalised `file_edit` event (Claude's Edit, MultiEdit, Write, NotebookEdit), replacing the unused `diff` event. Files changed through Bash aren't tracked, so in Local mode they show as "yours" and stay out of the commit.
- Diffs render with `@pierre/diffs` (`PatchDiff`, unified), coloured with Nok's add/delete tokens through its CSS variables. It keeps its syntax highlighting inside diffs.
- Commits use your git identity and message, with nothing added. Push and Open PR stay out until V1, as does the uncommitted-changes note on the start screen.
- `NOK_WORKTREES_DIR` moves the worktrees folder, for development checks only (like `NOK_DB`).
- Protocol version 3.

### Model picker (added between M3 and M4)
`feat(contracts)`, `feat(daemon)`, `feat(web)`

Running every test thread on Opus used up the plan's limits, so the agent chip became a model picker before M4.
- **Choices come from Claude Code itself**, as T3 Code does it. At start, the daemon sends the CLI's own `initialize` handshake (the one the Agent SDK uses for its model list) to `claude -p --input-format stream-json`, with hooks off (`--settings {"disableAllHooks":true}`) and no MCP servers (`--strict-mcp-config`). It sends no prompt, so no model runs and no tokens are used; it takes about 0.3s. Only `models` is read from the reply, which also carries account details Nok never touches. A good answer is kept until the daemon restarts; a failed one is retried at the next status check.
- **Menu:** the chip reads "Claude · Sonnet 5.5". The menu lists Claude Code's main models with their names and descriptions (Default says what it currently means, e.g. "Opus 5.5"), and older models under "More models".
- **Fallback:** if Claude Code can't be asked (signed out, offline, an older CLI), the menu offers only Default. There's no built-in list of named models, so the menu never shows a stale one.
- The adapter supplies the list in `agent.status`, so the Codex adapter can bring its own.
- **Default and memory:** new threads start on Sonnet (`sonnet`, the CLI's alias for the latest Sonnet); the last pick is remembered (localStorage `nok.model`) for the next thread.
- **Mid-thread:** the model can be switched mid-thread (`thread.model`). A running turn keeps its model, and the next turn uses the new one. It's stored as a `thread_model` push, so a restart keeps it.
- `default` passes no `--model` at all.
- Protocol version 4.

### M4 — First launch and history
`feat(daemon)`, `feat(web)`

**Setup screen** (`Setup.html`), shown once on first launch and again from the thread menu:
- **Agents:** Claude Code with its version and whether you're signed in. Not installed or signed out gets one line with the fix. Codex and Gemini rows are left out (not in V0).
- **History:** "Claude Code sessions: 12 in 4 repos", read from `~/.claude/projects` metadata. Nothing is copied in V0.
- **Continue** creates the first space from your most recent repos; **Skip for now** goes straight to the start screen.

**Pick up** (replaces the demo start list):
- Shows recent Claude Code sessions for the current space's repos, with title (first prompt), repo and age.
- Clicking one starts a Nok thread with `--resume <session-id>`.
- The earlier transcript isn't replayed in V0; a notice row says "Resumed from Claude Code · 2h ago".

#### Decisions (M4, built)
- Setup is reopened from a **Setup** row in the sidebar footer (where Settings was), not from a thread menu.
- **Continue** opens the Add space dialog when there are no spaces (it already lists recent repos); otherwise it just closes. The choice is kept in `localStorage` (`nok.setup`).
- History reads only the head (256 KB) of the newest 200 session logs in `$CLAUDE_CONFIG_DIR/projects` (default `~/.claude/projects`): folder, custom title, first prompt. It counts folders, so the copy says "projects", not "repos".
- Pick up lists up to 5 sessions whose folder is one of the space's repos or inside one. Picking a session doesn't start right away: it puts a "Continuing …" row above the composer, and your message is the first prompt of the resumed thread. "Start fresh" clears it.
- A resumed thread always runs in Local mode, with the session's repo moved first, because `--resume` only finds a session from the folder it ran in. The worktree toggle is hidden while a session is picked.
- `claude auth status` gives the plan name (`subscriptionType`: Pro, Max, Team, Enterprise). Nok reads only that and `loggedIn`.

### M5 — Usage limits and the plan
`feat(adapter-claude)`, `feat(contracts)`, `feat(web)`

**Usage:**
- The adapter normalises Claude's `rate_limit_event` (`utilization`, `resetsAt`, `rateLimitType`, `status`) into a provider-neutral `usage` event.
- **Header:** the usage meter shows "Claude Max · 62% left", using the plan name from `claude auth status` where available.
- **Limit reached** (`UsageLimit.html`, without the Codex option, which is V1):
  - The thread goes to a new `paused` status, and the sidebar shows "paused".
  - A notice row reads "Claude Max limit reached. Resets at 6:40 am, in 2h 14m".
  - Actions:
    - **Resume at 6:40:** queues the follow-up and sends it after the reset; you can cancel.
    - **Stop here.**

**Plan:**
- Claude's `TodoWrite` calls render as a plan block (steps that tick off) instead of a tool row.
- The header shows "Step 4 of 6".
- Plan *mode* (read-only, approve the plan first) is V1, with the other permission modes.

#### Decisions (M5, built)
- The event is `rate_limit` (status `allowed | warning | limited`, window, used percent, reset time); the older token `usage` event stays as it was.
- The header meter shows "<plan> · N% left" from the latest `rate_limit` event of any thread. It hides below the `lg` breakpoint so the header stays on one line.
- A turn that ends after a `limited` event is `paused`, not `failed`, and its error row is dropped (the limit notice says it).
- **Resume at** schedules "Continue." one minute after the reset (`thread.schedule`). The schedule is stored as a push, so a daemon restart re-arms it. **Cancel** and **Stop here** both call `thread.unschedule`, which also moves a paused thread to idle.
- `TodoWrite` becomes a `plan` event. The transcript shows one plan block per thread, at the spot of the first plan, always showing the latest steps. The header shows "Step X of Y" while steps remain.

### M6 — UI and UX finish
`feat(web)`, `style(web)`, `docs(design)`

**Composer:**
- Typing `@` opens a file picker over the space's repos (daemon `repo.files`, from `rg --files`). Picking a file inserts `@repo/path`, which Claude reads as a file mention.
- The paperclip opens the same picker. If the picker slips, the paperclip is removed.
- The agent and mode chips lose their chevrons and become plain labels with a tooltip ("Codex comes in V1", "More modes come in V1").

**Sidebar:**
- Search and Settings are hidden until V1. ⌘K and ⌘, do nothing until then.
- Thread rows get a context menu: Rename, Discard changes, Delete.
- Every thread state from `UsageLimit.html` is shown: running (elapsed), approve, paused, done (unread), failed, idle (age such as "1d").

**Keyboard:**

| Keys | Action |
| --- | --- |
| ⌘N | New thread |
| Esc | Stop the turn (while running) |
| ⌘↵ | Allow the approval in focus |
| ⌘⌫ | Deny the approval in focus |
| ⌘B | Toggle sidebar (exists) |
| ⌘J | Toggle workbench (exists) |

- The shortcut hints at the bottom of the start screen list only shortcuts that work.

**States:**
- **Loading:** quiet skeleton rows while the first snapshot loads.
- **Reconnecting:** a notice when the daemon drops, which clears by itself.
- **Errors:** every RPC error shows as a notice row, in the copy style from the architecture doc.
- **Approvals:**
  - A short, quiet sound when one arrives and the tab isn't in front, with an off switch saved locally.
  - The tab title shows "(1) Nok" while an approval waits.

**Transcript:**
- Auto-scroll sticks to the bottom only while you're already there; otherwise a "Jump to latest" pill appears.
- Long threads get a virtualised list if scrolling drops below 60 fps on a 500-row thread. Measure first.

**Accessibility:**
- Focus rings on every control.
- WCAG AA contrast in light and dark.
- Reduced-motion pass.
- Labels on every icon button.

**Design docs:**
- The film-grain and gradient rules are already gone from `docs/design/README.md` (done in M2).
- Note the composer layout change (text above, attach and send below).

#### Decisions (M6, built)
- `@` and the paperclip open the same picker (↑ ↓, ↵ or Tab to pick, Esc to close). The file list loads once per composer, capped at 20,000 files. Mentions get a `repo/` prefix only when the space has more than one repo.
- The mode chip is a label with a tooltip ("More modes come in V1"). The model chip stays a picker (added after M3), so there's no "Codex comes in V1" tooltip.
- Search and Settings are gone from the sidebar; the footer has Setup only.
- Thread menu (right-click): Rename (inline), Discard changes (worktree threads only), Delete. Discard and Delete ask first and are disabled while a turn runs. Delete is a `thread_deleted` push, so the log stays append-only; worktrees stay on disk.
- Thread rows: running (elapsed), approve, paused, done (unread), failed, idle (age from the last status change).
- Shortcuts: ⌘N, Esc, ⌘↵ / ⌘⌫ (ignored while you're typing in a field with text, so ⌘⌫ still deletes), ⌘B, ⌘J. In a browser tab ⌘N may open a new window first; it works fully in the desktop app (V1).
- Approval chime (Web Audio, two soft notes) plays only when the tab is hidden. Its switch is on the Setup screen (`nok.sound`).
- Virtualisation was not added: nothing measured slow yet.

### M7 — V0 sign-off
`chore(repo)`

- Run the exit test on two real repos from Nok, and write down what broke.
- **Provider terms check (your step).** Confirm that driving the Claude Code CLI from a local app on your own subscription is allowed. Note the result in `docs/architecture.md`.
- Merge `staging` into `main` and tag `v0.1.0`.

#### Checklist (prepared; every step is yours)
1. **Exit test.** With `pnpm dev`, add a space with two real repos. Fix a real bug that touches both, once in Local mode and once with Worktree on. Check: streaming, approvals (also ⌘↵ / ⌘⌫), Changes tab, Commit, Discard, Pick up from a Claude Code session, model picker, rename and delete. Write down what broke below.
2. **Usage limit.** If you hit a real limit, check the paused row, Resume at and Stop here.
3. **Provider terms.** Read the current Claude Code terms for consumer plans, and note the result and date under "Provider terms" in `docs/architecture.md`.
4. **Release.** Open a PR from `staging` into `main`, merge it, then tag:
   `git checkout main && git pull && git tag -a v0.1.0 -m "Nok V0" && git push origin v0.1.0`

#### Exit test (run 20 December 2026)
Real Claude Code 2.1.347 on a Claude Pro plan, Sonnet 5.5, with two scratch repos (`shop-api` and `shop-web`). The bug: `shop-web` read `summary.total`, but `shop-api` returns `totalCents`.
- **Local mode, passed.** Claude ran the failing test, read both repos, made a one-line fix in `shop-web`, and the test passed. Three approvals were answered with ⌘↵. The tab title showed "(1) Nok", Changes opened by itself, and Commit made `a3b487f`.
- **Worktree mode, passed.** A two-file task in `shop-api`: one edit was allowed with ⌘↵, the other denied with ⌘⌫. Claude handled the denial and said what was left. Discard emptied the worktree, and the real checkout was never touched.
- **Also seen working:** ⌘N, the plan badge "Claude Pro" from `claude auth status`, the model picker defaulting to Sonnet, and no console errors.
- **Not covered:** a real usage limit (we didn't hit one) and the chime (it needs a hidden tab).

What could be better (not blockers):
- The suggested commit message is the thread's first prompt. A summary of the change would be better.
- At about 900px wide with the workbench open, the thread column gets narrow and the breadcrumb truncates hard.

#### Release
Gate met for personal use (see "Provider terms check" in `docs/architecture.md`). `staging` merged into `main` and tagged `v0.1.0`.

## Out of V0

Each item below is deliberately left for later, in line with `CLAUDE.md` and the architecture doc:

- Electron
- Codex (including "Continue with Codex")
- Profiles
- ⌘K palette
- Settings
- Always allow
- Permission modes other than Supervised
- Terminal and file viewer tabs
- Open PR and push
- Mobile
- Cloud
- Copying history into `~/.nok`

## Sizes and order

| Milestone | Size | Depends on |
| --- | --- | --- |
| M1 Foundations | S–M | — |
| M2 Spaces | M | M1 (storage) |
| M3 Worktrees, Changes, commit | L | M2 |
| M4 First launch, history | M | M2 |
| M5 Usage, plan | S–M | — |
| M6 UI and UX finish | M | M2, M3 |
| M7 Sign-off | S | everything |

M4 and M5 don't depend on M3, so they can go in any order after M2.
