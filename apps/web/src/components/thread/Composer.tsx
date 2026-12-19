import { ArrowUp, Paperclip } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";

interface ComposerProps {
  /** Omitted until threads can start; the send button stays disabled. */
  onSubmit?: (text: string) => void;
}

/** The task input: attach, text, send. Enter sends, Shift+Enter adds a line. */
export function Composer({ onSubmit }: ComposerProps) {
  const id = useId();
  const [text, setText] = useState("");
  const canSend = onSubmit !== undefined && text.trim().length > 0;

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSend || !onSubmit) return;
    onSubmit(text.trim());
    setText("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
  };

  return (
    <form onSubmit={submit}>
      <div className="flex items-center gap-1 rounded-composer border border-line-strong bg-surface p-1.75 shadow-composer transition-colors duration-150 focus-within:border-fg-placeholder">
        <Button
          variant="ghost"
          size="send"
          type="button"
          aria-label="Attach a file"
          className="text-fg-subtle"
        >
          <Paperclip className="size-4" strokeWidth={1.75} />
        </Button>
        <label htmlFor={id} className="sr-only">
          Task
        </label>
        <textarea
          id={id}
          rows={1}
          // biome-ignore lint/a11y/noAutofocus: first run lands in the composer by design.
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Describe a task, paste an error, or @ a file"
          className="field-sizing-content max-h-60 min-w-0 flex-1 resize-none bg-transparent px-1 py-1.75 text-input text-ink outline-none placeholder:text-fg-placeholder"
        />
        <Button type="submit" size="send" aria-label="Start thread" disabled={!canSend}>
          <ArrowUp className="size-4" strokeWidth={2} />
        </Button>
      </div>
    </form>
  );
}
