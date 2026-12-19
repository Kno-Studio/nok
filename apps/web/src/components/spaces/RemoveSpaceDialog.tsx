import type { Space } from "@nok/contracts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";

/** Removing hides the space and its threads; repos on disk are never touched. */
export function RemoveSpaceDialog({
  space,
  onOpenChange,
  onRemove,
}: {
  space: Space | null;
  onOpenChange: (open: boolean) => void;
  onRemove: (space: Space) => void;
}) {
  return (
    <Dialog open={space !== null} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(400px,calc(100vw-48px))] gap-3">
        <DialogTitle>Remove {space?.name}?</DialogTitle>
        <p className="text-sm text-fg-2">
          The space and its threads leave the sidebar. Your repos and their files stay as they are.
        </p>
        <div className="flex justify-end gap-1.5 pt-2">
          <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
          <Button
            onClick={() => {
              if (space) onRemove(space);
              onOpenChange(false);
            }}
          >
            Remove space
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
