import { z } from "zod";
import { runRg } from "./rg.ts";
import { type RepoRef, type TextResult, text } from "./types.ts";

export const searchInput = {
  query: z.string().min(1).describe("Text to find. Literal unless `regex` is true."),
  regex: z
    .boolean()
    .optional()
    .describe("Treat `query` as a regular expression (Rust regex syntax)."),
  glob: z
    .string()
    .optional()
    .describe("Only search paths matching this glob, e.g. `*.ts` or `src/**`."),
  maxResults: z
    .number()
    .int()
    .min(1)
    .max(500)
    .optional()
    .describe("Maximum matching lines (default 100)."),
};

const MAX_CHARS = 20_000;

/** nok_search: ripgrep across the turn's repos, honouring .gitignore. Paths are repo-relative. */
export async function search(
  repos: RepoRef[],
  { query, regex = false, glob, maxResults = 100 }: z.infer<z.ZodObject<typeof searchInput>>,
): Promise<TextResult> {
  const args = [
    "--line-number",
    "--no-heading",
    "--color",
    "never",
    "--max-columns",
    "300",
    "--max-columns-preview",
  ];
  if (!regex) args.push("--fixed-strings");
  if (glob) args.push("--glob", glob);
  args.push("--regexp", query, "--", ".");

  const out: string[] = [];
  let truncated = false;
  for (const repo of repos) {
    const left = maxResults - out.length;
    if (left <= 0) {
      truncated = true;
      break;
    }
    const result = await runRg(args, { cwd: repo.path, maxLines: left });
    if (result.error) return text(`Search failed in ${repo.name}: ${result.error}`, true);
    const prefix = repos.length > 1 ? `${repo.name}/` : "";
    for (const line of result.lines) out.push(prefix + line.replace(/^\.\//, ""));
    truncated ||= result.truncated;
  }

  if (out.length === 0) return text(`No matches for ${JSON.stringify(query)}.`);
  let body = out.join("\n");
  if (body.length > MAX_CHARS) {
    body = body.slice(0, body.lastIndexOf("\n", MAX_CHARS));
    truncated = true;
  }
  return text(truncated ? `${body}\n… more matches not shown; narrow the query or glob.` : body);
}
