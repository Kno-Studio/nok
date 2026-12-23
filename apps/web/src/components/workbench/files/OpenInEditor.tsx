import type { EditorId } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { SquareArrowOutUpRight } from "lucide-react";
import { useEffect, useState } from "react";
import { getSession } from "@/state/session";
import { openSettings, useUi } from "@/state/ui";

export const EDITOR_NAMES: Record<EditorId, string> = {
  vscode: "VS Code",
  cursor: "Cursor",
  zed: "Zed",
};

let found: Promise<EditorId[]> | null = null;
/** Asked once per page: editors don't come and go while Nok runs. */
export function detectEditors(): Promise<EditorId[]> {
  found ??= getSession()
    .request("editors.list", {})
    .then(
      (r) => r.editors,
      () => {
        found = null;
        return [];
      },
    );
  return found;
}

export function useEditors(): EditorId[] | null {
  const [editors, setEditors] = useState<EditorId[] | null>(null);
  useEffect(() => {
    void detectEditors().then(setEditors);
  }, []);
  return editors;
}

interface OpenInEditorProps {
  spaceId: string;
  threadId: string | null;
  repo: string;
  path: string;
  line?: number;
}

export function OpenInEditor(props: OpenInEditorProps) {
  const editors = useEditors();
  const chosen = useUi((s) => s.editor);
  if (!editors || editors.length === 0) return null;
  const editor = chosen && editors.includes(chosen) ? chosen : (editors[0] as EditorId);
  const session = getSession();
  return (
    <Button
      variant="ghost"
      size="xs"
      title={`Open in ${EDITOR_NAMES[editor]}`}
      onClick={() => session.run(session.request("editor.open", { ...props, editor }))}
      onContextMenu={(e) => {
        e.preventDefault();
        openSettings("general");
      }}
    >
      <SquareArrowOutUpRight className="size-3.5" strokeWidth={1.75} />
      {EDITOR_NAMES[editor]}
    </Button>
  );
}
