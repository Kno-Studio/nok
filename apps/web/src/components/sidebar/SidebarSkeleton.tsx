import { SidebarGroup } from "@nok/ui/components/sidebar-group";
import { Loading, Skeleton, SkeletonRows } from "@nok/ui/components/skeleton";

/** A profile's page before its projects arrive. */
export function SidebarSkeleton() {
  return (
    <Loading label="Loading projects" className="flex-1 px-2">
      <SkeletonRows rows={1} icon className="pl-3" />
      <div className="flex h-10 items-end px-3 pb-2">
        <Skeleton className="h-3 w-12" />
      </div>
      <div className="flex flex-col gap-1.5">
        {[4, 2].map((rows) => (
          <SidebarGroup key={rows}>
            <SkeletonRows rows={1} icon />
            <SkeletonRows rows={rows} meta className="pl-8" />
          </SidebarGroup>
        ))}
      </div>
    </Loading>
  );
}
