import { useSyncExternalStore } from "react";

/** A minimal external store: immutable state, shallow-merge updates, subscribe for React. */
export interface Store<T> {
  get(): T;
  set(patch: Partial<T> | ((state: T) => Partial<T>)): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(patch) {
      const next = typeof patch === "function" ? patch(state) : patch;
      state = { ...state, ...next };
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Selectors must return stored values or primitives, never fresh objects. */
export function useStore<T, S>(store: Pick<Store<T>, "get" | "subscribe">, select: (s: T) => S): S {
  return useSyncExternalStore(store.subscribe, () => select(store.get()));
}

export function readJson<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}

export const writeJson = (key: string, value: unknown) =>
  localStorage.setItem(key, JSON.stringify(value));

/** Sets a key and moves it to the end, dropping the oldest past `max`. */
export function setRecent<T>(all: Record<string, T>, key: string, value: T, max = 100) {
  const { [key]: _, ...rest } = all;
  return Object.fromEntries([...Object.entries(rest), [key, value] as const].slice(-max));
}
