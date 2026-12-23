import type { AgentModel } from "@nok/contracts";

const MAX_AGE_MS = 10 * 60 * 1000;

/**
 * Keeps an agent's model list for a while, and asks again at once when its CLI changes version.
 * A failed refresh keeps the list it had.
 */
export function cachedModels(
  list: () => Promise<AgentModel[]>,
  { maxAgeMs = MAX_AGE_MS, now = Date.now }: { maxAgeMs?: number; now?: () => number } = {},
): (version: string) => Promise<AgentModel[]> {
  interface Kept {
    version: string;
    at: number;
    models: Promise<AgentModel[]>;
  }
  let kept: Kept | undefined;
  return (version) => {
    if (kept?.version === version && now() - kept.at < maxAgeMs) return kept.models;
    const before = kept?.version === version ? kept : undefined;
    const entry: Kept = {
      version,
      at: now(),
      models: list()
        .catch((): AgentModel[] => [])
        .then((models) => {
          if (models.length > 0) return models;
          if (kept === entry) kept = before;
          return before?.models ?? models;
        }),
    };
    kept = entry;
    return entry.models;
  };
}
