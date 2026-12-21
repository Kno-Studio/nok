import { ImagePreview } from "@nok/ui/components/image-preview";
import { ImageThumb } from "@nok/ui/components/image-thumb";
import { useState } from "react";
import { useImage } from "@/hooks/useImage";

function StoredThumb({
  id,
  index,
  onOpen,
}: {
  id: string;
  index: number;
  onOpen: (src: string) => void;
}) {
  const { src, missing } = useImage(id);
  return (
    <ImageThumb
      src={src}
      missing={missing}
      alt={`Image ${index + 1}`}
      onOpen={src ? () => onOpen(src) : undefined}
    />
  );
}

/** The images a user sent, above the message's text. */
export function MessageImages({ ids }: { ids: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (ids.length === 0) return null;
  return (
    <>
      <ul aria-label="Images" className="flex flex-wrap justify-end gap-2">
        {ids.map((id, i) => (
          <li key={id}>
            <StoredThumb id={id} index={i} onOpen={setOpen} />
          </li>
        ))}
      </ul>
      <ImagePreview src={open} alt="Image" onClose={() => setOpen(null)} />
    </>
  );
}
