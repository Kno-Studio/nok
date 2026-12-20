import type { RepoFile } from "@nok/contracts";
import { cn } from "cn";
import { ArrowUp, FileText, Paperclip, Square } from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useId,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { matchFiles, mention, mentionAt } from "@/lib/file-match";

interface ComposerProps {
  placeholder?: string;
  label?: string;
  variant?: "start" | "reply";
  running?: boolean;
  onStop?: () => void;
  onSubmit?: (text: string) => void;
  files?: () => Promise<RepoFile[]>;
  multiRepo?: boolean;
  above?: ReactNode;
}

export function Composer({
  placeholder = "Describe a task, paste an error, or @ a file",
  label = "Task",
  variant = "start",
  running = false,
  onStop,
  onSubmit,
  files,
  multiRepo = false,
  above,
}: ComposerProps) {
  const id = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [picker, setPicker] = useState<{ start: number; query: string } | null>(null);
  const [all, setAll] = useState<RepoFile[] | null>(null);
  const [selected, setSelected] = useState(0);
  const canSend = !running && onSubmit !== undefined && text.trim().length > 0;
  const matches = picker && all ? matchFiles(all, picker.query) : [];

  const track = (value: string, caret: number) => {
    const at = files ? mentionAt(value, caret) : null;
    setPicker(at);
    setSelected(0);
    if (at && all === null) files?.().then(setAll, () => setAll([]));
  };

  const pick = (file: RepoFile) => {
    if (!picker) return;
    const caret = input.current?.selectionStart ?? text.length;
    const inserted = `${mention(file, multiRepo)} `;
    const next = text.slice(0, picker.start) + inserted + text.slice(caret);
    setText(next);
    setPicker(null);
    const at = picker.start + inserted.length;
    requestAnimationFrame(() => input.current?.setSelectionRange(at, at));
  };

  const attach = () => {
    const el = input.current;
    if (!el) return;
    const caret = el.selectionStart ?? text.length;
    const gap = caret > 0 && !/\s/.test(text[caret - 1] ?? "") ? " " : "";
    const next = `${text.slice(0, caret)}${gap}@${text.slice(caret)}`;
    setText(next);
    el.focus();
    const at = caret + gap.length + 1;
    requestAnimationFrame(() => el.setSelectionRange(at, at));
    track(next, at);
  };

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSend || !onSubmit) return;
    onSubmit(text.trim());
    setText("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (picker && matches.length > 0) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1;
        setSelected((i) => (i + step + matches.length) % matches.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        const file = matches[selected];
        if (file) pick(file);
        return;
      }
    }
    if (picker && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setPicker(null);
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
  };

  // Clicks on the card's empty space land in the text, not on nothing.
  const focusInput = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) input.current?.focus();
  };

  return (
    <form onSubmit={submit} className="relative">
      {picker && (
        <div
          role="listbox"
          aria-label="Files"
          className="absolute inset-x-0 bottom-full z-20 mb-2 flex flex-col rounded-row bg-surface p-1 shadow-float"
        >
          {all === null ? (
            <span className="px-2.5 py-1.5 text-note text-fg-muted">Loading files…</span>
          ) : matches.length === 0 ? (
            <span className="px-2.5 py-1.5 text-note text-fg-muted">No matching files</span>
          ) : (
            matches.map((file, i) => (
              <button
                key={`${file.repo}/${file.path}`}
                type="button"
                role="option"
                aria-selected={i === selected}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(file);
                }}
                className={cn(
                  "flex h-7.5 items-center gap-2 rounded-control px-2.5 text-left text-sm",
                  i === selected && "bg-hover",
                )}
              >
                <FileText className="size-3.5 shrink-0 text-fg-muted" strokeWidth={1.75} />
                <span className="truncate text-ink">{file.path}</span>
                {multiRepo && (
                  <span className="ml-auto shrink-0 text-note text-fg-subtle">{file.repo}</span>
                )}
              </button>
            ))
          )}
        </div>
      )}
      {above}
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
          onChange={(e) => {
            setText(e.target.value);
            track(e.target.value, e.target.selectionStart);
          }}
          onBlur={() => setPicker(null)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          className={cn(
            "field-sizing-content max-h-72 w-full resize-none bg-transparent px-2 text-ink outline-none placeholder:text-fg-placeholder",
            variant === "start" ? "min-h-15 pt-1.5 text-input" : "min-h-8 pt-1 text-reply",
          )}
        />
        {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: same pointer convenience as the card. */}
        <div onClick={focusInput} className="flex items-center gap-1">
          {files && (
            <Button
              variant="ghost"
              size="icon"
              type="button"
              aria-label="Mention a file"
              onClick={attach}
              className="text-fg-subtle"
            >
              <Paperclip className="size-4" strokeWidth={1.75} />
            </Button>
          )}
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
