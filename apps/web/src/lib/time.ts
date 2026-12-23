const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export function age(at: number, now = Date.now()): string {
  const d = Math.max(0, now - at);
  if (d < MIN) return "now";
  if (d < HOUR) return `${Math.floor(d / MIN)}m`;
  if (d < DAY) return `${Math.floor(d / HOUR)}h`;
  return `${Math.floor(d / DAY)}d`;
}

export function timeAgo(at: number, now = Date.now()): string {
  const since = age(at, now);
  return since === "now" ? "Just now" : `${since} ago`;
}

export const fullTime = (at: number) =>
  new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export function clock(at: number): string {
  return new Date(at)
    .toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    .toLowerCase();
}

/** "today", "tomorrow", or a weekday and date. */
export function day(at: number, now = Date.now()): string {
  const midnight = new Date(now).setHours(24, 0, 0, 0);
  if (at < midnight) return "today";
  if (at < midnight + DAY) return "tomorrow";
  return `on ${new Date(at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}`;
}

export function until(at: number, now = Date.now()): string {
  const minutes = Math.ceil(Math.max(0, at - now) / MIN);
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`;
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}
