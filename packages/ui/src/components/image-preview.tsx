import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

interface ImagePreviewProps {
  src: string | null;
  alt: string;
  onClose: () => void;
}

/** One image at full size over a dimmed app; a click anywhere or Esc closes it. */
export function ImagePreview({ src, alt, onClose }: ImagePreviewProps) {
  return (
    <DialogPrimitive.Root open={src !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="app-no-drag fixed inset-0 z-50 bg-scrim duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Popup
          aria-label={alt}
          onClick={onClose}
          className="app-no-drag fixed inset-0 z-50 flex items-center justify-center p-12 outline-none duration-150 data-open:animate-in data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0"
        >
          {src && (
            <img
              src={src}
              alt={alt}
              className="max-h-full max-w-full rounded-panel object-contain shadow-float"
            />
          )}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
