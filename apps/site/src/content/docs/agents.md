---
title: Agents
description: Install and sign in to Claude Code, Codex, Antigravity or Grok Build, and switch between them in one thread.
group: Start
order: 2
---

Run the first line to install and the second to sign in.

**Claude Code**

```
curl -fsSL https://claude.ai/install.sh | bash
claude auth login
```

**Codex**

```
curl -fsSL https://chatgpt.com/codex/install.sh | sh
codex login
```

**Antigravity**

```
curl -fsSL https://antigravity.google/cli/install.sh | bash
agy login
```

**Grok Build** (experimental)

```
curl -fsSL https://x.ai/cli/unified/install.sh | bash
grok login
```

## Switch agents

Pick another agent under the message box. It gets the last ten messages, the plan and the list of changed files.

If an agent is working, it finishes its turn first.

## Limits

- **Antigravity:** past sessions aren't listed.
- **Grok Build:** asks before most commands, even in Auto.
