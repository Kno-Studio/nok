import type { AgentStatus } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import {
  agentsStage,
  effortName,
  effortStops,
  liveWindows,
  pickerLabel,
  splitModels,
} from "./agents";

describe("liveWindows", () => {
  const window = (name: string, usedPercent: number | null, resetsAt: number | null) => ({
    window: name,
    usedPercent,
    resetsAt,
  });

  it("puts the fullest window first and drops those that reset or say nothing", () => {
    const windows = [
      window("5-hour", 38, 100),
      window("weekly", 60, null),
      window("weekly Opus", null, 200),
      window("monthly", 90, 50),
    ];
    expect(liveWindows(windows, 99).map((w) => w.window)).toEqual(["weekly", "5-hour"]);
    expect(liveWindows(windows, 100).map((w) => w.window)).toEqual(["weekly"]);
    expect(liveWindows(undefined)).toEqual([]);
  });
});

describe("agentsStage", () => {
  const status = (installed: boolean, signedIn = false) => ({ installed, signedIn }) as AgentStatus;

  it("says whether any agent can be used, and what's missing if not", () => {
    expect(agentsStage(null)).toBeNull();
    expect(agentsStage({ claude: status(false), codex: status(false) })).toBe("none");
    expect(agentsStage({ claude: status(false), codex: status(true) })).toBe("signed-out");
    expect(agentsStage({ claude: status(true), codex: status(true, true) })).toBe("ready");
  });
});

describe("splitModels", () => {
  const model = (id: string, more = false) => ({ id, label: id, description: null, more });
  const models = [model("default"), model("haiku"), model("old", true), model("older", true)];
  const ids = (selected: string | null) => {
    const { main, more } = splitModels(models, selected);
    return [main.map((m) => m.id), more.map((m) => m.id)];
  };

  it("keeps the selected model in the first list", () => {
    expect(ids("haiku")).toEqual([
      ["default", "haiku"],
      ["old", "older"],
    ]);
    expect(ids("old")).toEqual([["default", "haiku", "old"], ["older"]]);
    expect(ids("retired")).toEqual([
      ["default", "haiku", "retired"],
      ["old", "older"],
    ]);
    expect(ids(null)).toEqual([
      ["default", "haiku"],
      ["old", "older"],
    ]);
  });
});

describe("effortStops", () => {
  const model = { id: "m", label: "M", description: null, more: false, efforts: ["low", "xhigh"] };

  it("starts at the model's own default when the agent says what it is", () => {
    const known = { ...model, defaultEffort: "xhigh" };
    expect(effortStops(known, null)).toEqual({ stops: ["low", "xhigh"], at: 1 });
    expect(effortStops(known, "low").at).toBe(0);
  });

  it("offers Default as a stop when it doesn't", () => {
    expect(effortStops(model, null)).toEqual({ stops: [null, "low", "xhigh"], at: 0 });
    expect(effortStops(model, "xhigh").at).toBe(2);
    expect([null, "low", "xhigh"].map(effortName)).toEqual(["Default", "Low", "Extra high"]);
  });
});

describe("pickerLabel", () => {
  const model = { id: "m", label: "Sonnet", description: null, more: false };
  const levels = { ...model, efforts: ["low", "high"] };

  it("names the agent, model and effort, leaving out what the agent decides", () => {
    expect(pickerLabel("claude", "m", levels, "high")).toBe("Claude · Sonnet · High");
    expect(pickerLabel("claude", "m", levels, null)).toBe("Claude · Sonnet");
    expect(pickerLabel("claude", "m", { ...levels, defaultEffort: "low" }, null)).toBe(
      "Claude · Sonnet · Low",
    );
    expect(pickerLabel("claude", "default", { ...model, id: "default" }, null)).toBe("Claude");
  });
});
