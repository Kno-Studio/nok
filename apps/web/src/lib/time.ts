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

export function clock(at: number): string {
  return new Date(at)
    .toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    .toLowerCase();
}

export function until(at: number, now = Date.now()): string {
  const d = Math.max(0, at - now);
  const h = Math.floor(d / HOUR);
  const m = Math.ceil((d % HOUR) / MIN);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
