/** User-facing lines for things that go wrong with the Claude CLI. Sentence case, no exclamation marks. */
export const claudeCopy = {
  notInstalled: "Claude Code isn't installed. Install it, then retry.",
  notSignedIn: "Claude isn't logged in. Run `claude login`, then retry.",
  noRepos: "This space has no repos. Add one, then retry.",
  crashed: (code: number | null, stderr: string) => {
    const detail = stderr.trim().split("\n").filter(Boolean).at(-1);
    return detail
      ? `Claude stopped unexpectedly: ${detail}`
      : `Claude stopped unexpectedly (exit code ${code ?? "unknown"}).`;
  },
} as const;
