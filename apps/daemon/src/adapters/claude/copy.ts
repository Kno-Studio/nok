export const claudeCopy = {
  notInstalled: "Claude Code isn't installed. Install it, then retry.",
  notSignedIn: "Claude isn't logged in. Run `claude auth login`, then retry.",
  noRepos: "This space has no repos. Add one, then retry.",
  imageMissing: "Nok couldn’t read an image sent with this message. Send it again.",
  crashed: (code: number | null, stderr: string) => {
    const detail = stderr.trim().split("\n").filter(Boolean).at(-1);
    return detail
      ? `Claude stopped unexpectedly: ${detail}`
      : `Claude stopped unexpectedly (exit code ${code ?? "unknown"}).`;
  },
} as const;

export const claudeFix = {
  install: "curl -fsSL https://claude.ai/install.sh | bash",
  signIn: "claude auth login",
  update: "claude update",
} as const;
