import { type CollectionEntry, getCollection } from "astro:content";

type Release = CollectionEntry<"changelog">;

const byVersion = (a: Release, b: Release) =>
  b.data.version.localeCompare(a.data.version, "en", { numeric: true });

/** Newest first. The Download buttons point at the first one. */
export async function releases(): Promise<[Release, ...Release[]]> {
  const [latest, ...older] = (await getCollection("changelog")).sort(byVersion);
  if (!latest) throw new Error("The changelog has no releases.");
  return [latest, ...older];
}
