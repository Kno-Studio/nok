import { activeProfileId } from "@nok/client-runtime";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@nok/ui/components/alert-dialog";
import { ProjectsDialog } from "@/components/projects/ProjectsDialog";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { FolderDialog } from "@/components/spaces/FolderDialog";
import { RemoveSpaceDialog } from "@/components/spaces/RemoveSpaceDialog";
import { SpaceDialog } from "@/components/spaces/SpaceDialog";
import { TrustDialog } from "@/components/spaces/TrustDialog";
import { openProject } from "@/state/projects";
import { getSession, useNok } from "@/state/session";
import { ui, useUi } from "@/state/ui";
import { CommandRunDialog } from "./CommandRunDialog";
import { FeedbackDialog } from "./FeedbackDialog";

/** Every dialog the shell can open, driven by the UI store. */
export function Dialogs() {
  const settingsOpen = useUi((s) => s.settingsOpen);
  const spaceDialog = useUi((s) => s.spaceDialog);
  const folderDialog = useUi((s) => s.folderDialog);
  const removing = useUi((s) => s.removingSpace);
  const confirm = useUi((s) => s.confirm);
  const session = getSession();
  const editing = spaceDialog.open ? spaceDialog.space : undefined;
  const profiles = useNok((s) => s.profiles);
  const profileId = useNok(activeProfileId);

  return (
    <>
      <SettingsDialog />
      <ProjectsDialog />
      {/* Settings has its own, so that closing one leaves the other open. */}
      {!settingsOpen && <CommandRunDialog />}
      <FolderDialog
        open={folderDialog}
        onOpenChange={(open) => ui.set({ folderDialog: open })}
        title="Open folder"
        action="Open"
        onPick={openProject}
      />
      <SpaceDialog
        open={spaceDialog.open}
        space={editing}
        onOpenChange={(open) => !open && ui.set({ spaceDialog: { open: false } })}
        inspectRepo={session.inspectRepo}
        suggestRepos={session.suggestRepos}
        profiles={profiles ?? []}
        defaultProfileId={profileId}
        onSave={(name, repoPaths, profileId) =>
          editing
            ? session.updateSpace({ spaceId: editing.id, name, repoPaths, profileId })
            : session.createSpace({ name, repoPaths, profileId })
        }
      />
      <RemoveSpaceDialog
        space={removing}
        onOpenChange={(open) => !open && ui.set({ removingSpace: null })}
        onRemove={(s) => session.removeSpace(s.id)}
      />
      <TrustDialog />
      <FeedbackDialog />
      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && ui.set({ confirm: null })}
      >
        <AlertDialogContent>
          <AlertDialogTitle>{confirm?.copy.title}</AlertDialogTitle>
          <AlertDialogDescription>{confirm?.copy.description}</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const run = confirm?.run;
                ui.set({ confirm: null });
                run?.();
              }}
            >
              {confirm?.copy.action}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
