import { activeProfileId, activeSpace, spacesOf, type ThreadState } from "@nok/client-runtime";
import { Button } from "@nok/ui/components/button";
import { PageDots } from "@nok/ui/components/page-dots";
import { Skeleton } from "@nok/ui/components/skeleton";
import { SwipePages } from "@nok/ui/components/swipe-pages";
import { Tooltip, TooltipContent, TooltipTrigger } from "@nok/ui/components/tooltip";
import { cn } from "cn";
import { Search, Settings } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useFolderDrop } from "@/hooks/useFolderDrop";
import { Keys } from "@/shortcuts/Keys";
import type { ShortcutId } from "@/shortcuts/registry";
import { getSession, useNok } from "@/state/session";
import { openSettings, showThread, ui } from "@/state/ui";
import { ProfilePage } from "./ProfilePage";
import { ProfileSwitcher } from "./ProfileSwitcher";
import { WorkingThreads } from "./WorkingThreads";

function FooterAction({
  label,
  keys,
  onClick,
  children,
}: {
  label: string;
  keys: ShortcutId;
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
        {label} <Keys id={keys} />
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
      className={cn(
        "flex h-full min-w-0 flex-col bg-raised transition-colors",
        drop.over && "bg-selected",
      )}
      {...drop.props}
    >
      <div className="app-drag flex h-header shrink-0 items-center pr-2 pl-toggle-inset">
        <ProfileSwitcher shown={near} />
      </div>
      {profiles && spaces ? (
        <SwipePages
          className="min-h-0 flex-1"
          current={current}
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
        <div className="flex flex-1 flex-col gap-2 px-5 pt-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-32" />
        </div>
      )}
      <WorkingThreads />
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
        <FooterAction label="Search" keys="palette" onClick={() => ui.set({ paletteOpen: true })}>
          <Search className="size-4" strokeWidth={1.75} />
        </FooterAction>
      </div>
    </aside>
  );
}
