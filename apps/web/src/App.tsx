import { useCallback, useState } from "react";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { NewThread } from "@/components/thread/NewThread";
import { ShortcutHints } from "@/components/thread/ShortcutHints";
import { ThreadHeader } from "@/components/thread/ThreadHeader";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Workbench } from "@/components/workbench/Workbench";
import { useDaemonStatus } from "@/hooks/useDaemonStatus";
import { useShortcut } from "@/hooks/useShortcut";
import { demoProfiles, demoUsage } from "@/lib/demo";

export function App() {
  const daemonStatus = useDaemonStatus();
  const [profileIndex, setProfileIndex] = useState(0);
  const [activeSpaceId, setActiveSpaceId] = useState(demoProfiles[0]?.spaces[0]?.id);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [workbenchOpen, setWorkbenchOpen] = useState(false);

  const toggleSidebar = useCallback(() => setSidebarOpen((open) => !open), []);
  const toggleWorkbench = useCallback(() => setWorkbenchOpen((open) => !open), []);
  useShortcut("b", toggleSidebar);
  useShortcut("j", toggleWorkbench);

  const activeSpace = demoProfiles
    .flatMap((profile) => profile.spaces)
    .find((space) => space.id === activeSpaceId);

  return (
    <TooltipProvider delay={400}>
      <div className="flex h-full bg-wash text-ink">
        {sidebarOpen && (
          <Sidebar
            profiles={demoProfiles}
            profileIndex={profileIndex}
            onProfileChange={setProfileIndex}
            activeSpaceId={activeSpaceId}
            onSelectSpace={setActiveSpaceId}
          />
        )}
        <main className="relative flex min-w-0 flex-[999_1_560px] flex-col">
          <ThreadHeader
            spaceName={activeSpace?.name ?? "No space"}
            threadTitle="New thread"
            usage={demoUsage}
            workbenchOpen={workbenchOpen}
            onToggleWorkbench={toggleWorkbench}
          />
          <div className="relative flex min-h-0 flex-1">
            <div className="relative min-w-0 flex-1">
              <NewThread daemonStatus={daemonStatus} />
            </div>
            {workbenchOpen && <Workbench />}
          </div>
          <ShortcutHints />
        </main>
      </div>
    </TooltipProvider>
  );
}
