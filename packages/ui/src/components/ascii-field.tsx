import { cn } from "cn";
import { useEffect, useRef } from "react";
import {
  frameLines,
  RIPPLE_SECONDS,
  type Ripple,
  rippleInk,
  SCENES,
  type SceneName,
  SHADES,
} from "../lib/ascii-scenes";
import { prefersCalm } from "../lib/motion";

const FRAMES_PER_SECOND = 14;
/** Any scene looks settled by now, so this is where it starts, and the one frame of a still one. */
const FIRST_SECOND = 12;
const SHADE_ALPHA = [0.35, 0.65, 1];

/**
 * A quiet moving picture made of characters, in its text colour, for behind a screen's content.
 * Clicking anywhere in its parent sends a ring through it. `knocks` sends rings by itself.
 */
function AsciiField({
  scene,
  knocks = 0,
  small = false,
  className,
}: {
  scene: SceneName;
  knocks?: number;
  /** For a preview. */
  small?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    const parent = canvas?.parentElement;
    if (!canvas || !context || !parent) return;
    const calm = prefersCalm();
    const { ramp, start } = SCENES[scene];
    const began = performance.now();
    const clock = () => FIRST_SECOND + (calm ? 0 : (performance.now() - began) / 1000);
    let ripples: Ripple[] = [];
    let cell = { width: 0, height: 0 };
    let cols = 0;
    let lines = 0;
    let inkAt: ReturnType<typeof start> | undefined;

    const draw = () => {
      if (!inkAt) return;
      const t = clock();
      ripples = ripples.filter((r) => t - r.at < RIPPLE_SECONDS);
      const base = inkAt(t);
      const rings = ripples.map((r) => rippleInk(r, t));
      const ink = (c: number, l: number) =>
        rings.reduce((most, ring) => Math.max(most, ring(c, l)), base(c, l));
      const { color } = getComputedStyle(canvas);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = color;
      const shades = frameLines(ink, ramp, cols, lines);
      for (let s = 0; s < SHADES; s++) {
        context.globalAlpha = SHADE_ALPHA[s] ?? 1;
        shades[s]?.forEach((row, l) => {
          if (row.trim()) context.fillText(row, 0, l * cell.height);
        });
      }
    };

    const resize = () => {
      const { clientWidth, clientHeight } = canvas;
      const scale = window.devicePixelRatio;
      canvas.width = clientWidth * scale;
      canvas.height = clientHeight * scale;
      const { fontFamily, fontSize } = getComputedStyle(canvas);
      context.scale(scale, scale);
      context.font = `${fontSize} ${fontFamily}`;
      context.textBaseline = "top";
      cell = {
        width: context.measureText("0").width,
        height: Number.parseFloat(fontSize) * 1.35,
      };
      cols = Math.ceil(clientWidth / cell.width);
      lines = Math.ceil(clientHeight / cell.height);
      inkAt = cols > 0 && lines > 0 ? start(cols, lines) : undefined;
      draw();
    };
    const resized = new ResizeObserver(resize);
    resized.observe(canvas);
    if (calm) return () => resized.disconnect();

    const ripple = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      const col = (e.clientX - box.left) / cell.width;
      ripples.push({ col, line: (e.clientY - box.top) / cell.height, at: clock() });
    };
    parent.addEventListener("pointerdown", ripple);
    resize();
    for (let i = 0; i < knocks; i++) {
      ripples.push({ col: cols / 2, line: lines / 2, at: clock() + 0.3 + i * 0.35 });
    }

    // Browsers stop calling this while the window can't be seen.
    let last = 0;
    let frame = requestAnimationFrame(function loop(now) {
      frame = requestAnimationFrame(loop);
      if (now - last < 1000 / FRAMES_PER_SECOND) return;
      last = now;
      draw();
    });
    return () => {
      cancelAnimationFrame(frame);
      parent.removeEventListener("pointerdown", ripple);
      resized.disconnect();
    };
  }, [scene, knocks]);

  return (
    <canvas
      ref={ref}
      data-slot="ascii-field"
      // As a class, `cn` takes it for a colour.
      style={small ? { fontSize: "var(--text-speck)" } : undefined}
      className={cn(
        "pointer-events-none absolute inset-0 size-full font-mono text-xs text-fg-4",
        className,
      )}
    />
  );
}

export { AsciiField };
