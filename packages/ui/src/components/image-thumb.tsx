import { cn } from "cn";
import { ImageOff, LoaderCircle, X } from "lucide-react";
import { Skeleton } from "./skeleton";

interface ImageThumbProps {
  /** Null while the image is still loading. */
  src: string | null;
  alt: string;
  size?: "sm" | "md";
  busy?: boolean;
  /** The image couldn't be loaded. */
  missing?: boolean;
  onOpen?: () => void;
  onRemove?: () => void;
}

/** A square image preview; opens on click, and can carry a remove button. */
export function ImageThumb({
  src,
  alt,
  size = "md",
  busy,
  missing,
  onOpen,
  onRemove,
}: ImageThumbProps) {
  return (
    <div
      className={cn(
        "group/thumb relative shrink-0 overflow-hidden rounded-row border border-line bg-inset",
        size === "sm" ? "size-14" : "size-24",
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        disabled={!onOpen || !src}
        aria-label={`Open ${alt}`}
        className="size-full outline-none focus-visible:outline-2 focus-visible:outline-ink"
      >
        {src && <img src={src} alt={alt} className="size-full object-cover" draggable={false} />}
      </button>
      {missing ? (
        <span className="absolute inset-0 flex items-center justify-center text-fg-3">
          <ImageOff aria-label="Image unavailable" className="size-4" strokeWidth={1.75} />
        </span>
      ) : !src ? (
        <Skeleton className="absolute inset-0 rounded-none" />
      ) : (
        busy && (
          <span className="absolute inset-0 flex items-center justify-center bg-scrim">
            <LoaderCircle aria-label="Loading" className="size-4 animate-spin text-on-ink" />
          </span>
        )
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${alt}`}
          className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-ink text-on-ink opacity-0 transition-opacity group-hover/thumb:opacity-100 focus-visible:opacity-100"
        >
          <X className="size-3" strokeWidth={2.5} />
        </button>
      )}
    </div>
  );
}
