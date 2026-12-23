import type { Space } from "@nok/contracts";
import { Folder, Folders } from "lucide-react";
import { isMulti } from "@/lib/project-filter";

/** One folder, or a stack of them for a project over several. */
export function ProjectIcon({ space, className }: { space: Space; className?: string }) {
  const Icon = isMulti(space) ? Folders : Folder;
  return <Icon aria-hidden="true" strokeWidth={1.75} className={className} />;
}
