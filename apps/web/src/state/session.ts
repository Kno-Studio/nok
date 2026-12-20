import { createSession, desktopBridge, type Session, type SessionState } from "@nok/client-runtime";
import { DAEMON_DEFAULT_PORT } from "@nok/contracts";
import { useSyncExternalStore } from "react";

const DEFAULT_URL = `ws://127.0.0.1:${DAEMON_DEFAULT_PORT}`;

let session: Session | undefined;

/** One daemon session per page, created on first use. The desktop app supplies its daemon. */
export function getSession(): Session {
  const desktop = desktopBridge()?.daemon;
  session ??= createSession({
    url: desktop?.url ?? import.meta.env.VITE_NOK_DAEMON_URL ?? DEFAULT_URL,
    token: desktop?.token ?? import.meta.env.VITE_NOK_TOKEN,
    storage: localStorage,
  });
  return session;
}

/** Subscribes to a slice of the session. Selectors return stored values, not new objects. */
export function useNok<S>(select: (state: SessionState) => S): S {
  const s = getSession();
  return useSyncExternalStore(s.subscribe, () => select(s.getState()));
}
