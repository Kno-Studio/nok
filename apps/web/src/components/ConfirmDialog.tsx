import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export interface ConfirmCopy {
  title: string;
  description: string;
  action: string;
}

interface ConfirmDialogProps {
  copy: ConfirmCopy | null;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({ copy, onConfirm, onClose }: ConfirmDialogProps) {
  return (
    <AlertDialog open={copy !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogTitle>{copy?.title}</AlertDialogTitle>
        <AlertDialogDescription>{copy?.description}</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              onClose();
              onConfirm();
            }}
          >
            {copy?.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export const DISCARD_COPY: ConfirmCopy = {
  title: "Discard this thread’s changes?",
  description:
    "Uncommitted changes in the thread’s worktree are thrown away. Commits stay, and your own checkout isn’t touched.",
  action: "Discard changes",
};

export const DELETE_COPY: ConfirmCopy = {
  title: "Delete this thread?",
  description:
    "Its transcript leaves Nok. Files it changed, commits and any worktree stay on disk.",
  action: "Delete thread",
};
