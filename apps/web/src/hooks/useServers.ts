import type { DevServer } from "@nok/contracts";
import { useEffect, useState } from "react";
import { getSession } from "@/state/session";
import type { Scope } from "@/state/workbench";

const EVERY_MS = 3000;

/** The web servers running from the repos here, kept up to date while `on`. Null until known. */
export function useServers({ spaceId, threadId }: Scope, on: boolean): DevServer[] | null {
  const [servers, setServers] = useState<DevServer[] | null>(null);
  useEffect(() => {
    if (!on) return;
    let timer = 0;
    let gone = false;
    const look = async () => {
      const found = await getSession()
        .request("servers.list", { spaceId, threadId })
        .catch(() => null);
      if (gone) return;
      if (found) setServers(found.servers);
      timer = window.setTimeout(look, EVERY_MS);
    };
    void look();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [spaceId, threadId, on]);
  return servers;
}
