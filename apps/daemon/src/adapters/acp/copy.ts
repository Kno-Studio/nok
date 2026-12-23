export const acpCopy = (name: string) => ({
  notInstalled: `${name} isn't installed. Install it, then retry.`,
  notSignedIn: `${name} isn't signed in. Sign in, then retry.`,
  noRepos: "This space has no repos. Add one, then retry.",
  stopped: (code: number | null, stderr: string) => {
    const detail = stderr.trim().split("\n").filter(Boolean).at(-1);
    return detail
      ? `${name} stopped unexpectedly: ${detail}`
      : `${name} stopped unexpectedly (exit code ${code ?? "unknown"}).`;
  },
  cutShort: (reason: string) =>
    reason === "refusal"
      ? `${name} declined to answer this.`
      : `${name} stopped before it finished: it reached a limit for one message.`,
});
