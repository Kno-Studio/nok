import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const changelog = defineCollection({
  loader: glob({
    pattern: "*.md",
    base: "./src/content/changelog",
    generateId: ({ entry }) => entry.replace(/\.md$/, ""),
  }),
  schema: z.object({ version: z.string(), date: z.coerce.date(), megabytes: z.number() }),
});

export const collections = { changelog };
