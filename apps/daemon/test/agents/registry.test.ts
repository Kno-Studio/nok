import type { AgentStatus } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import type { Agent } from "../../src/adapters/types.ts";
import { createAgentRegistry } from "../../src/agents/registry.ts";

const ready: AgentStatus = {
  installed: true,
  version: "1.0.0",
  signedIn: true,
  message: null,
  fix: null,
  update: null,
  models: [],
  plan: null,
  reportsLimits: true,
};
const session = (agent: string, updatedAt: number) => ({
  agent,
  id: `${agent}-1`,
  cwd: "/shop-api",
  title: "Fix cart",
  updatedAt,
});
const fake = (id: string, rest: Partial<Agent> = {}): Agent => ({
  id,
  runTurn: async function* () {},
  status: async () => ready,
  ...rest,
});

describe("agent registry", () => {
  it("lists every agent in order, and one that fails doesn't hide the rest", async () => {
    const broken = fake("beta", { status: () => Promise.reject(new Error("no answer")) });
    const status = await createAgentRegistry([fake("zeta"), broken, fake("alpha")]).status();
    expect(Object.keys(status)).toEqual(["zeta", "beta", "alpha"]);
    expect(status.beta).toMatchObject({ installed: false, message: "no answer" });
    expect(status.alpha).toEqual(ready);
  });

  it("merges sessions, newest first, from the agents that keep any", async () => {
    const agents = [
      fake("alpha", {
        sessions: async () => [session("alpha", 1)],
        summary: async () => ({ sessions: 1, projects: 1 }),
        skillsDir: "/skills/alpha",
      }),
      fake("beta", { sessions: async () => [session("beta", 2)] }),
      fake("gamma", {
        sessions: () => Promise.reject(new Error("no answer")),
        summary: () => Promise.reject(new Error("no answer")),
      }),
    ];
    const { history, skillDirs } = createAgentRegistry(agents);
    expect((await history.sessions()).map((s) => s.agent)).toEqual(["beta", "alpha"]);
    expect((await history.summary()).agents).toEqual([
      { agent: "alpha", sessions: 1, projects: 1 },
      { agent: "gamma", sessions: 0, projects: 0 },
    ]);
    expect(skillDirs).toEqual({ alpha: "/skills/alpha" });
  });
});
