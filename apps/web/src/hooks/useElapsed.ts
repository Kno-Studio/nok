import { useEffect, useState } from "react";
import { formatElapsed } from "@/lib/elapsed";

/** Live "1m 12s" since `startedAt`, ticking once a second. Null when not running. */
export function useElapsed(startedAt: number | null): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);
  return startedAt === null ? null : formatElapsed(now - startedAt);
}
