import { type RefObject, useEffect, useRef } from "react";
import { fixCodingWords, insertWords } from "@/lib/spoken";
import {
  cancelDictation,
  dictateInto,
  finishDictation,
  startDictation,
  useDictationPhase,
} from "@/state/dictation";

/** Dictation into a message box, at the cursor. */
export function useDictation(
  input: RefObject<HTMLTextAreaElement | null>,
  draft: string,
  setText: (text: string) => void,
) {
  const phase = useDictationPhase();

  const finish = async () => {
    await finishDictation();
    input.current?.focus();
  };

  const toggle = () => {
    const el = input.current;
    if (!el) return;
    if (phase !== "off") return void finish();
    const before = el.value.slice(0, el.selectionStart);
    const after = el.value.slice(el.selectionEnd);
    el.focus();
    void startDictation((heard) => {
      const { text, caret } = insertWords(before, fixCodingWords(heard), after);
      setText(text);
      requestAnimationFrame(() => {
        el.setSelectionRange(caret, caret);
        if (!after) el.scrollTop = el.scrollHeight;
      });
    });
  };

  const latest = useRef(toggle);
  latest.current = toggle;
  useEffect(() => dictateInto(() => latest.current()), []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: what's said belongs to this draft.
  useEffect(() => cancelDictation, [draft]);

  return { phase, toggle, finish };
}
