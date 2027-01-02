import type { ThreadState, TranscriptItem } from "./thread-store.ts";

const CREATES = /\bgh\s+pr\s+create\b/;
const PULL_URL = /https:\/\/[\w.-]+\/[\w.-]+\/[\w.-]+\/pull\/\d+/g;

const created = new WeakMap<TranscriptItem[], string[]>();

function printedLinks(items: TranscriptItem[]): string[] {
  const known = created.get(items);
  if (known) return known;
  const urls = items.flatMap((item) =>
    item.kind === "tools"
      ? item.calls.flatMap(({ input, result }) => {
          const command = (input as { command?: unknown } | null)?.command;
          if (typeof command !== "string" || !CREATES.test(command)) return [];
          return result && !result.isError ? (result.output.match(PULL_URL) ?? []) : [];
        })
      : [],
  );
  const unique = [...new Set(urls)];
  created.set(items, unique);
  return unique;
}

/** Links to the pull requests a thread's agent opened, from what `gh pr create` printed. */
export function createdPulls({ items, pulls }: Pick<ThreadState, "items" | "pulls">): string[] {
  const printed = printedLinks(items);
  return pulls.length === 0 ? printed : [...new Set([...pulls, ...printed])];
}
