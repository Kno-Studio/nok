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

const docs = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/docs" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    group: z.enum(["Start", "Use Nok", "Reference"]),
    order: z.number(),
  }),
});

export const collections = { changelog, docs };
