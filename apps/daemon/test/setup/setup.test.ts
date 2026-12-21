import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findMemoryFiles } from "../../src/setup/memory-files.ts";
import { importSkills, listSkills, skillDescription } from "../../src/setup/skills.ts";
import { tempDir } from "../helpers/git-repo.ts";

function skill(dir: string, name: string, text: string) {
  mkdirSync(join(dir, name, "scripts"), { recursive: true });
  writeFileSync(join(dir, name, "SKILL.md"), text);
  writeFileSync(join(dir, name, "scripts", "run.sh"), "echo hi\n");
  return join(dir, name);
}

function setUp() {
  const claude = join(tempDir(), "skills");
  const codex = join(tempDir(), "skills");
  const home = tempDir();
  return { claude, codex, home, options: { sources: { claude, codex }, home } };
}

describe("memory files", () => {
  it("finds CLAUDE.md and AGENTS.md at each repo's root, once", async () => {
    const root = join(tempDir(), "shop-api");
    mkdirSync(root);
    writeFileSync(join(root, "CLAUDE.md"), "# Shop API\nUse tabs.\n");
    writeFileSync(join(root, "AGENTS.md"), "x".repeat(5_000));
    const files = await findMemoryFiles([root, root, "/nowhere"]);
    expect(files.map((f) => [f.repo, f.file])).toEqual([
      ["shop-api", "CLAUDE.md"],
      ["shop-api", "AGENTS.md"],
    ]);
    expect(files[0]?.preview).toBe("# Shop API\nUse tabs.");
    expect(files[1]?.preview).toHaveLength(2_000);
  });
});

describe("skills", () => {
  it("reads a description on one line, quoted or folded", () => {
    expect(skillDescription("---\nname: a\ndescription: Ships it.\n---\n")).toBe("Ships it.");
    expect(skillDescription('---\ndescription: "Ships: it."\n---\n')).toBe("Ships: it.");
    expect(skillDescription("---\ndescription: >-\n  Ships it\n  fast.\n---\n")).toBe("Ships it");
    expect(skillDescription("description: not a header")).toBeNull();
  });

  it("lists both agents' skills and copies only the chosen ones", async () => {
    const { claude, codex, home, options } = setUp();
    const release = skill(claude, "release", "---\ndescription: Cuts a release.\n---\n");
    skill(codex, "review", "Review things.");
    mkdirSync(join(claude, "not-a-skill"), { recursive: true });

    expect(await listSkills(options)).toEqual([
      {
        agent: "claude",
        name: "release",
        description: "Cuts a release.",
        path: release,
        imported: false,
      },
      {
        agent: "codex",
        name: "review",
        description: null,
        path: join(codex, "review"),
        imported: false,
      },
    ]);

    const after = await importSkills([release], options);
    expect(after.map((s) => [s.name, s.imported])).toEqual([
      ["release", true],
      ["review", false],
    ]);
    const copy = join(home, ".nok", "skills", "release");
    expect(readFileSync(join(copy, "scripts", "run.sh"), "utf8")).toBe("echo hi\n");
    expect(existsSync(join(home, ".nok", "skills", "review"))).toBe(false);
  });

  it("refuses a path that isn't a listed skill, and copies nothing", async () => {
    const { claude, home, options } = setUp();
    const release = skill(claude, "release", "x");
    await expect(importSkills([release, "/etc"], options)).rejects.toThrow(/etc isn't one/);
    expect(existsSync(join(home, ".nok", "skills", "release"))).toBe(false);
  });

  it("leaves out links inside a skill, and keeps a copy the user edited", async () => {
    const { claude, home, options } = setUp();
    const release = skill(claude, "release", "x");
    symlinkSync("/etc/hosts", join(release, "hosts"));
    await importSkills([release], options);
    const copy = join(home, ".nok", "skills", "release");
    expect(existsSync(join(copy, "hosts"))).toBe(false);
    writeFileSync(join(copy, "SKILL.md"), "mine");
    await importSkills([release], options);
    expect(readFileSync(join(copy, "SKILL.md"), "utf8")).toBe("mine");
  });
});
