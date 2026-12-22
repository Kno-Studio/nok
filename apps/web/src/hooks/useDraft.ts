import { useCallback } from "react";
import { useStore } from "@/lib/store";
import { drafts, setDraft } from "@/state/drafts";

/** Text not sent yet, kept per thread or space. */
export function useDraft(id: string) {
  const text = useStore(drafts, (d) => d.text[id] ?? "");
  const save = useCallback((next: string) => setDraft(id, next), [id]);
  return [text, save] as const;
}
