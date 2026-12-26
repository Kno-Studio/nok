export type Source = HTMLCanvasElement | HTMLVideoElement;

/** Shows part of a drawing or film again somewhere else on the page. */
interface Copy {
  canvas: HTMLCanvasElement;
  top: number;
  height: number;
}

const copies = new Map<Source, Copy[]>();
const stills = new Map<Source, HTMLImageElement>();
let copying = false;

const onScreen = (source: Source) => {
  const { top, bottom } = source.getBoundingClientRect();
  return bottom > 0 && top < innerHeight;
};

/** Off for the other theme's film. */
export const isShown = (source: Source) => getComputedStyle(source).visibility !== "hidden";

/** Copies follow their source only while someone can see them. */
export function setCopying(on: boolean) {
  copying = on;
  if (on)
    for (const source of copies.keys()) {
      if (onScreen(source) && isShown(source)) redrawCopies(source);
    }
}

export function clearCopies() {
  copies.clear();
}

export function addCopy(source: Source, copy: Copy) {
  copies.set(source, [...(copies.get(source) ?? []), copy]);
  if (source instanceof HTMLVideoElement && !stills.has(source)) {
    const still = new Image();
    still.onload = () => {
      for (const one of copies.get(source) ?? []) draw(source, one);
    };
    still.src = source.poster;
    stills.set(source, still);
  }
  draw(source, copy);
}

export function redrawCopies(source: Source) {
  if (!copying) return;
  for (const copy of copies.get(source) ?? []) draw(source, copy);
}

/** What the source shows now, and how wide that is. A film that hasn't loaded shows its still. */
function picture(source: Source): [CanvasImageSource, number] | undefined {
  if (source instanceof HTMLCanvasElement) return [source, source.width];
  if (source.readyState >= 2) return [source, source.videoWidth];
  const still = stills.get(source);
  return still?.complete ? [still, still.naturalWidth] : undefined;
}

function draw(source: Source, { canvas, top, height }: Copy) {
  const [image, width] = picture(source) ?? [];
  if (!image || !width || !source.clientWidth) return;
  const ratio = width / source.clientWidth;
  const tall = Math.max(1, Math.round(height * ratio));
  if (canvas.width !== width || canvas.height !== tall) {
    canvas.width = width;
    canvas.height = tall;
  }
  const g = canvas.getContext("2d");
  g?.clearRect(0, 0, width, tall);
  // Safari squashes a film asked for even a fraction of a pixel past its edge.
  const from = Math.max(0, Math.min(top * ratio, source.clientHeight * ratio - tall - 1));
  g?.drawImage(image, 0, from, width, tall, 0, 0, width, tall);
}
