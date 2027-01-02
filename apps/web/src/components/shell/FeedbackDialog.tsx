import { Button } from "@nok/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@nok/ui/components/dialog";
import { Switch } from "@nok/ui/components/switch";
import { Textarea } from "@nok/ui/components/textarea";
import { useEffect, useState } from "react";
import { feedbackUrl } from "@/lib/feedback";
import { openInBrowser } from "@/lib/open-link";
import { readDebugInfo } from "@/state/debug-info";
import { ui, useUi } from "@/state/ui";

/** Shows everything that goes into the issue. GitHub shows it again before it's posted. */
export function FeedbackDialog() {
  const open = useUi((s) => s.feedbackOpen);
  const [text, setText] = useState("");
  const [debugInfo, setDebugInfo] = useState("");
  const [withDebug, setWithDebug] = useState(true);
  useEffect(() => {
    if (open) void readDebugInfo().then(setDebugInfo);
  }, [open]);

  const url = text.trim() ? feedbackUrl(text, withDebug ? debugInfo : null) : null;
  const tooLong = text.trim() !== "" && url === null;
  const close = () => ui.set({ feedbackOpen: false });

  return (
    <Dialog open={open} onOpenChange={(feedbackOpen) => ui.set({ feedbackOpen })}>
      <DialogContent className="w-[min(480px,calc(100vw-48px))] gap-4">
        <div className="flex flex-col gap-2">
          <DialogTitle>Send feedback</DialogTitle>
          <DialogDescription>
            This fills in an issue on GitHub, which anyone can read. Nothing is sent until you post
            it there.
          </DialogDescription>
        </div>
        <Textarea
          aria-label="Your feedback"
          placeholder="What broke, or what would make Nok better?"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="max-h-60 min-h-28"
          autoFocus
        />
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-fg">Add debug info</span>
            <Switch
              aria-label="Add debug info"
              checked={withDebug}
              onCheckedChange={setWithDebug}
            />
          </div>
          {withDebug && (
            <pre className="whitespace-pre-wrap break-words rounded-control bg-block p-3 font-mono text-xs text-fg-2">
              {debugInfo}
            </pre>
          )}
        </div>
        <DialogFooter className="items-center">
          {tooLong && (
            <p role="alert" className="mr-auto text-xs text-danger">
              That’s too long for a link. Shorten it, and add the rest on GitHub.
            </p>
          )}
          <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
          <Button
            disabled={!url || (withDebug && !debugInfo)}
            onClick={() => {
              if (!url) return;
              openInBrowser(url);
              setText("");
              close();
            }}
          >
            Continue on GitHub
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
