/** An OKLCH colour: lightness 0–1, chroma, hue in degrees, optional alpha. */
export interface Oklch {
  l: number;
  c: number;
  h: number;
  a?: number;
}

export const oklch = (l: number, c: number, h: number, a?: number): Oklch => ({ l, c, h, a });

export function toCss({ l, c, h, a }: Oklch): string {
  const round = (n: number, digits: number) => Number(n.toFixed(digits));
  const alpha = a === undefined ? "" : ` / ${round(a, 3)}`;
  return `oklch(${round(l, 4)} ${round(c, 4)} ${round(h, 2)}${alpha})`;
}

/** Linear sRGB channels (0–1, unclamped) via OKLab. */
function toLinearSrgb({ l, c, h }: Oklch): [number, number, number] {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}

/** WCAG relative luminance, with channels clamped into the sRGB gamut. */
export function luminance(color: Oklch): number {
  const [r, g, b] = toLinearSrgb(color).map((v) => Math.min(1, Math.max(0, v))) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(fg: Oklch, bg: Oklch): number {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** #rrggbb, clamped into sRGB, for consumers that can't parse oklch() (e.g. xterm.js). */
export function toHex(color: Oklch): string {
  const encode = (v: number) => {
    const c = Math.min(1, Math.max(0, v));
    const s = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
    return Math.round(s * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${toLinearSrgb(color).map(encode).join("")}`;
}
