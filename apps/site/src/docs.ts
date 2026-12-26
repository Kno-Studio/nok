import { type CollectionEntry, getCollection } from "astro:content";

export type Doc = CollectionEntry<"docs">;

export const docs = async (): Promise<Doc[]> =>
  (await getCollection("docs")).sort((a, b) => a.data.order - b.data.order);
