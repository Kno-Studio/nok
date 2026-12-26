import { readJson, writeJson } from "@/lib/store";

const KEY = "nok.recentCommands";
const KEPT = 20;

/** Ids of the commands run from the palette, newest first. */
export const recentCommands = () => readJson<string[]>(KEY, []);

export const noteCommand = (id: string) => writeJson(KEY, withNewest(recentCommands(), id));

export const withNewest = (ids: string[], id: string) =>
  [id, ...ids.filter((other) => other !== id)].slice(0, KEPT);

/** Used commands first, newest at the top. The rest keep their order. */
export function byRecent<T extends { id: string }>(commands: T[], ids: string[]): T[] {
  const place = ({ id }: T) => (ids.includes(id) ? ids.indexOf(id) : ids.length);
  return commands.toSorted((a, b) => place(a) - place(b));
}
