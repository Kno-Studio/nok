import { desktopBridge } from "@nok/client-runtime";
import { createStore, useStore } from "@/lib/store";

const EVERY_MS = 4 * 60 * 60 * 1000;

const store = createStore<{ version: string | null; later: string | null }>({
  version: null,
  later: null,
});

/** The newer version to tell the user about, if any. */
export const useUpdate = () => useStore(store, (s) => (s.version === s.later ? null : s.version));

/** Hides this version until Nok opens again. */
export const updateLater = () => store.set((s) => ({ later: s.version }));

/** Looks now and every few hours. Being offline isn't worth a message. */
export function watchUpdates(): () => void {
  const find = desktopBridge()?.findUpdate;
  if (!find) return () => {};
  const look = () =>
    find().then(
      (version) => store.set({ version }),
      () => {},
    );
  void look();
  const timer = setInterval(look, EVERY_MS);
  return () => clearInterval(timer);
}
