import { addCopy, type Source } from "../figures/copies.ts";

const STRIP = 32;
/** Room for letters that reach outside their line. */
const BLEED = 30;

/** Covers a block with thin copies of itself, so it curves instead of tilting. */
export function strips(block: HTMLElement): HTMLElement[] {
  const box = block.getBoundingClientRect();
  const layer = document.createElement("div");
  layer.dataset.strips = "";
  layer.ariaHidden = "true";
  layer.inert = true;
  block.after(layer);
  const origin = layer.getBoundingClientRect();
  layer.style.left = `${box.left - origin.left}px`;
  layer.style.top = `${box.top - origin.top}px`;

  const drawings = [...block.querySelectorAll<Source>("canvas, video")];
  const count = Math.ceil(box.height / STRIP);
  const each = box.height / count;
  const made = Array.from({ length: count }, (_, i) => {
    const top = i * each;
    // One pixel of overlap hides the seams.
    const height = Math.min(each + 1, box.height - top);
    const strip = document.createElement("div");
    const above = i === 0 ? -BLEED : 0;
    const below = i === count - 1 ? -BLEED : 0;
    strip.style.cssText = `top:${top}px;width:${box.width}px;height:${height}px;clip-path:inset(${above}px ${-BLEED}px ${below}px)`;

    const copy = block.cloneNode(true) as HTMLElement;
    copy.removeAttribute("data-roll");
    copy.removeAttribute("data-rolled");
    copy.style.cssText += `;margin:0;width:${box.width}px;height:${box.height}px;max-width:none;transform:translateY(${-top}px)`;
    copy.querySelectorAll<Source>("canvas, video").forEach((canvas, n) => {
      const source = drawings[n];
      if (!source) return;
      const from = source.getBoundingClientRect();
      const start = Math.max(0, top - (from.top - box.top));
      const end = Math.min(from.height, top + height - (from.top - box.top));
      const holder = document.createElement("div");
      holder.className = canvas.className;
      holder.style.position = "relative";
      canvas.replaceWith(holder);
      if (end <= start) return;
      const slice = document.createElement("canvas");
      slice.style.cssText = `position:absolute;left:0;top:${start}px;width:100%;height:${end - start}px`;
      holder.append(slice);
      addCopy(source, { canvas: slice, top: start, height: end - start });
    });
    strip.append(copy);
    return strip;
  });

  layer.append(...made);
  return made;
}
