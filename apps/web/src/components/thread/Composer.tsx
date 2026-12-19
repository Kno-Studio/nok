import { cn } from "cn";
import { ArrowUp, Paperclip, Square } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";

interface ComposerProps {
  placeholder?: string;
  label?: string;
  /** First run floats the composer with a shadow; in a thread it sits flat. */
  variant?: "start" | "reply";
  /** While a turn runs, send turns into Stop. */
  running?: boolean;
  onStop?: () => void;
  /** Omitted when nothing can be sent (e.g. daemon offline); send stays disabled. */
  onSubmit?: (text: string) => void;
}

/** The task input: attach, text, send. Enter sends, Shift+Enter adds a line. */
export function Composer({
  placeholder = "Describe a task, paste an error, or @ a file",
  label = "Task",
  variant = "start",
  running = false,
  onStop,
  onSubmit,
}: ComposerProps) {
  const id = useId();
  const [text, setText] = useState("");
  const canSend = !running && onSubmit !== undefined && text.trim().length > 0;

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
      <div
        className={cn(
          "flex items-center gap-1 rounded-composer border border-line-strong bg-surface p-1.75 transition-colors duration-150 focus-within:border-fg-placeholder",
          variant === "start" && "shadow-composer",
        )}
      >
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
          {label}
        </label>
        <textarea
          id={id}
          rows={1}
          // biome-ignore lint/a11y/noAutofocus: the composer is where work starts, by design.
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          className={cn(
            "field-sizing-content max-h-60 min-w-0 flex-1 resize-none bg-transparent px-1 py-1.75 text-ink outline-none placeholder:text-fg-placeholder",
            variant === "start" ? "text-input" : "text-reply",
          )}
        />
        {running ? (
          <Button type="button" size="send" aria-label="Stop" onClick={onStop}>
            <Square className="size-3.5 fill-current" strokeWidth={2} />
          </Button>
        ) : (
          <Button
            type="submit"
            size="send"
            aria-label={variant === "start" ? "Start thread" : "Send"}
            disabled={!canSend}
          >
            <ArrowUp className="size-4" strokeWidth={2} />
          </Button>
        )}
      </div>
    </form>
  );
}
