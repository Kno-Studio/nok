import { Button } from "@nok/ui/components/button";
import { Textarea } from "@nok/ui/components/textarea";
import { type KeyboardEvent, useState } from "react";

interface MessageEditorProps {
  text: string;
  /** A message that carries images needs no text. */
  canBeEmpty: boolean;
  onCancel: () => void;
  onSave: (text: string) => Promise<boolean>;
}

/** Rewrites a sent message in place. Enter sends it, Escape leaves it as it was. */
export function MessageEditor({ text, canBeEmpty, onCancel, onSave }: MessageEditorProps) {
  const [value, setValue] = useState(text);
  const [saving, setSaving] = useState(false);
  const canSave = !saving && (canBeEmpty || value.trim().length > 0);

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    // Once it's replaced this message is gone, and the editor with it.
    if (!(await onSave(value.trim()))) setSaving(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onCancel();
    } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void save();
    }
  };

  return (
    <div className="flex w-full flex-col gap-2">
      <Textarea
        aria-label="Edit message"
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onFocus={(e) => e.target.setSelectionRange(value.length, value.length)}
        onKeyDown={onKeyDown}
        className="text-base"
      />
      <div className="flex items-center justify-end gap-2">
        <span className="mr-auto text-xs text-fg-3">
          Replaces everything after it. Files stay as they are.
        </span>
        <Button variant="soft" onClick={onCancel}>
          Cancel
        </Button>
        <Button disabled={!canSave} onClick={() => void save()}>
          Send
        </Button>
      </div>
    </div>
  );
}
