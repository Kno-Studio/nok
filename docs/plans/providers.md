# More agents: Antigravity, Grok Build and others

Status on 2026-12-23: **approved**, in the order below and before the rest of [projects and agent-started threads](projects-and-threads.md). Steps 1 and 2 are built; step 3 is built, but its live check isn't finished. It moves "other agents through ACP" forward from V4.

## What you get

1. **More agents in the model picker**, next to Claude and Codex, on your own sign-in. You can switch between them mid-thread, as now.
2. **Settings > Agents lists them all**, and you turn on the ones you want. An agent you don't have shows its install command.
3. **Any other ACP agent** can be added by its command.

## How they connect

[ACP](https://agentclientprotocol.com) is an open protocol for driving a coding agent: Nok starts the official CLI and the two exchange JSON messages. One Nok adapter covers every agent that speaks it. What differs per agent is a small profile: its command, sign-in command and mode names.

Nok never handles a sign-in. If an agent is signed out, Nok shows the command to run in a terminal.

## What T3 Code supports, and what Nok would do

| Agent | T3 Code connects by | Nok plan | Checked here |
|---|---|---|---|
| Antigravity | ACP (`agy acp`) | First | Installed (1.6.1). It opened a session and listed 8 models and the modes default, accept-edits, auto and plan |
| Grok Build, which now includes Cursor | The bundled Cursor SDK; it retired its ACP version | Second, by ACP (`grok agent stdio`) | Installed (2.0.25). It opened and resumed sessions, and ran an edit and a command |
| OpenCode | Its own local server | Third, by ACP | Not installed |
| Kiro, fx | ACP | Later, as profiles | Not installed |
| Pi, Muse Code | Their own interfaces | Not planned | Not installed |
| Any ACP agent | ACP registry or a command | By command only; no registry downloads | – |

Cursor and Grok Build are one product now: Cursor's CLI docs redirect to Grok's, and T3 Code renamed its Cursor integration to Grok Build.

## Are we allowed to?

- **Antigravity: yes.** Google's [terms](https://antigravity.google/terms) allow wrapping the unmodified CLI in another interface through ACP. They forbid using its sign-in tokens directly, which Nok never does.
- **Grok Build: yes for ACP, not stated for subscriptions.** Its [docs](https://docs.grok.com/build/overview) offer ACP for use in other apps. Cursor's terms say nothing against it. xAI's own terms page couldn't be read.
- **The rest:** check each one's terms before adding it.

## How Nok's features map

| Nok | Over ACP |
|---|---|
| Messages, tool calls, plans, diffs | Standard updates |
| Approval cards | Standard permission requests |
| Plan, Supervised, Auto-edit, Auto | The agent's own mode when it has one. Otherwise the choice is hidden, never faked |
| Full access | Nok answers yes to every request; trusted projects only, as now |
| Models | Listed by the agent when a session opens |
| Nok's search and repo tools | Passed in as an MCP server, when the agent takes one |
| Sub-threads | ACP has no standard for these. Built per agent, if it reports enough |
| Usage bar | Hidden unless the agent reports its limits |

## Order of work

Each step is one PR.

1. **`feat/contracts-open-agents`**: the agent list stops being fixed to two. Today `AgentId` and several tables name Claude and Codex directly. No visible change.
2. **`feat/daemon-acp-adapter`**: the ACP adapter and Antigravity.
3. **`feat/daemon-grok-build`**: the Grok Build profile.
4. **`feat/web-agent-settings`**: turning agents on and off, OpenCode, and adding one by command.

## Testing

- Automated tests replay recorded sessions and never call a real agent.
- Each agent gets one short live check on its cheapest model: a reply, an edit with approval, a stop and a resume.

## What Antigravity can't do in Nok yet

- Its built-in sub-agents don't get their own threads, and its past sessions aren't listed to pick up.
- A server it leaves running shows no output, and stopping one stops the others of that thread.
- After a rewind it starts a new session with a summary, since it can't branch from an earlier message.

## Grok Build in Nok

- Over ACP it has a default and a plan mode. In Auto-edit, Nok accepts its edits inside the project's folders, except hidden files, and everything else asks. **Auto works like Auto-edit**, so it asks more than Auto does with the other agents.
- It runs reading commands, `mkdir` and `touch` without asking, whatever the mode.
- It also runs the hooks in `~/.claude/settings.json`. That is its own default.
- Checked live on 2026-12-23: opening and resuming a session, modes, the model, Nok's MCP server connecting, an edit with approval, a command, and the message at the plan's limit.
- **Not checked live**, because the free plan ran out: calling Nok's tools, a server left running, stopping a turn, a reply after a resume, and Plan mode.

## Risks

- Agents differ in how much of ACP they follow, so each needs its own check.
- T3 Code gave up on ACP for Grok Build. If step 3 hits the same limits, it stops there and comes back to you.
- An agent added by command runs with your account's access, like any program you install.

## Decided on 2026-12-23

1. The order is Antigravity, Grok Build, then OpenCode.
2. This comes before the rest of [projects and agent-started threads](projects-and-threads.md).
