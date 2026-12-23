import { describe, expect, it } from "vitest";
import { effortName, effortStops, liveWindows, splitModels } from "./agents";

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
