import type { Space } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@nok/ui/components/dialog";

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
      <DialogContent showCloseButton={false} className="w-[min(400px,calc(100vw-48px))] gap-3">
        <DialogTitle>Remove {space?.name}?</DialogTitle>
        <DialogDescription>
          It leaves the sidebar with its threads. Your files stay as they are.
        </DialogDescription>
        <DialogFooter className="pt-2">
          <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
          <Button
            onClick={() => {
              if (space) onRemove(space);
              onOpenChange(false);
            }}
          >
            Remove
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
