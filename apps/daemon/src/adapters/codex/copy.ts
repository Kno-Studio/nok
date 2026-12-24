export const codexCopy = {
  notInstalled: "Codex isn't installed. Install it, then retry.",
  notSignedIn: "Codex isn't signed in. Run `codex login`, then retry.",
  noRepos: "This space has no repos. Add one, then retry.",
  crashed: (code: number | null, stderr: string) => {
    const detail = stderr.trim().split("\n").filter(Boolean).at(-1);
    return detail
      ? `Codex stopped unexpectedly: ${detail}`
      : `Codex stopped unexpectedly (exit code ${code ?? "unknown"}).`;
  },
  noTurnEnd: "Codex stopped without finishing the turn.",
} as const;

export const codexFix = {
  install: "curl -fsSL https://chatgpt.com/codex/install.sh | sh",
  signIn: "codex login",
  update: "codex update",
} as const;
