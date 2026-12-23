const LOCAL_NAME = /^(localhost|.+\.localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/i;
const LOCAL_ADDRESS =
  /^(localhost|[\w.-]+\.localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(:\d+)?([/?#]|$)/i;

/** A page served by this computer. */
export function isLocalUrl(url: string): boolean {
  return URL.canParse(url) && LOCAL_NAME.test(new URL(url).hostname);
}

/** What someone typed as an address, as a full http(s) URL; null when it isn't one. */
export function toWebUrl(address: string): string | null {
  const typed = address.trim();
  if (!typed || /\s/.test(typed)) return null;
  const local = LOCAL_ADDRESS.test(typed);
  const full = /^https?:\/\//i.test(typed) ? typed : `${local ? "http" : "https"}://${typed}`;
  if (!URL.canParse(full)) return null;
  const { protocol, hostname, href, username, password } = new URL(full);
  if (protocol !== "http:" && protocol !== "https:") return null;
  if (username || password) return null;
  return local || hostname.includes(".") || LOCAL_NAME.test(hostname) ? href : null;
}
