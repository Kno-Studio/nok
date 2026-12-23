import { MAX_IMAGES } from "@nok/contracts";
import { toast } from "@nok/ui/components/sonner";
import { useCallback, useEffect, useRef, useState } from "react";
import { asMime, imageProblem, toBase64 } from "@/lib/images";
import { useStore } from "@/lib/store";
import { drafts, takeImages } from "@/state/drafts";
import { getSession } from "@/state/session";
import { loadImage, rememberImage } from "./useImage";

export interface PendingImage {
  key: string;
  name: string;
  url: string;
  /** Set once the daemon has stored it. */
  id: string | null;
}

/** Images waiting to go with the next message; each is stored as soon as it's added. */
export function useComposerImages(draft: string) {
  const [images, setImages] = useState<PendingImage[]>([]);
  const count = useRef(0);
  const update = useCallback(
    (next: (prev: PendingImage[]) => PendingImage[]) =>
      setImages((prev) => {
        const value = next(prev);
        count.current = value.length;
        return value;
      }),
    [],
  );

  const restored = useStore(drafts, (d) => d.images[draft]);
  useEffect(() => {
    if (!restored) return;
    for (const id of takeImages(draft)) {
      loadImage(id).then(
        (url) =>
          update((prev) =>
            prev.length < MAX_IMAGES && !prev.some((i) => i.id === id)
              ? [...prev, { key: id, name: "Image", url, id }]
              : prev,
          ),
        () => toast("Couldn't bring back an image."),
      );
    }
  }, [restored, draft, update]);

  const remove = (key: string) =>
    update((prev) => {
      const gone = prev.find((i) => i.key === key);
      if (gone && !gone.id) URL.revokeObjectURL(gone.url);
      return prev.filter((i) => i.key !== key);
    });

  const add = (files: File[]) => {
    const room = MAX_IMAGES - count.current;
    if (files.length > room) toast(`A message can carry up to ${MAX_IMAGES} images.`);
    for (const file of files.slice(0, Math.max(room, 0))) {
      const problem = imageProblem(file);
      if (problem) {
        toast(problem);
        continue;
      }
      const image = {
        key: crypto.randomUUID(),
        name: file.name || "Pasted image",
        url: URL.createObjectURL(file),
        id: null,
      };
      update((prev) => [...prev, image]);
      toBase64(file)
        .then((base64) =>
          getSession().request("attachment.add", { mime: asMime(file.type), base64 }),
        )
        .then(
          ({ id }) => {
            rememberImage(id, image.url);
            update((prev) => prev.map((i) => (i.key === image.key ? { ...i, id } : i)));
          },
          (err: Error) => {
            toast(err.message);
            remove(image.key);
          },
        );
    }
  };

  return {
    images,
    add,
    remove,
    /** After sending: the stored images stay in the cache for the transcript. */
    clear: () => update(() => []),
    ids: images.flatMap((i) => (i.id ? [i.id] : [])),
    uploading: images.some((i) => !i.id),
  };
}
