export interface Described {
  label: string;
  selector: string;
  html: string;
  styles: string;
  /** The components that drew it, nearest first. Only React says. */
  components: string;
  box: { x: number; y: number; width: number; height: number };
}

/**
 * Called on an element inside its page, outside Nok's own world, since React leaves its names on
 * the elements themselves. It is sent over as text, so it can use nothing from outside itself.
 */
export function describeElement(this: Element): Described {
  const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
  // biome-ignore lint/performance/useDomNodeTextContent: only what shows.
  const text = clean((this as HTMLElement).innerText || this.getAttribute("aria-label")).slice(
    0,
    80,
  );
  const tag = this.tagName.toLowerCase();

  const path: string[] = [];
  for (let el: Element | null = this; el && path.length < 6; el = el.parentElement) {
    if (el.id && document.querySelectorAll(`#${CSS.escape(el.id)}`).length === 1) {
      path.unshift(`#${CSS.escape(el.id)}`);
      break;
    }
    const name = el.localName;
    const same = [...(el.parentElement?.children ?? [])].filter((c) => c.localName === name);
    path.unshift(
      same.length > 1
        ? `${CSS.escape(name)}:nth-of-type(${same.indexOf(el) + 1})`
        : CSS.escape(name),
    );
  }

  const style = getComputedStyle(this);
  const styles = [
    "display",
    "width",
    "height",
    "margin",
    "padding",
    "color",
    "background-color",
    "font",
    "border",
    "border-radius",
  ]
    .map((name) => `${name}: ${style.getPropertyValue(name)}`)
    .join("; ");

  interface Fiber {
    type?: unknown;
    return?: Fiber | null;
  }
  const components: string[] = [];
  const key = Object.keys(this).find((k) => k.startsWith("__reactFiber$"));
  let fiber = key ? (this as unknown as Record<string, Fiber | null | undefined>)[key] : null;
  for (let i = 0; fiber && i < 60 && components.length < 5; i++, fiber = fiber.return) {
    const type = fiber.type as { displayName?: string; name?: string } | string | null;
    const name = typeof type === "string" ? "" : (type?.displayName ?? type?.name ?? "");
    // One letter is a name that was shortened for release.
    if (typeof name === "string" && name.length > 2) components.push(name);
  }

  let { x, y } = this.getBoundingClientRect();
  const { width, height } = this.getBoundingClientRect();
  try {
    for (let view: Window = window; view.frameElement; view = view.parent) {
      const around = view.frameElement.getBoundingClientRect();
      x += around.x + view.frameElement.clientLeft;
      y += around.y + view.frameElement.clientTop;
    }
  } catch {
    // A frame of another site doesn't say where it is.
  }
  return {
    label: text ? `${tag} “${text}”` : tag,
    selector: path.join(" > "),
    html: this.outerHTML.slice(0, 1500),
    styles,
    components: components.join(" < "),
    box: { x, y, width, height },
  };
}

/** The smallest element that holds an area the user drew. */
export function describeArea(
  area: { x: number; y: number; width: number; height: number },
  describe: typeof describeElement,
) {
  const [left, top] = [scrollX, scrollY];
  const [x, y] = [area.x - left, area.y - top];
  let el = document.elementFromPoint(x + area.width / 2, y + area.height / 2);
  const holds = (e: Element) => {
    const box = e.getBoundingClientRect();
    return (
      box.left <= x + 2 &&
      box.top <= y + 2 &&
      box.right >= x + area.width - 2 &&
      box.bottom >= y + area.height - 2
    );
  };
  while (el?.parentElement && !holds(el)) el = el.parentElement;
  const found = describe.call(el ?? document.documentElement);
  return { ...found, label: `Area in ${found.label}`, left, top };
}
