import { cn } from "cn";
import { ArrowUp, Paperclip, Square } from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  useId,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";

interface ComposerProps {
  placeholder?: string;
  label?: string;
  /** First run floats the composer and gives it room; in a thread it sits lower and tighter. */
  variant?: "start" | "reply";
  /** While a turn runs, send turns into Stop. */
  running?: boolean;
  onStop?: () => void;
  /** Omitted when nothing can be sent (e.g. daemon offline); send stays disabled. */
  onSubmit?: (text: string) => void;
}

/**
 * The task input: text on top, attach and send below. Settings sit under the card.
 * Enter sends, Shift+Enter adds a line. Clicking anywhere on the card focuses the text.
 */
export function Composer({
  placeholder = "Describe a task, paste an error, or @ a file",
  label = "Task",
  variant = "start",
  running = false,
  onStop,
  onSubmit,
}: ComposerProps) {
  const id = useId();
  const input = useRef<HTMLTextAreaElement>(null);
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

  // Clicks on the card's empty space land in the text, not on nothing.
  const focusInput = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) input.current?.focus();
  };

  return (
    <form onSubmit={submit}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: a pointer convenience; the textarea is reachable by keyboard. */}
      <div
        onClick={focusInput}
        className={cn(
          "flex cursor-text flex-col rounded-composer border border-line bg-surface shadow-composer transition-colors duration-150 focus-within:border-line-strong",
          variant === "start" ? "gap-1 p-2" : "gap-0.5 p-1.75",
        )}
      >
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <textarea
          ref={input}
          id={id}
          rows={1}
          // biome-ignore lint/a11y/noAutofocus: the composer is where work starts, by design.
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          className={cn(
            "field-sizing-content max-h-72 w-full resize-none bg-transparent px-2 text-ink outline-none placeholder:text-fg-placeholder",
            variant === "start" ? "min-h-15 pt-1.5 text-input" : "min-h-8 pt-1 text-reply",
          )}
        />
        {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: same pointer convenience as the card. */}
        <div onClick={focusInput} className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            type="button"
            aria-label="Attach a file"
            className="text-fg-subtle"
          >
            <Paperclip className="size-4" strokeWidth={1.75} />
          </Button>
          <span className="ml-auto" />
          {!running && text.trim() && (
            <span className="mr-1.5 hidden items-center gap-1 text-xs text-fg-subtle sm:inline-flex">
              <Kbd>⇧</Kbd>
              <Kbd>↵</Kbd> new line
            </span>
          )}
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
      </div>
    </form>
  );
}
