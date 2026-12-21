const WRAPPER = /^(?:\/\S*\/)?(?:ba|z)?sh -l?c ([\s\S]+)$/;

/** One shell word, unquoted; undefined when `text` is anything more than one word. */
function oneWord(text: string): string | undefined {
  const single = /^'([^']*)'$/.exec(text)?.[1];
  if (single !== undefined) return single;
  // An unescaped $ or ` would still expand, so the text wouldn't be the command that runs.
  const double = /^"((?:[^"\\$`]|\\[\s\S])*)"$/.exec(text)?.[1];
  if (double !== undefined) return double.replace(/\\(["\\$`])/g, "$1");
  return /^[\w./:=@%+,-]+$/.test(text) ? text : undefined;
}

/**
 * `/bin/zsh -lc 'pnpm dev'` → `pnpm dev`: Codex wraps every command in a shell. Rules match
 * the result, so anything that doesn't unwrap exactly stays as Codex sent it.
 */
export function innerCommand(command: string): string {
  const word = WRAPPER.exec(command)?.[1];
  return (word && oneWord(word)) || command;
}
