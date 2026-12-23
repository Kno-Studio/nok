import { describe, expect, it } from "vitest";
import { listClaudeModels, MODELS_ARGS } from "../../src/adapters/claude/models.ts";
import { cachedModels } from "../../src/agents/models.ts";
import { fakeSpawn } from "../helpers/fake-process.ts";

const reply = (models: unknown[]) =>
  `${[
    JSON.stringify({ type: "system", subtype: "hook_started" }),
    JSON.stringify({
      type: "control_response",
      response: {
        subtype: "success",
        request_id: "models",
        response: {
          models,
          account: { email: "someone@example.com" },
        },
      },
    }),
  ].join("\n")}\n`;

describe("listClaudeModels", () => {
  it("asks Claude Code with hooks and MCP servers off, and reads only the models", async () => {
    const spawn = fakeSpawn({
      hang: true,
      stdout: reply([
        {
          value: "default",
          displayName: "Default (recommended)",
          description: "Opus 5.5 · For complex work",
        },
        {
          value: "sonnet",
          displayName: "Sonnet 5.5",
          description: "Most efficient",
          supportedEffortLevels: ["low", "high"],
        },
        { value: "claude-opus-4-8", displayName: "Opus 4.8", overflow: true },
      ]),
    });
    const models = await listClaudeModels({ spawn });
    expect(models).toEqual([
      { id: "default", label: "Default", description: "Opus 5.5 · For complex work", more: false },
      {
        id: "sonnet",
        label: "Sonnet 5.5",
        description: "Most efficient",
        more: false,
        efforts: ["low", "high"],
      },
      { id: "claude-opus-4-8", label: "Opus 4.8", description: null, more: true },
    ]);
    expect(JSON.stringify(models)).not.toContain("someone@example.com");
    const call = spawn.calls[0];
    expect(call?.args).toEqual(MODELS_ARGS);
    expect(call?.args.join(" ")).toContain(
      '--settings {"disableAllHooks":true} --strict-mcp-config',
    );
    expect(JSON.parse(call?.stdin ?? "")).toMatchObject({ request: { subtype: "initialize" } });
    expect(call?.signals).toEqual(["SIGTERM"]);
  });

  it("gives an empty list when Claude Code exits, is missing or doesn't answer", async () => {
    expect(await listClaudeModels({ spawn: fakeSpawn({ stdout: "not json\n" }) })).toEqual([]);
    const spawnError = Object.assign(new Error("spawn claude ENOENT"), { code: "ENOENT" });
    expect(await listClaudeModels({ spawn: fakeSpawn({ spawnError }) })).toEqual([]);
    expect(await listClaudeModels({ spawn: fakeSpawn({ hang: true }), timeoutMs: 20 })).toEqual([]);
  });
});

describe("cachedModels", () => {
  it("keeps a good answer and asks again after a failed one", async () => {
    const answers = [[], [{ id: "sonnet", label: "Sonnet", description: null, more: false }]];
    let asked = 0;
    let broken = true;
    const get = cachedModels(async () => {
      if (broken) throw new Error("timed out");
      return answers[asked++] ?? [];
    });
    expect(await get("1.0.0")).toEqual([]);
    broken = false;
    expect(await get("1.0.0")).toEqual([]);
    expect(await get("1.0.0")).toHaveLength(1);
    expect(await get("1.0.0")).toHaveLength(1);
    expect(asked).toBe(2);
  });

  it("asks again when the CLI is updated or the list is old, and keeps it if that fails", async () => {
    const model = (id: string) => [{ id, label: id, description: null, more: false }];
    const answers = [model("a"), model("b"), [], model("c")];
    let time = 0;
    const get = cachedModels(async () => answers.shift() ?? [], {
      maxAgeMs: 100,
      now: () => time,
    });
    expect(await get("1.0.0")).toEqual(model("a"));
    expect(await get("1.1.0")).toEqual(model("b"));
    time = 100;
    expect(await get("1.1.0")).toEqual(model("b"));
    expect(await get("1.1.0")).toEqual(model("c"));
  });
});
