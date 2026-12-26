/** What the speech engine hears when people talk about code, and what they said. */
const HEARD: [RegExp, string][] = [
  [/\b(?:um+|uh+|uhm|erm)\b[,.]?\s*/gi, ""],
  [/\bcloud code\b/gi, "Claude Code"],
  [/\bpnpm\b/gi, "pnpm"],
  [/\bnpm\b/gi, "npm"],
  [/\bwork tree(s?)\b/gi, "worktree$1"],
  [/\b(the) damon\b/gi, "$1 daemon"],
  [/\bweb socket(s?)\b/gi, "WebSocket$1"],
  [/\bsq ?l(?:ite?| ite| light)\b|\bsq light\b/gi, "SQLite"],
  [/\bvi(?:tus|te?|ta) ?test\b/gi, "Vitest"],
  [/\b(?:zoo|zu) ?stand\b/gi, "Zustand"],
  [/\btype ?script\b/gi, "TypeScript"],
  [/\bjava ?script\b/gi, "JavaScript"],
  [/\bgit ?hub\b/gi, "GitHub"],
  [/\bpost ?gres\b/gi, "Postgres"],
  [/\btailwind\b/gi, "Tailwind"],
  [/\buse (effect|state|memo|ref|callback|context) hook\b/gi, "use$1 hook"],
  [/\b(against|into|onto|on|from|to|with) maine\b/gi, "$1 main"],
];

/** Only fixes that can't be right as they are: the agent copes with the rest. */
export function fixCodingWords(text: string): string {
  const fixed = HEARD.reduce((t, [heard, said]) => t.replace(heard, said), text)
    .replace(/\buse(effect|state|memo|ref|callback|context) hook\b/g, (_, name: string) => {
      return `use${name[0]?.toUpperCase()}${name.slice(1)} hook`;
    })
    .trim();
  // Taking out an “um” can take the capital with it.
  return /^[A-Z]/.test(text.trim()) ? fixed.replace(/^[a-z]+(?=[\s,.]|$)/, capital) : fixed;
}

const KEPT = new Set(["pnpm", "npm"]);
const capital = (word: string) =>
  KEPT.has(word) ? word : `${word[0]?.toUpperCase()}${word.slice(1)}`;

/** Puts words in a text, with spaces where they're missing. */
export function insertWords(before: string, words: string, after: string) {
  if (!words) return { text: before + after, caret: before.length };
  const start = before && !/\s$/.test(before) ? `${before} ` : before;
  const end = after && !/^[\s.,;:!?)]/.test(after) ? ` ${after}` : after;
  return { text: start + words + end, caret: start.length + words.length };
}
