import { useCallback, useState } from "react";
import { readJson, setRecent, writeJson } from "@/lib/store";

const KEY = "nok.drafts";

/** Text not sent yet, kept per thread or space. The caller is remounted when `id` changes. */
export function useDraft(id: string) {
  const [text, setText] = useState(() => readJson<Record<string, string>>(KEY, {})[id] ?? "");
  const save = useCallback(
    (next: string) => {
      setText(next);
      writeJson(KEY, setRecent(readJson<Record<string, string>>(KEY, {}), id, next));
    },
    [id],
  );
  return [text, save] as const;
}
