import { afterEach, describe, expect, it, vi } from "vitest";
import { initWindowButtons } from "./window-buttons";

function page(platform?: string) {
  let report: (fullScreen: boolean) => void = () => {};
  const root = { dataset: {} as Record<string, string>, style: { setProperty: vi.fn() } };
  vi.stubGlobal("document", { documentElement: root });
  vi.stubGlobal("window", { outerWidth: 0, innerWidth: 1250, addEventListener: vi.fn() });
  vi.stubGlobal(
    "nok",
    platform && {
      app: { platform },
      zoom: () => 0.8,
      onFullScreen: (listener: typeof report) => {
        report = listener;
        listener(false);
      },
    },
  );
  initWindowButtons();
  return { root, report: (fullScreen: boolean) => report(fullScreen) };
}

afterEach(() => vi.unstubAllGlobals());

describe("initWindowButtons", () => {
  it("insets the header on macOS, except in full screen", () => {
    const { root, report } = page("darwin");
    expect(root.dataset.windowButtons).toBe("inset");
    report(true);
    expect(root.dataset.windowButtons).toBeUndefined();
    report(false);
    expect(root.dataset.windowButtons).toBe("inset");
  });

  it("passes on the page zoom, which the buttons ignore", () => {
    expect(page("darwin").root.style.setProperty).toHaveBeenCalledWith("--nok-zoom", "0.800");
  });

  it("leaves the header alone in a browser and on other systems", () => {
    expect(page().root.dataset.windowButtons).toBeUndefined();
    expect(page("linux").root.dataset.windowButtons).toBeUndefined();
  });
});
