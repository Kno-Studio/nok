import { Folder, Plus } from "lucide-react";
import type { ReactNode } from "react";
import type { Profile } from "@/lib/demo";
import { RowCount, SidebarRow } from "./SidebarRow";

interface ProfilePanelProps {
  profile: Profile;
  activeSpaceId: string | undefined;
  onSelectSpace: (spaceId: string) => void;
  /** The space's threads; the empty note shows when this is missing. */
  threads?: ReactNode;
}

/** A profile's spaces and threads. Panels sit side by side and the sidebar swipes between them. */
export function ProfilePanel({
  profile,
  activeSpaceId,
  onSelectSpace,
  threads,
}: ProfilePanelProps) {
  return (
    <div>
      <div className="flex items-baseline justify-between px-2.5 pt-5.5 pb-2">
        <span className="text-xs font-semibold text-ink">{profile.name}</span>
        <span className="text-meta text-fg-subtle">Spaces</span>
      </div>
      <nav aria-label={`${profile.name} spaces`} className="flex flex-col gap-px">
        {profile.spaces.map((space) => (
          <SidebarRow
            key={space.id}
            icon={<Folder />}
            label={space.name}
            trailing={<RowCount value={space.repoCount} />}
            active={space.id === activeSpaceId}
            onClick={() => onSelectSpace(space.id)}
          />
        ))}
        <SidebarRow icon={<Plus />} label="New space" tone="muted" />
      </nav>
      <div className="flex flex-col gap-1.5 px-2.5 pt-6">
        <span className="text-meta text-fg-subtle">Threads</span>
        {threads ?? <p className="text-note text-fg-muted">{profile.emptyThreadsNote}</p>}
      </div>
    </div>
  );
}
