import { desktopBridge } from "@nok/client-runtime";
import type { AgentSession } from "@nok/contracts";
import { toast } from "@nok/ui/components/sonner";
import { getSession } from "@/state/session";
import { showNewThread, ui } from "@/state/ui";

/** Opens a folder as a project, with a new thread ready to type in. */
export async function openProject(path: string): Promise<void> {
  const { space, wholeRepo } = await getSession().openProject(path);
  showNewThread();
  if (wholeRepo) toast(`Opened the whole repo, ${space.name}`);
}

/** Carries on an agent's own session with the next message. */
export function pickUp(picked: AgentSession) {
  const session = getSession();
  if (picked.agent !== session.getState().newThreadAgent) {
    session.setModel("default", picked.agent);
  }
  ui.set({ resume: picked });
}

/** The same from outside its project, which is opened first. */
export async function openAndPickUp(picked: AgentSession): Promise<void> {
  await openProject(picked.cwd);
  pickUp(picked);
}

/** The system's picker in the desktop app; in a browser, a list of folders from the daemon. */
export async function openFolder(): Promise<void> {
  const bridge = desktopBridge();
  if (!bridge) {
    ui.set({ folderDialog: true, settingsOpen: false });
    return;
  }
  const path = await bridge.pickFolder();
  if (path) getSession().run(openProject(path));
}
