/**
 * How well a palette entry matches, 0 for not at all. Every word has to appear somewhere, and
 * one that starts a word counts for more.
 */
export function paletteScore(text: string, search: string): number {
  const haystack = text.toLowerCase();
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  let score = 1;
  for (const word of words) {
    const at = haystack.indexOf(word);
    if (at === -1) return 0;
    if (at > 0) score *= haystack.includes(` ${word}`) ? 0.9 : 0.5;
  }
  return score;
}
