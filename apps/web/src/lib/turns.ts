import type { TranscriptItem } from "@nok/client-runtime";
import { readTerminalReport } from "@nok/contracts";

export interface Turn {
  id: string;
  /** What the user asked, on one line. */
  title: string;
  /** How the agent's first reply starts, without its Markdown marks. */
  preview: string;
}

const PREVIEW_LENGTH = 240;

function plain(markdown: string): string {
  return markdown
    .slice(0, PREVIEW_LENGTH * 2)
    .replace(/```\w*/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, PREVIEW_LENGTH);
}

/** One turn per user message, in order. */
export function turnsOf(items: TranscriptItem[]): Turn[] {
  const turns: Turn[] = [];
  items.forEach((item, index) => {
    const last = turns.at(-1);
    if (item.kind === "user") {
      const ran = readTerminalReport(item.text);
      const text = (ran ? `You ran ${ran.command}` : item.text)
        .slice(0, PREVIEW_LENGTH)
        .replace(/\s+/g, " ")
        .trim();
      const images = item.images.length;
      const title = text || (images === 1 ? "An image" : `${images} images`);
      turns.push({ id: `${index}-${item.id}`, title, preview: "" });
    } else if (item.kind === "assistant" && last && !last.preview) {
      last.preview = plain(item.text);
    }
  });
  return turns.map((t) => (t.preview ? t : { ...t, preview: "No reply yet." }));
}

/**
 * Where each turn starts, as a scroll offset. The last ones can start further down than the
 * thread scrolls, so they share the bottom.
 */
export const turnStarts = (tops: number[], maxScroll: number, gap: number) =>
  tops.map((top) => Math.max(0, Math.min(maxScroll, top - gap)));

/** The turn at a scroll offset, with how far through it as a fraction. */
export function positionAt(starts: number[], scrollTop: number): number {
  // Scroll offsets come rounded, so a turn scrolled to can read as a hair before its start.
  const turn = starts.findLastIndex((start) => start <= scrollTop + 1);
  const start = starts[turn];
  const next = starts[turn + 1];
  if (start === undefined) return 0;
  if (next === undefined) return turn;
  return turn + Math.max(0, scrollTop - start) / (next - start);
}

/** The scroll offset for a position between turns. */
export function scrollFor(starts: number[], position: number): number {
  const turn = Math.floor(position);
  const start = starts[turn] ?? 0;
  return start + ((starts[turn + 1] ?? start) - start) * (position - turn);
}
