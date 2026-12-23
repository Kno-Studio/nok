# Projects, combined spaces and agent-started threads

Status on 2026-12-23: **approved.** Steps 1 and 2 are built. Agents' own sub-agents (Claude's and Codex's built-in ones) now show as sub-threads, so the nested rows and parent links that steps 4 and 5 need exist. It moves "parallel runs" forward from V5.

## What you get

1. **Open a folder and start.** No space to set up first.
2. **Combine projects into a space**, and take them apart again.
3. **Ask an agent to split work up.** It opens real threads that you can watch, open and steer.
4. **A "Working" list** at the bottom of the sidebar, showing every busy thread in every profile.

## How it works today

- A thread must belong to a space, and a space needs a name and at least one git repo, added by pasting its path. There is no folder picker.
- A thread's folders are read from its space on every turn. So when a space changes, its old threads change too.
- Agents get two Nok tools: `nok_search` and `nok_repo_map`. They can't see or start threads.
- A folder without git is refused.

## Part 1: Projects

**A project is a space with one folder.** It has the same table, ids and code. Only the words and icon differ, so existing data needs no migration: a space with one repo shows as a project.

- **Open folder (⌘O):** in the sidebar, ⌘K and the start screen. You pick a folder and land in a new thread with the cursor in the box. The name comes from the folder.
- **Desktop app:** the macOS folder picker, or drop a folder on the sidebar.
- **Browser:** a small folder browser fed by the daemon, because a web page can't learn a folder's full path. It lists folder names only and never opens files.
- **Already open?** Opening the same folder again in a profile goes to that project instead of making a copy.
- **Folder inside a repo:** opens the whole repo, as now, and says so.
- **Folder without git:** works for chat, edits, search and the terminal. Changes, commit and worktrees need git, so those show "Set up git" instead. Nok runs `git init` only when you click it.
- **Refused:** your home folder and `/`, which are too broad to hand to an agent.
- **Trust doesn't change:** opening a folder doesn't trust it. Nok asks when you choose Full access.

The sidebar heading becomes "Projects". Projects and spaces share one list.

## Part 2: Combining projects

- **Combine:** drag one project onto another, or choose "Combine with…" from its menu. Nok asks only for the space's name.
- **Take out:** "Take out of space" on a folder turns it back into a project.
- **Same profile only,** because the profile decides the git name and the memory.

**What happens to old threads**

They move into the space but **keep the folders they had**. New threads get all the folders. This matters for more than tidiness:

- Claude finds a saved session by the folder it ran in. If a thread's first folder changed, it could lose its session.
- An old worktree thread would suddenly get a second worktree.

So each thread can have its own list of folders, saved in the event log. Without one, it uses the whole space, as today. When you take a folder out, threads that used only that folder go with it; the rest stay in the space.

Full access is then checked against the thread's own folders, so combining with an untrusted project doesn't downgrade old threads.

## Part 3: Agents that start threads

You say "split this into an API thread and a web thread". The agent proposes them, you approve, and they appear.

**Tools the agent gets**

| Tool | What it does | Asks you |
| --- | --- | --- |
| `nok_start_threads` | Starts one or more threads, each with a title, task, folders, and optionally an agent and model | Yes, one card for the whole list |
| `nok_list_threads` | Lists threads in this space with their status | No |
| `nok_read_thread` | Reads a thread's last answer and changed files | No |
| `nok_message_thread` | Sends a follow-up to a thread it started | No |

A short note in the agent's instructions says that it runs in Nok, which thread it is in, and to start threads only when the user asks for separate or parallel work.

**In the app**

- **Approval card:** the list of tasks, each with its folder, agent and model. You can untick any before starting.
- **Main thread:** one card with a row per thread and its live status. Click a row to open it.
- **Sidebar:** the new threads sit under the one that started them.
- **When all have finished:** Nok sends the results to the main thread, which carries on. The message is marked as coming from Nok, not from you.

**Limits**

- At most 4 started threads run at once per main thread. The rest wait their turn.
- A started thread can't start more.
- It gets the main thread's permission mode, never more. In Plan mode an agent can't start threads.
- Agents see only threads in their own space, so work and personal profiles stay apart.
- Each started thread gets its own worktree and branch. In a folder without git, starting threads is off.
- After 5 automatic rounds without a message from you, Nok stops waking the main thread. This prevents endless loops that use up your limits.
- Stopping the main thread leaves the others running. The card has "Stop all".

**Good to know**

- A worktree starts from the last commit, so **uncommitted changes don't reach the new threads**. The approval card warns you when there are any.
- You review and commit each thread yourself. Merging the branches for you is a later step.
- If the daemon restarts, running threads end as failed, as today, and the card shows it. Nothing restarts by itself.

## Part 4: The "Working" list

- Sits above the Settings and Search buttons, and is hidden when nothing is running.
- Shows running threads with their timer, and those waiting for your approval first, marked "approve".
- Covers **every profile and project**. It stays put when you swipe between profiles, and clicking a thread takes you to it.
- Shows up to 4 rows, then "2 more". Threads also stay in their normal place above.

## Order of work

Each step is its own branch and pull request into `staging`, and is useful alone.

| # | Pull request | Contains | Size |
| --- | --- | --- | --- |
| 1 | `feat/web-working-list` | Part 4 | Small |
| 2 | `feat/web-open-folder` | Part 1: picker, drop, folder browser, folders without git | Medium |
| 3 | `feat/daemon-combine-projects` | Part 2: a thread's own folders, combine, take out | Medium |
| 4 | `feat/daemon-agent-threads` | Part 3: tools, limits, results back to the main thread | Large |
| 5 | `feat/web-agent-threads` | Part 3: approval card, live card, nested sidebar rows | Medium |

Step 4 needs step 3, because a started thread works in only some of the space's folders.

## Check first in step 4

Two things decide the details, so I'd test them with real agents on the cheapest models (Claude `haiku`, Codex `gpt-6-luna`) and record the runs for the tests:

1. **Codex and tools that need approval.** Nok currently declines every approval Codex asks for except commands and file edits. `nok_start_threads` should do its own asking, and we need to see whether Codex also asks.
2. **Long waits.** You may take minutes to approve. Claude is already set up to wait; Codex may give up on a slow tool. If it does, the tool returns at once and the answer arrives as the next message.

## Testing

- The daemon's rules run against the fake adapter: folders kept after combining, session folder unchanged, the cap, no nesting, permission never higher, the 5-round stop, restart.
- Live check in `pnpm dev:try` with two small test repos, `shop-api` and `shop-web`. Never in your real repos.
- Lint, typecheck and all tests before each pull request.

## Not in this plan

- Merging the threads' branches automatically, and opening pull requests.
- Removing old worktrees. Today, deleting a thread leaves its worktree in `~/.nok/worktrees`. More threads will make this matter, so it should come next.
- Starting threads across spaces or profiles.
- Cloning a repo from a URL.

## Decisions for you

| Question | My pick | Why |
| --- | --- | --- |
| Ask before starting threads in Full access too? | Yes, always | Each thread uses your limits, which Full access was never about |
| How many at once? | 4 | Enough for one per repo without draining a plan |
| Allow folders without git? | Yes | "Open a folder" should work on any folder |
| What do old threads get after combining? | Keep their own folders | Their sessions keep working |
