import type { Pointed } from "@nok/client-runtime";
import { type PageElement, splitElements } from "@nok/contracts";
import { createStore, readJson, setRecent, writeJson } from "@/lib/store";
import { getSession } from "./session";

const KEY = "nok.drafts";

interface Drafts {
  /** Text not sent yet, per thread or space. */
  text: Record<string, string>;
  /** Stored images to put back in a composer, which takes them out of here. */
  images: Record<string, string[]>;
  /** What the user pointed at on a page, to go with the next message. */
  elements: Record<string, PageElement[]>;
}

export const drafts = createStore<Drafts>({ text: readJson(KEY, {}), images: {}, elements: {} });

export function setDraft(id: string, next: string) {
  const text = setRecent(drafts.get().text, id, next);
  writeJson(KEY, text);
  drafts.set({ text });
}

/** Puts a sent message back in the composer, above anything already typed there. */
export function restoreDraft(id: string, message: { text: string; images: string[] }) {
  const typed = drafts.get().text[id];
  const { text, elements } = splitElements(message.text);
  setDraft(id, [text, typed].filter(Boolean).join("\n\n"));
  drafts.set((d) => ({ images: { ...d.images, [id]: message.images } }));
  setElements(id, [...elements, ...(drafts.get().elements[id] ?? [])]);
}

export const setElements = (id: string, elements: PageElement[]) =>
  drafts.set((d) => ({ elements: { ...d.elements, [id]: elements } }));

/** Puts what the user pointed at, and its picture, with a message they haven't sent. */
export async function addPointed(id: string, { image, ...element }: Pointed) {
  setElements(id, [...(drafts.get().elements[id] ?? []), element]);
  if (!image) return;
  const stored = await getSession().request("attachment.add", {
    mime: "image/jpeg",
    base64: image,
  });
  drafts.set((d) => ({
    images: { ...d.images, [id]: [...(d.images[id] ?? []), stored.id] },
  }));
}

export function takeImages(id: string): string[] {
  const { [id]: taken = [], ...images } = drafts.get().images;
  if (taken.length > 0) drafts.set({ images });
  return taken;
}
