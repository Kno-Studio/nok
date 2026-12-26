export interface Part {
  title: string;
  html: string;
}

/** Splits rendered Markdown at its headings, so each part can be laid out on its own. */
export function split(html: string, level: 2 | 3): { before: string; parts: Part[] } {
  const [before = "", ...rest] = html.split(new RegExp(`<h${level}[^>]*>`));
  const parts = rest.map((part) => {
    const [title = "", body = ""] = part.split(`</h${level}>`);
    return { title, html: body.trim() };
  });
  return { before: before.trim(), parts };
}
