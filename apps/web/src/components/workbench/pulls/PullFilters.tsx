import type { Space } from "@nok/contracts";
import { Input } from "@nok/ui/components/input";
import { Toggle } from "@nok/ui/components/toggle";
import type { StateFilter } from "@/lib/pulls";
import { pulls, setPullFilter, usePulls } from "@/state/pulls";
import { Choice } from "../Choice";
import { RefreshButton } from "../RefreshButton";

const STATES: { id: StateFilter; label: string }[] = [
  { id: "all", label: "Any state" },
  { id: "open", label: "Open" },
  { id: "merged", label: "Merged" },
  { id: "closed", label: "Closed" },
];

/** Search, project, state and the open thread, with a refresh. */
export function PullFilters({
  search,
  onSearch,
  spaces,
  current,
  inThread,
  loading,
  onRefresh,
}: {
  search: string;
  onSearch: (search: string) => void;
  spaces: Space[];
  current: Space | undefined;
  inThread: boolean;
  loading: boolean;
  onRefresh: () => void;
}) {
  const project = usePulls((s) => s.project);
  const state = usePulls((s) => s.state);
  const threadOnly = usePulls((s) => s.threadOnly);
  const projects = [
    { id: "current", label: current?.name ?? "This project" },
    { id: "all", label: "All projects" },
    ...spaces.filter((s) => s.id !== current?.id).map((s) => ({ id: s.id, label: s.name })),
  ];
  return (
    <div className="flex shrink-0 flex-col gap-1 px-3 pb-2">
      <div className="flex items-center gap-1">
        <Input
          type="search"
          aria-label="Search pull requests"
          placeholder="Search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
        <RefreshButton loading={loading} onClick={onRefresh} />
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {!(inThread && threadOnly) && (
          <Choice
            label="Project"
            options={projects}
            value={projects.some((p) => p.id === project) ? project : "current"}
            onChange={(next) => setPullFilter({ project: next })}
          />
        )}
        <Choice
          label="State"
          options={STATES}
          value={state}
          onChange={(next) => setPullFilter({ state: next })}
        />
        {inThread && (
          <Toggle
            pressed={threadOnly}
            onPressedChange={(pressed) => pulls.set({ threadOnly: pressed })}
          >
            This thread
          </Toggle>
        )}
      </div>
    </div>
  );
}
