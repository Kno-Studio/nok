import { type PageElement, type RepoFile, withElements } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { ImagePreview } from "@nok/ui/components/image-preview";
import { ImageThumb } from "@nok/ui/components/image-thumb";
import { Loading, SkeletonRows } from "@nok/ui/components/skeleton";
import { cn } from "cn";
import { ArrowUp, FileText, Paperclip, Square } from "lucide-react";
import {
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { useComposerImages } from "@/hooks/useComposerImages";
import { useDictation } from "@/hooks/useDictation";
import { useDraft } from "@/hooks/useDraft";
import { matchFiles, mention, mentionAt } from "@/lib/file-match";
import { IMAGE_ACCEPT, imageFiles } from "@/lib/images";
import { useStore } from "@/lib/store";
import { canDictate } from "@/state/dictation";
import { drafts, setElements } from "@/state/drafts";
import { DictateButton } from "./DictateButton";
import { ElementChips } from "./ElementChips";

const NONE: PageElement[] = [];

interface ComposerProps {
  /** Whose unsent text this is: a thread or a space. */
  draft: string;
  placeholder?: string;
  label?: string;
  size?: "start" | "reply";
  running?: boolean;
  onStop?: () => void;
  onSubmit?: (text: string, images: string[]) => void;
  /** While the agent waits for an answer, what's typed goes to it. Text only. */
  onRespond?: (text: string) => void;
  /** What ↵ does, after "to". */
  enterDoes?: string;
  files?: () => Promise<RepoFile[]>;
  multiRepo?: boolean;
  /** Chips for repos, model, mode and worktree; they sit under the block. */
  options?: ReactNode;
}

/** One row that grows with the text: attach, the text, send. Chips sit underneath. */
export function Composer({
  draft,
  placeholder = "Describe a task, paste an error, or @ a file",
  label = "Task",
  size = "start",
  running = false,
  onStop,
  onSubmit,
  onRespond,
  enterDoes = "send",
  files,
  multiRepo = false,
  options,
}: ComposerProps) {
  const id = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useDraft(draft);
  const [picker, setPicker] = useState<{ start: number; query: string } | null>(null);
  const [all, setAll] = useState<RepoFile[] | null>(null);
  const [selected, setSelected] = useState(0);
  const images = useComposerImages(draft);
  const imagePicker = useRef<HTMLInputElement>(null);
  const elements = useStore(drafts, (d) => d.elements[draft]) ?? NONE;
  const pointed = useRef(elements.length);
  useEffect(() => {
    if (elements.length > pointed.current) input.current?.focus();
    pointed.current = elements.length;
  }, [elements]);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<{ url: string; name: string } | null>(null);
  const dictation = useDictation(input, draft, setText);
  const dictating = dictation.phase !== "off";
  const hasText = text.trim().length > 0;
  const hasContent = hasText || (images.images.length > 0 && elements.length === 0);
  const responds = onRespond !== undefined && hasText;
  const canSend = !running && onSubmit !== undefined && hasContent && !images.uploading;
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
    setText(text.slice(0, picker.start) + inserted + text.slice(caret));
    setPicker(null);
    const at = picker.start + inserted.length;
    requestAnimationFrame(() => input.current?.setSelectionRange(at, at));
  };

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (dictating) {
      // Sends once the last words are in the text.
      const form = input.current?.form;
      void dictation.finish().then(() => requestAnimationFrame(() => form?.requestSubmit()));
      return;
    }
    if (responds) {
      onRespond(text.trim());
      setText("");
      return;
    }
    if (!canSend || !onSubmit) return;
    onSubmit(withElements(text.trim(), elements), images.ids);
    setText("");
    setElements(draft, []);
    images.clear();
  };

  // Text pastes as usual; only a paste that holds images is taken over.
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = imageFiles(e.clipboardData.files);
    if (files.length === 0) return;
    e.preventDefault();
    images.add(files);
  };

  const carriesFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  const onDragOver = (e: DragEvent<HTMLFormElement>) => {
    if (!carriesFiles(e)) return;
    e.preventDefault();
    setDragging(true);
  };
  const onDrop = (e: DragEvent<HTMLFormElement>) => {
    if (!carriesFiles(e)) return;
    e.preventDefault();
    setDragging(false);
    images.add(imageFiles(e.dataTransfer.files));
    input.current?.focus();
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
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    // ⌘↵ approves, so it must never send words that decline.
    if (onRespond && (e.metaKey || e.ctrlKey)) return;
    submit(e);
  };

  // Clicks on the block's empty space land in the text, not on nothing.
  const focusInput = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) input.current?.focus();
  };

  return (
    <form
      onSubmit={submit}
      onDragOver={onDragOver}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
      className="relative"
    >
      {picker && (
        <div
          role="listbox"
          aria-label="Files"
          className="absolute inset-x-0 bottom-full z-20 mb-2 flex flex-col rounded-row glass p-1 shadow-float"
        >
          {all === null ? (
            <Loading label="Loading files">
              <SkeletonRows rows={4} icon />
            </Loading>
          ) : matches.length === 0 ? (
            <span className="px-2 py-1 text-sm text-fg-3">No matching files</span>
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
                  "flex h-row items-center gap-2 rounded-control px-2 text-left text-sm",
                  i === selected && "bg-hover",
                )}
              >
                <FileText className="size-4 shrink-0 text-fg-3" strokeWidth={1.75} />
                <span className="truncate text-fg">{file.path}</span>
                {multiRepo && (
                  <span className="ml-auto shrink-0 text-xs text-fg-3">{file.repo}</span>
                )}
              </button>
            ))
          )}
        </div>
      )}
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: a pointer convenience; the textarea is reachable by keyboard. */}
      <div
        onClick={focusInput}
        className={cn(
          "flex cursor-text flex-col gap-1 rounded-composer border border-line-strong bg-raised p-2 shadow-rest transition-shadow",
          dragging && "ring-2 ring-ink",
        )}
      >
        {elements.length > 0 && (
          <div className="px-1 pt-1">
            <ElementChips
              elements={elements}
              onRemove={(i) => setElements(draft, elements.toSpliced(i, 1))}
            />
          </div>
        )}
        {images.images.length > 0 && (
          <ul aria-label="Images" className="flex flex-wrap gap-2 px-1 pt-1">
            {images.images.map((image) => (
              <li key={image.key}>
                <ImageThumb
                  size="sm"
                  src={image.url}
                  alt={image.name}
                  busy={!image.id}
                  onOpen={() => setPreview(image)}
                  onRemove={() => images.remove(image.key)}
                />
              </li>
            ))}
          </ul>
        )}
        {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: same pointer convenience as the block. */}
        <div onClick={focusInput} className="flex items-end gap-1">
          <Button
            variant="ghost"
            size="send"
            type="button"
            aria-label="Add images"
            title="Add images, or paste or drop them here"
            onClick={() => imagePicker.current?.click()}
            className="text-fg-3"
          >
            <Paperclip className="size-4" strokeWidth={1.75} />
          </Button>
          <input
            ref={imagePicker}
            type="file"
            accept={IMAGE_ACCEPT}
            multiple
            hidden
            onChange={(e) => {
              images.add([...(e.target.files ?? [])]);
              e.target.value = "";
              input.current?.focus();
            }}
          />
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
            onPaste={onPaste}
            readOnly={dictating}
            placeholder={
              dictating ? "Listening…" : elements.length > 0 ? "What about this?" : placeholder
            }
            className="field-sizing-content max-h-72 min-w-0 flex-1 resize-none self-center bg-transparent px-1 text-base text-fg outline-none placeholder:text-fg-3"
          />
          {canDictate() && <DictateButton phase={dictation.phase} onClick={dictation.toggle} />}
          {running && !responds ? (
            <Button type="button" size="send" aria-label="Stop" onClick={onStop}>
              <Square className="size-3.5 fill-current" strokeWidth={2} />
            </Button>
          ) : (
            <Button
              type="submit"
              size="send"
              aria-label={size === "start" ? "Start thread" : "Send"}
              disabled={!canSend && !responds}
              // With nothing typed yet it waits; it only dims when it can't send at all.
              className={cn(onSubmit && !hasContent && "disabled:opacity-100")}
            >
              <ArrowUp className="size-4" strokeWidth={2} />
            </Button>
          )}
        </div>
      </div>
      <ImagePreview
        src={preview?.url ?? null}
        alt={preview?.name ?? ""}
        onClose={() => setPreview(null)}
      />
      {options && (
        <div className="flex items-start justify-between gap-4 px-1 pt-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">{options}</div>
          {(onRespond || !running) && (
            <span className="flex h-row shrink-0 items-center text-sm text-fg-3">
              {dictating ? "Listening. Esc to stop" : `↵ to ${enterDoes}`}
            </span>
          )}
        </div>
      )}
    </form>
  );
}
