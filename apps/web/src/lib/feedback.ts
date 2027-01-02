const NEW_ISSUE = "https://github.com/Kno-Studio/nok/issues/new";
/** GitHub turns down links much longer than this. */
export const MAX_URL = 8_000;
const MAX_TITLE = 80;

/** What the issue says, word for word. */
export function feedbackBody(text: string, debugInfo: string | null): string {
  const said = text.trim();
  return debugInfo ? `${said}\n\n\`\`\`\n${debugInfo}\n\`\`\`` : said;
}

/** A link to a filled-in issue, or null when it's too long for one. */
export function feedbackUrl(text: string, debugInfo: string | null): string | null {
  const title = (text.trim().split("\n")[0] ?? "").slice(0, MAX_TITLE);
  const url = new URL(NEW_ISSUE);
  url.searchParams.set("title", title);
  url.searchParams.set("body", feedbackBody(text, debugInfo));
  return url.href.length > MAX_URL ? null : url.href;
}
