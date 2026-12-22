import { isLocalUrl } from "@nok/contracts";

/**
 * Whether a page may load. Nok's own page is off limits: an agent could answer its own requests
 * there. Any local name counts, since localhost and 127.0.0.1 are the same server.
 */
export function mayOpen(url: string, appOrigins: readonly string[]): boolean {
  if (url === "about:blank") return true;
  if (!URL.canParse(url)) return false;
  const { protocol, port, origin } = new URL(url);
  if (protocol !== "http:" && protocol !== "https:") return false;
  return !appOrigins.some(
    (app) => app === origin || (isLocalUrl(app) && isLocalUrl(url) && new URL(app).port === port),
  );
}
