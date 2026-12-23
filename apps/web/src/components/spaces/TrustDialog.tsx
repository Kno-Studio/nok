import type { Space } from "@nok/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@nok/ui/components/alert-dialog";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { FolderGit2 } from "lucide-react";
import { useRef, useState } from "react";
import { getSession } from "@/state/session";
import { ui, useUi } from "@/state/ui";

/** Asked when Full access is picked in a space with folders you haven't trusted yet. */
export function TrustDialog() {
  const asking = useUi((s) => s.trusting);
  // Keeps the text in place while the dialog fades out.
  const last = useRef<Space | null>(null);
  if (asking) last.current = asking;
  const space = last.current;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const folders = space?.repos.filter((r) => !r.trusted) ?? [];
  const one = folders.length === 1;

  const close = () => {
    setError(null);
    ui.set({ trusting: null });
  };
  const trust = () => {
    const session = getSession();
    setBusy(true);
    Promise.all(folders.map((r) => session.trustRepo(r.path, true)))
      .then(
        () => {
          session.setPermission("full_access");
          close();
        },
        (e: Error) => setError(e.message),
      )
      .finally(() => setBusy(false));
  };

  return (
    <AlertDialog open={asking !== null} onOpenChange={(open) => !open && close()}>
      <AlertDialogContent className="w-[min(480px,calc(100vw-48px))]">
        <AlertDialogTitle>Trust {one ? "this folder" : "these folders"}?</AlertDialogTitle>
        <AlertDialogDescription>
          With Full access, the agent edits files and runs commands without asking you. Instructions
          hidden in a project could make it do something harmful, so only trust code you know.
        </AlertDialogDescription>
        <ul className="flex flex-col gap-1 rounded-row bg-inset p-1">
          {folders.map((repo) => (
            <li key={repo.path} className="flex items-center gap-2 px-2 py-1">
              <FolderGit2 aria-hidden="true" className="size-4 text-fg-3" strokeWidth={1.75} />
              <span className="flex min-w-0 flex-col">
                <span className="text-sm text-fg">{repo.name}</span>
                <span className="font-mono text-xs break-all text-fg-3">{repo.path}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-fg-3">
          This also turns on always-allow rules that came with{" "}
          {one ? "the project" : "the projects"}. You can take it back in Settings › Permissions.
        </p>
        {error && <NoticeRow tone="danger">{error}</NoticeRow>}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction disabled={busy} onClick={trust}>
            Trust and turn on Full access
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
