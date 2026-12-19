export interface ClaudeTurnArgs {
  /** Claude's session id from the previous turn; continues that conversation. */
  resumeSessionId?: string;
  model?: string;
}

/**
 * Arguments for one `claude -p` turn. The prompt goes in on stdin, never argv,
 * so a prompt that starts with "-" can't be read as a flag.
 *
 * `--permission-prompts none` denies anything that would ask, until Nok's approval
 * tool exists (next milestone). Claude can read and search; edits and commands that
 * need permission come back as denials.
 */
export function buildClaudeArgs({ resumeSessionId, model }: ClaudeTurnArgs = {}): string[] {
  return [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--permission-mode",
    "default",
    "--permission-prompts",
    "none",
    ...(resumeSessionId ? ["--resume", resumeSessionId] : []),
    ...(model ? ["--model", model] : []),
  ];
}
