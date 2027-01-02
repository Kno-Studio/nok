/** A point in the frame's own window. */
export interface Spot {
  x: number;
  y: number;
  /** The page scrolled to get there. */
  moved?: boolean;
}

/** What a field needs next: nothing, or the text typed as keys. */
export type Filled = "done" | "type";

export interface PageAnswers {
  read: { lines: string[]; count: number };
  /** Null when the element takes no room, so it was clicked by script if that was asked. */
  spot: Spot | null;
  fill: Filled;
  focus: null;
  has: boolean;
  size: { width: number; height: number };
}

/**
 * Runs inside a frame, in a world of its own that the page's scripts can't reach. It is sent
 * over as text, so it can use nothing from outside itself.
 */
export type PageTask =
  /** `start` is how many numbers the frames before this one used. */
  | { kind: "read"; start: number }
  | { kind: "spot"; ref: number; scroll: boolean; orClick: boolean }
  | { kind: "fill"; ref: number; text: string }
  | { kind: "focus"; ref: number }
  | { kind: "has"; text: string }
  | { kind: "size" };

/** Stands for an embedded frame in the lines of `read`, followed by its place in the list. */
export const FRAME_MARK = "\u0000";

export function pageScript(task: PageTask, origin: string | null, mark: string): unknown {
  const world = globalThis as unknown as { nokRefs?: Element[]; nokFrames?: Element[] };
  if (origin !== null && self.origin !== origin) throw new Error("The page moved to another site.");

  const clean = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

  const read = (start: number) => {
    const refs: Element[] = [];
    const frames: Element[] = [];
    world.nokRefs = refs;
    world.nokFrames = frames;
    const lines: string[] = [];
    let line = "";
    const flush = () => {
      if (line.trim()) lines.push(line.trim());
      line = "";
    };
    const actions =
      "a[href],button,input,select,textarea,summary,[contenteditable=''],[contenteditable=true],[onclick]," +
      ["button", "link", "checkbox", "radio", "tab", "switch", "option", "combobox", "menuitem"]
        .map((role) => `[role=${role}]`)
        .join(",");
    /** A label often wraps its field; the field's own text isn't part of the name. */
    const labelText = (label: Element | undefined, el: Element) =>
      clean(
        [...(label?.childNodes ?? [])]
          .filter((node) => !node.contains(el))
          .map((node) => node.textContent)
          .join(" "),
      );
    const nameOf = (el: Element) => {
      const by = el.getAttribute("aria-labelledby");
      const labelled = by && clean(document.getElementById(by.split(" ")[0] ?? "")?.textContent);
      const labels = (el as HTMLInputElement).labels;
      return (
        clean(el.getAttribute("aria-label")) ||
        labelled ||
        labelText(labels?.[0], el) ||
        clean(el.getAttribute("placeholder")) ||
        clean(el.getAttribute("title")) ||
        clean(el.getAttribute("name"))
      );
    };
    const describe = (el: Element): string => {
      const off = el.matches(":disabled,[aria-disabled=true]") ? ", disabled" : "";
      if (el instanceof HTMLSelectElement) {
        const options = [...el.options].slice(0, 30).map((o) => clean(o.text));
        return `list "${nameOf(el)}" = "${clean(el.selectedOptions[0]?.text)}" of ${options.join(" | ")}${off}`;
      }
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        const { type, value } = el;
        if (type === "checkbox" || type === "radio") {
          return `${type} "${nameOf(el)}"${(el as HTMLInputElement).checked ? ", on" : ", off"}${off}`;
        }
        if (type === "submit" || type === "button" || type === "reset") {
          return `button "${clean(value) || nameOf(el) || type}"${off}`;
        }
        const shown = type === "password" ? (value ? "(hidden)" : "") : clean(value).slice(0, 200);
        return `field "${nameOf(el)}" (${type}) = "${shown}"${off}`;
      }
      const role = el.getAttribute("role") ?? (el.tagName === "A" ? "link" : "button");
      const image = clean(el.querySelector("img[alt]")?.getAttribute("alt"));
      // biome-ignore lint/performance/useDomNodeTextContent: only what shows, spaced as it shows.
      const words = clean((el as HTMLElement).innerText) || nameOf(el) || image;
      const on = ["aria-checked", "aria-selected", "aria-expanded", "aria-current"]
        .filter((a) => el.hasAttribute(a) && el.getAttribute(a) !== "false")
        .map((a) => `, ${a.slice(5)}`)
        .join("");
      return `${(el as HTMLElement).isContentEditable ? "editor" : role} "${words.slice(0, 200)}"${on}${off}`;
    };
    const visit = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = clean(node.textContent);
        if (text) line += `${line && !line.endsWith(" ") ? " " : ""}${text}`;
        return;
      }
      if (!(node instanceof Element)) return;
      if (/^(script|style|noscript|template|svg|canvas|video|audio)$/i.test(node.tagName)) return;
      if (!node.checkVisibility({ visibilityProperty: true })) {
        // A box of its own can be missing while what it holds shows.
        if (getComputedStyle(node).display !== "contents") return;
      }
      if (node.matches(actions)) {
        flush();
        refs.push(node);
        lines.push(`[${start + refs.length}] ${describe(node)}`);
        return;
      }
      if (node instanceof HTMLIFrameElement) {
        flush();
        lines.push(mark + (frames.push(node) - 1));
        return;
      }
      if (node instanceof HTMLImageElement) {
        if (node.alt) line += ` (image: ${clean(node.alt)})`;
        return;
      }
      const inline = getComputedStyle(node).display.startsWith("inline");
      if (!inline) flush();
      const heading = /^H([1-6])$/.exec(node.tagName);
      if (heading) line = `${"#".repeat(Number(heading[1]))} `;
      for (const child of (node.shadowRoot ?? node).childNodes) visit(child);
      if (!inline) flush();
    };
    if (document.body) visit(document.body);
    flush();
    return { lines, count: refs.length };
  };

  const find = (ref: number): HTMLElement => {
    const el = world.nokRefs?.[ref - 1];
    if (!el?.isConnected) throw new Error("That's no longer on the page. Read it again.");
    if (el.matches(":disabled")) throw new Error("That's disabled.");
    return el as HTMLElement;
  };

  const shown = (el: Element) => {
    const boxes = [...el.getClientRects()].filter((b) => b.width > 0 && b.height > 0);
    return boxes[0];
  };

  const spot = (ref: number, scroll: boolean, orClick: boolean) => {
    const el = find(ref);
    // The real checkbox is often hidden behind a drawn one, in its label.
    const label = [...((el as HTMLInputElement).labels ?? [])].find(shown);
    const target = shown(el) ? el : label;
    if (!target) {
      if (orClick) el.click();
      return null;
    }
    const before = target.getBoundingClientRect();
    if (scroll) target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    const box = shown(target) as DOMRect;
    const x = (Math.max(box.left, 0) + Math.min(box.right, innerWidth)) / 2;
    const y = (Math.max(box.top, 0) + Math.min(box.bottom, innerHeight)) / 2;
    const hit = (target.getRootNode() as Document | ShadowRoot).elementFromPoint(x, y);
    const own = hit && (target.contains(hit) || hit.contains(target) || label?.contains(hit));
    if (!own) {
      // biome-ignore lint/performance/useDomNodeTextContent: only what shows.
      const over = hit && clean((hit as HTMLElement).innerText).slice(0, 80);
      throw new Error(
        `Something covers that${over ? `: "${over}"` : ""}. Close it or scroll, then read the page again.`,
      );
    }
    return { x, y, moved: box.top !== before.top || box.left !== before.left };
  };

  const changed = (el: Element, text: string) => {
    el.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, data: text }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };

  /** Empties a field for the keys to come, or fills in one that keys can't. */
  const fill = (ref: number, text: string) => {
    const el = find(ref);
    el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    if (el instanceof HTMLSelectElement) {
      const wanted = clean(text).toLowerCase();
      const option = [...el.options].find(
        (o) => clean(o.text).toLowerCase() === wanted || o.value.toLowerCase() === wanted,
      );
      if (!option) throw new Error(`The list has no "${text}".`);
      el.value = option.value;
      changed(el, text);
      return "done";
    }
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      if (el.type === "file") throw new Error("That takes files. Use nok_browser_upload.");
      if (/^(checkbox|radio|submit|button|reset|image)$/.test(el.type)) {
        throw new Error("That isn't a field to type in.");
      }
      el.focus();
      if (/^(date|time|datetime-local|month|week|color|range)$/.test(el.type)) {
        // The setter of the class, because frameworks put their own on the element.
        const own = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
        own?.set?.call(el, text);
        changed(el, text);
        return "done";
      }
      el.select();
      return "type";
    }
    if (!el.isContentEditable) throw new Error("That isn't a field to type in.");
    el.focus();
    getSelection()?.selectAllChildren(el);
    return "type";
  };

  switch (task.kind) {
    case "read":
      return read(task.start);
    case "spot":
      return spot(task.ref, task.scroll, task.orClick);
    case "fill":
      return fill(task.ref, task.text);
    case "focus":
      find(task.ref).focus();
      return null;
    case "has":
      // biome-ignore lint/performance/useDomNodeTextContent: only what shows.
      return clean(document.body?.innerText).toLowerCase().includes(clean(task.text).toLowerCase());
    case "size":
      return { width: innerWidth, height: innerHeight };
  }
}
