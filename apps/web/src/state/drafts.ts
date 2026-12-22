import { createStore, readJson, setRecent, writeJson } from "@/lib/store";

const KEY = "nok.drafts";

interface Drafts {
  /** Text not sent yet, per thread or space. */
  text: Record<string, string>;
  /** Stored images to put back in a composer, which takes them out of here. */
  images: Record<string, string[]>;
}

export const drafts = createStore<Drafts>({ text: readJson(KEY, {}), images: {} });

export function setDraft(id: string, next: string) {
  const text = setRecent(drafts.get().text, id, next);
  writeJson(KEY, text);
  drafts.set({ text });
}

/** Puts a sent message back in the composer, above anything already typed there. */
export function restoreDraft(id: string, message: { text: string; images: string[] }) {
  const typed = drafts.get().text[id];
  setDraft(id, [message.text, typed].filter(Boolean).join("\n\n"));
  drafts.set((d) => ({ images: { ...d.images, [id]: message.images } }));
}

export function takeImages(id: string): string[] {
  const { [id]: taken = [], ...images } = drafts.get().images;
  if (taken.length > 0) drafts.set({ images });
  return taken;
}
