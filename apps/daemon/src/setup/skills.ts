import {
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
} from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import type { AgentId, AgentSkill } from "@nok/contracts";
import { skillsDir } from "../paths.ts";
import { rpcError } from "../rpc-error.ts";

export interface SkillOptions {
  /** Where each agent keeps the user's skills. */
  sources?: Record<AgentId, string>;
  home?: string;
}

const defaultSources = (): Record<AgentId, string> => ({
  claude: join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "skills"),
  codex: join(process.env.CODEX_HOME ?? join(homedir(), ".codex"), "skills"),
});

const exists = (path: string) =>
  lstat(path).then(
    () => true,
    () => false,
  );

/** `description:` from a SKILL.md header: one line, or the first line of a folded block. */
export function skillDescription(text: string): string | null {
  const header = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1];
  const match = header && /^description:[ \t]*(?:[>|][+-]?[ \t]*\r?\n[ \t]+)?(.+)$/m.exec(header);
  return match?.[1]?.trim().replace(/^(["'])(.*)\1$/, "$2") || null;
}

export async function listSkills({
  sources = defaultSources(),
  home,
}: SkillOptions = {}): Promise<AgentSkill[]> {
  const skills = await Promise.all(
    (Object.entries(sources) as [AgentId, string][]).map(async ([agent, dir]) => {
      const names = (await readdir(dir).catch(() => [])).filter((n) => !n.startsWith("."));
      const found = await Promise.all(
        names.sort().map(async (name): Promise<AgentSkill[]> => {
          const path = join(dir, name);
          const text = await readFile(join(path, "SKILL.md"), "utf8").catch(() => undefined);
          if (text === undefined) return [];
          const imported = await exists(join(skillsDir(home), name));
          return [{ agent, name, description: skillDescription(text), path, imported }];
        }),
      );
      return found.flat();
    }),
  );
  return skills.flat();
}

/** Copies the chosen skills. A name that's already there is left alone. */
export async function importSkills(
  paths: string[],
  options: SkillOptions = {},
): Promise<AgentSkill[]> {
  const known = new Map((await listSkills(options)).map((s) => [s.path, s]));
  const chosen = paths.map((path) => {
    const skill = known.get(path);
    if (!skill) throw rpcError("not_found", `${basename(path)} isn't one of your agents' skills.`);
    return skill;
  });
  const target = skillsDir(options.home);
  await mkdir(target, { recursive: true });
  for (const skill of chosen) {
    if (await exists(join(target, skill.name))) continue;
    // Copied beside the target and renamed, so a failed copy never looks imported.
    const staging = await mkdtemp(join(dirname(target), ".skill-"));
    try {
      await cp(await realpath(skill.path), join(staging, skill.name), {
        recursive: true,
        // A link inside a skill could point anywhere on disk.
        filter: async (from) => !(await lstat(from)).isSymbolicLink(),
      });
      await rename(join(staging, skill.name), join(target, skill.name));
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  }
  return listSkills(options);
}
