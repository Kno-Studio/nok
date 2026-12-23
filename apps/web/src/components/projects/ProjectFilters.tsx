import type { Profile } from "@nok/contracts";
import { SidebarMeta, SidebarRow } from "@nok/ui/components/sidebar-row";
import {
  type ActivityFilter,
  type FolderFilter,
  filterProjects,
  type Project,
  type ProjectFilter,
} from "@/lib/project-filter";

const FOLDERS: { id: FolderFilter; label: string }[] = [
  { id: "any", label: "Any" },
  { id: "single", label: "Single folder" },
  { id: "multi", label: "Multiple folders" },
];
const ACTIVITY: { id: ActivityFilter; label: string }[] = [
  { id: "any", label: "Any time" },
  { id: "working", label: "Working now" },
  { id: "week", label: "Past week" },
  { id: "quiet", label: "Quiet for a week" },
  { id: "empty", label: "No threads" },
];

function Group<T extends string | null>({
  title,
  options,
  value,
  count,
  onChange,
}: {
  title: string;
  options: { id: T; label: string }[];
  value: T;
  /** How many projects an option would show, with the other filters as they are. */
  count: (id: T) => number;
  onChange: (id: T) => void;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-px">
      <h3 className="px-2 pb-1 text-xs text-fg-3">{title}</h3>
      {options.map(({ id, label }) => (
        <SidebarRow
          key={id ?? "all"}
          label={label}
          active={id === value}
          trailing={<SidebarMeta>{count(id)}</SidebarMeta>}
          onClick={() => onChange(id)}
        />
      ))}
    </section>
  );
}

export function ProjectFilters({
  projects,
  profiles,
  filter,
  onChange,
}: {
  projects: Project[];
  profiles: Profile[];
  filter: ProjectFilter;
  onChange: (patch: Partial<ProjectFilter>) => void;
}) {
  const count = (patch: Partial<ProjectFilter>) =>
    filterProjects(projects, { ...filter, ...patch }).length;
  return (
    <>
      {profiles.length > 1 && (
        <Group
          title="Profile"
          options={[
            { id: null, label: "All profiles" },
            ...profiles.map(({ id, name }) => ({ id, label: name })),
          ]}
          value={filter.profileId}
          count={(profileId) => count({ profileId })}
          onChange={(profileId) => onChange({ profileId })}
        />
      )}
      <Group
        title="Folders"
        options={FOLDERS}
        value={filter.folders}
        count={(folders) => count({ folders })}
        onChange={(folders) => onChange({ folders })}
      />
      <Group
        title="Activity"
        options={ACTIVITY}
        value={filter.activity}
        count={(activity) => count({ activity })}
        onChange={(activity) => onChange({ activity })}
      />
    </>
  );
}
