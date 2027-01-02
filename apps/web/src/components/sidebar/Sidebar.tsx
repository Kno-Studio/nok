import {
  activeProfileId,
  activeSpace,
  desktopBridge,
  spacesOf,
  type ThreadState,
} from "@nok/client-runtime";
import { Button } from "@nok/ui/components/button";
import { PageDots } from "@nok/ui/components/page-dots";
import { SwipePages } from "@nok/ui/components/swipe-pages";
import { Tooltip, TooltipContent, TooltipTrigger } from "@nok/ui/components/tooltip";
import { cn } from "cn";
import { MessageSquareText, Search, Settings } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { NokMark } from "@/components/NokMark";
import { useFolderDrop } from "@/hooks/useFolderDrop";
import { Keys } from "@/shortcuts/Keys";
import type { ShortcutId } from "@/shortcuts/registry";
import { useAppearance } from "@/state/appearance";
import { useLayout } from "@/state/layout";
import { getSession, useNok } from "@/state/session";
import { openSettings, showThread, ui } from "@/state/ui";
import { ProfilePage } from "./ProfilePage";
import { ProfileSwitcher } from "./ProfileSwitcher";
import { SidebarSkeleton } from "./SidebarSkeleton";
import { UpdateNotice } from "./UpdateNotice";
import { WorkingThreads } from "./WorkingThreads";

function FooterAction({
  label,
  keys,
  onClick,
  children,
}: {
  label: string;
  keys?: ShortcutId;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button variant="quiet" size="icon-sm" aria-label={label} onClick={onClick}>
            {children}
          </Button>
        }
      />
      <TooltipContent side="top">
        {label} {keys && <Keys id={keys} />}
      </TooltipContent>
    </Tooltip>
  );
}

const wantsAttention = (t: ThreadState) => t.status === "waiting" || t.unread;

/** A page per profile, swiped with two fingers; the name and the dots follow the swipe. */
export function Sidebar() {
  const profiles = useNok((s) => s.profiles);
  const current = useNok(activeProfileId);
  const spaces = useNok((s) => s.spaces);
  const threads = useNok((s) => s.threads);
  const activeSpaceId = useNok((s) => activeSpace(s)?.id ?? null);
  const activeThreadId = useNok((s) => s.activeThreadId);
  const [near, setNear] = useState(current);
  useEffect(() => setNear(current), [current]);

  const drop = useFolderDrop();
  const flipped = useLayout((s) => s.current.sidebar.side === "right");
  const treeLines = useAppearance((a) => a.treeLines);
  const swipeProfiles = useAppearance((a) => a.swipeProfiles);

  const threadsBySpace = useMemo(() => {
    const map = new Map<string, ThreadState[]>();
    for (const id of threads.order) {
      const thread = threads.byId[id];
      if (!thread?.spaceId || thread.parent) continue;
      map.set(thread.spaceId, [...(map.get(thread.spaceId) ?? []), thread]);
    }
    return map;
  }, [threads]);

  const select = (profileId: string) => {
    if (profileId === current) return;
    getSession().selectProfile(profileId);
    showThread();
  };

  return (
    <aside
      aria-label="Sidebar"
      data-tree-lines={treeLines ? "on" : "off"}
      className={cn(
        "flex h-full min-w-0 flex-col bg-raised transition-colors",
        drop.over && "bg-selected",
      )}
      {...drop.props}
    >
      <div
        className={cn(
          "app-drag flex h-header shrink-0 items-center gap-1",
          flipped ? "pr-toggle pl-4" : "pr-2 pl-toggle-inset",
        )}
      >
        <NokMark size={14} />
        <ProfileSwitcher shown={near} />
      </div>
      {profiles && spaces ? (
        <SwipePages
          className="min-h-0 flex-1"
          current={current}
          swipeable={swipeProfiles}
          onFingers={desktopBridge()?.onFingers}
          onNear={setNear}
          onSettle={select}
          pages={profiles.map((profile) => ({
            id: profile.id,
            content: (
              <ProfilePage
                spaces={spacesOf(spaces, profile.id)}
                threadsBySpace={threadsBySpace}
                activeSpaceId={activeSpaceId}
                activeThreadId={activeThreadId}
              />
            ),
          }))}
        />
      ) : (
        <SidebarSkeleton />
      )}
      <WorkingThreads />
      <UpdateNotice />
      <div className="flex shrink-0 items-center justify-between p-2">
        <FooterAction label="Settings" keys="settings" onClick={() => openSettings()}>
          <Settings className="size-4" strokeWidth={1.75} />
        </FooterAction>
        {profiles && profiles.length > 1 && (
          <PageDots
            label="Profiles"
            current={near}
            onSelect={select}
            pages={profiles.map((profile) => ({
              id: profile.id,
              label: profile.name,
              attention: spacesOf(spaces, profile.id).some((space) =>
                threadsBySpace.get(space.id)?.some(wantsAttention),
              ),
            }))}
          />
        )}
        <div className="flex items-center gap-1">
          <FooterAction label="Send feedback" onClick={() => ui.set({ feedbackOpen: true })}>
            <MessageSquareText className="size-4" strokeWidth={1.75} />
          </FooterAction>
          <FooterAction label="Search" keys="palette" onClick={() => ui.set({ paletteOpen: true })}>
            <Search className="size-4" strokeWidth={1.75} />
          </FooterAction>
        </div>
      </div>
    </aside>
  );
}
