const SHELLS = new Set(
  "bash sh zsh fish shell terminal console shell-session shellsession".split(" "),
);

/** What a block without a language must start with, to be taken for a command. */
const PROGRAMS = new Set(
  `cd ls pwd cat mkdir touch cp mv rm ln chmod echo export source open which find grep rg sed awk
  head tail tar unzip curl wget ssh scp kill lsof ps sudo env make cmake git gh npm npx pnpm yarn bun
  bunx node deno python python3 pip pip3 uv uvx poetry ruby bundle rails gem go cargo rustup swift
  xcodebuild xcrun java mvn gradle ./gradlew dotnet php composer docker docker-compose podman kubectl
  helm terraform aws gcloud vercel supabase turbo nx jest vitest tsc eslint prettier biome psql sqlite3
  redis-cli brew apt apt-get claude codex grok`.split(/\s+/),
);

/** `<your-name>` is for the user to fill in, and to a shell it's a redirect. */
const PLACEHOLDER = /<[a-z][\w -]*>/i;
/** The daemon turns these down. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it finds.
const CONTROL = /[\x00-\x08\x0b-\x1f\x7f-\x9f]/;
const LONGEST = 4000;
const PROMPT = /^\s*[$%] /;

function starts(line: string): boolean {
  const words = line.trim().split(/\s+/);
  const program = words.find((word) => !/^\w+=/.test(word)) ?? "";
  return PROGRAMS.has(program) || /^\.{1,2}\/[\w./-]+$/.test(program);
}

/** A comment is an error to an interactive zsh. Quotes after the mark may mean it's no comment. */
const uncomment = (line: string) =>
  /^\s*#/.test(line)
    ? ""
    : line.replace(/\s+#\s[^'"`]*$/, (comment, at: number) => {
        const quotes = line.slice(0, at).match(/['"`]/g) ?? [];
        return quotes.length % 2 === 0 ? "" : comment;
      });

/** The command in a code block, ready for a shell. Null when it isn't one. */
export function commandIn(code: string, language: string | null): string | null {
  const text = code.replace(/\r\n/g, "\n").trim();
  if (language && !SHELLS.has(language.toLowerCase())) return null;
  if (PLACEHOLDER.test(text)) return null;

  let lines = text.split("\n");
  // Next to prompts, the other lines are output.
  const prompted = lines.some((line) => PROMPT.test(line));
  if (prompted) lines = lines.filter((l) => PROMPT.test(l)).map((l) => l.replace(PROMPT, ""));
  // A heredoc's lines are a file's, where a # can mean anything.
  if (!text.includes("<<")) lines = lines.map(uncomment);
  const command = lines
    .join("\n")
    .replace(/\n{2,}/g, "\n")
    .trim();

  if (!command || command.length > LONGEST || CONTROL.test(command)) return null;
  if (!language && !prompted) {
    const own = command.split("\n").filter((_, i, all) => !all[i - 1]?.endsWith("\\"));
    if (!own.every(starts)) return null;
  }
  return command;
}

/** Inline code names files and programs too, so only a program with arguments counts. */
export const inlineCommand = (code: string) =>
  /\s/.test(code.trim()) ? commandIn(code, null) : null;
