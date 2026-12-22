/**
 * Runs inside the page, in a world of its own that the page's scripts can't reach. It is sent
 * over as text, so it can use nothing from outside itself.
 */
export type PageTask =
  | { kind: "read"; max: number }
  | { kind: "click"; ref: number }
  | { kind: "type"; ref: number; text: string; submit: boolean }
  | { kind: "show"; ref: number };

export function pageScript(task: PageTask, origin: string): string {
  const world = globalThis as unknown as { nokRefs?: Element[] };
  if (location.origin !== origin) throw new Error("The page moved to another site.");

  const clean = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

  const read = (max: number) => {
    const refs: Element[] = [];
    world.nokRefs = refs;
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
        lines.push(`[${refs.length}] ${describe(node)}`);
        return;
      }
      if (node instanceof HTMLIFrameElement) {
        flush();
        lines.push(`(frame: ${node.src})`);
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
    const text = lines.join("\n");
    return text.length > max ? `${text.slice(0, max)}\n… the rest is cut off` : text;
  };

  const find = (ref: number): HTMLElement => {
    const el = world.nokRefs?.[ref - 1];
    if (!el?.isConnected) throw new Error(`Nothing on the page is [${ref}] now. Read it again.`);
    if (el.matches(":disabled")) throw new Error(`[${ref}] is disabled.`);
    el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    return el as HTMLElement;
  };

  const press = (el: HTMLElement) => {
    const box = el.getBoundingClientRect();
    const at = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX: box.x + box.width / 2,
      clientY: box.y + box.height / 2,
    };
    const pointer = { ...at, pointerId: 1, pointerType: "mouse", isPrimary: true };
    el.dispatchEvent(new PointerEvent("pointerover", pointer));
    el.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, buttons: 1 }));
    el.dispatchEvent(new MouseEvent("mousedown", { ...at, buttons: 1 }));
    el.focus({ preventScroll: true });
    el.dispatchEvent(new PointerEvent("pointerup", pointer));
    el.dispatchEvent(new MouseEvent("mouseup", at));
    el.click();
  };

  const type = (el: HTMLElement, text: string) => {
    if (el instanceof HTMLSelectElement) {
      const wanted = clean(text).toLowerCase();
      const option = [...el.options].find(
        (o) => clean(o.text).toLowerCase() === wanted || o.value.toLowerCase() === wanted,
      );
      if (!option) throw new Error(`The list has no "${text}".`);
      el.value = option.value;
    } else if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      if (/^(checkbox|radio|file|submit|button|reset|image)$/.test(el.type)) {
        throw new Error("That isn't a field to type in.");
      }
      el.focus();
      // The setter of the class, because frameworks put their own on the element.
      const base = el instanceof HTMLInputElement ? HTMLInputElement : HTMLTextAreaElement;
      Object.getOwnPropertyDescriptor(base.prototype, "value")?.set?.call(el, text);
    } else if (el.isContentEditable) {
      el.focus();
      document.execCommand("selectAll");
      document.execCommand("insertText", false, text);
      return;
    } else {
      throw new Error("That isn't a field to type in.");
    }
    el.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, data: text }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };

  const enter = (el: HTMLElement) => {
    const key = { key: "Enter", code: "Enter", keyCode: 13, bubbles: true, cancelable: true };
    const go = el.dispatchEvent(new KeyboardEvent("keydown", key));
    el.dispatchEvent(new KeyboardEvent("keyup", key));
    const form = go ? (el as HTMLInputElement).form : null;
    form?.requestSubmit();
  };

  switch (task.kind) {
    case "read":
      return read(task.max);
    case "click":
      press(find(task.ref));
      return "";
    case "type": {
      const el = find(task.ref);
      type(el, task.text);
      if (task.submit) enter(el);
      return "";
    }
    case "show":
      find(task.ref);
      return "";
  }
}
