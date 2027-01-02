import type { Pointed } from "@nok/client-runtime";
import { nativeImage } from "electron";
import { type Described, describeArea, describeElement } from "./describe.ts";
import type { Devtools } from "./devtools.ts";
import type { Reader } from "./page.ts";

const MAX_WIDTH = 1000;
/** Some of what's around it, so the picture says where it is. */
const MARGIN = 40;
const HIGHLIGHT = {
  showInfo: true,
  contentColor: { r: 88, g: 148, b: 255, a: 0.25 },
  borderColor: { r: 88, g: 148, b: 255, a: 1 },
};

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const short = (value: unknown, max: number) => String(value ?? "").slice(0, max);

/** Lets the user click something on a page, or draw around it, and says what it is. */
export function createPointer(devtools: Devtools, reader: Reader, url: () => string) {
  let finish: ((found: Promise<Pointed> | null) => void) | undefined;

  const mode = (name: string) =>
    devtools.tellAll("Overlay.setInspectMode", { mode: name, highlightConfig: HIGHLIGHT });

  async function picture(box: Box): Promise<string | null> {
    const { data } = await devtools.send<{ data: string }>("Page.captureScreenshot");
    const full = nativeImage.createFromBuffer(Buffer.from(data, "base64"));
    const { width, height } = full.getSize();
    const view = await reader.viewport();
    const scale = width / view.width;
    const x = Math.max(0, Math.round((box.x - MARGIN) * scale));
    const y = Math.max(0, Math.round((box.y - MARGIN) * scale));
    const right = Math.min(width, Math.round((box.x + box.width + MARGIN) * scale));
    const bottom = Math.min(height, Math.round((box.y + box.height + MARGIN) * scale));
    if (right - x < 1 || bottom - y < 1) return null;
    const part = full.crop({ x, y, width: right - x, height: bottom - y });
    const image = part.getSize().width > MAX_WIDTH ? part.resize({ width: MAX_WIDTH }) : part;
    return image.toJPEG(85).toString("base64");
  }

  /** The page gives these, so they're cut to size. */
  async function pointed(found: Described, box: Box): Promise<Pointed> {
    return {
      url: url(),
      label: short(found.label, 120),
      selector: short(found.selector, 400),
      html: short(found.html, 1500),
      styles: short(found.styles, 600),
      components: short(found.components, 300),
      image: await picture(box).catch(() => null),
    };
  }

  async function element(backendNodeId: number, session?: string): Promise<Pointed> {
    const { object } = await devtools.send<{ object: { objectId: string } }>(
      "DOM.resolveNode",
      { backendNodeId },
      session,
    );
    const found = await devtools.callOn<Described>(
      object.objectId,
      session,
      describeElement.toString(),
    );
    const corner = await reader.fromSession(session, found.box).catch(() => found.box);
    return pointed(found, { ...found.box, ...corner });
  }

  async function area(box: Box): Promise<Pointed> {
    const found = await reader.evaluate<Described & { left: number; top: number }>(
      `(${describeArea})(${JSON.stringify(box)}, ${describeElement})`,
    );
    return pointed(found, { ...box, x: box.x - found.left, y: box.y - found.top });
  }

  devtools.on("Overlay.inspectNodeRequested", ({ backendNodeId }, session) => {
    if (finish) pick(() => element(backendNodeId as number, session));
  });
  devtools.on("Overlay.screenshotRequested", ({ viewport }) => {
    if (finish) pick(() => area(viewport as Box));
  });
  devtools.on("Overlay.inspectModeCanceled", () => stop());

  function pick(describe: () => Promise<Pointed>) {
    const done = finish;
    finish = undefined;
    // The highlight would be in the picture.
    done?.(mode("none").then(describe));
  }

  function stop() {
    const done = finish;
    finish = undefined;
    if (!done) return;
    mode("none").catch(() => {});
    done(null);
  }

  return {
    stop,
    async start(what: "element" | "area"): Promise<Pointed | null> {
      stop();
      const found = new Promise<Pointed | null>((resolve) => {
        finish = (answer) => resolve(answer);
      });
      await devtools.tellAll("DOM.enable", {});
      await devtools.tellAll("Overlay.enable", {});
      await mode(what === "area" ? "captureAreaScreenshot" : "searchForNode");
      return found;
    },
  };
}
