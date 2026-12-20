import { Button } from "@nok/ui/components/button";
import { Minus, Plus } from "lucide-react";
import { type PointerEvent, useRef, useState } from "react";

const MIN = 0.1;
const MAX = 16;
const clamp = (z: number) => Math.min(MAX, Math.max(MIN, z));

/** Zoom with the buttons or ⌘/Ctrl + wheel, pan by dragging. SVGs load as <img>, never inline. */
export function ImageView({ src, name }: { src: string; name: string }) {
  const [zoom, setZoom] = useState<number | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);

  const scale = zoom ?? 1;
  const reset = () => {
    setZoom(null);
    setPan({ x: 0, y: 0 });
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!drag.current) return;
    setPan({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y });
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-row shrink-0 items-center gap-1 px-3 text-xs text-fg-3">
        {natural && (
          <span className="font-mono">
            {natural.w} × {natural.h}
          </span>
        )}
        <span className="ml-auto font-mono">
          {zoom === null ? "Fit" : `${Math.round(scale * 100)}%`}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Zoom out"
          onClick={() => setZoom(clamp(scale / 1.25))}
        >
          <Minus className="size-3.5" strokeWidth={1.75} />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Zoom in"
          onClick={() => setZoom(clamp(scale * 1.25))}
        >
          <Plus className="size-3.5" strokeWidth={1.75} />
        </Button>
        <Button variant="ghost" size="xs" onClick={() => setZoom(1)}>
          100%
        </Button>
        <Button variant="ghost" size="xs" onClick={reset}>
          Fit
        </Button>
      </div>
      <div
        className="relative min-h-0 flex-1 cursor-grab overflow-hidden bg-inset active:cursor-grabbing"
        onWheel={(e) => {
          if (!e.metaKey && !e.ctrlKey) return;
          setZoom(clamp(scale * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
        }}
        onPointerMove={onPointerMove}
        onPointerUp={() => {
          drag.current = null;
        }}
      >
        <img
          src={src}
          alt={name}
          draggable={false}
          onLoad={(e) =>
            setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })
          }
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
            ...(zoom === null ? { maxWidth: "100%", maxHeight: "100%" } : {}),
          }}
          className="absolute inset-0 m-auto origin-center select-none"
        />
      </div>
    </div>
  );
}
