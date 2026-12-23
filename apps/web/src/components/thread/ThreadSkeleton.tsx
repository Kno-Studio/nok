import { Loading, Skeleton, SkeletonLines, SkeletonRows } from "@nok/ui/components/skeleton";
import { StartLayout } from "./StartLayout";
import { COLUMN } from "./Transcript";

/** A thread on its way: a message, its answer, and the box to reply in. */
export function ThreadSkeleton() {
  return (
    <Loading label="Loading thread" className="flex h-full flex-col px-8 pt-8 pb-4">
      <div className={`${COLUMN} mx-auto flex flex-1 flex-col gap-6`}>
        <Skeleton className="h-10 w-1/2 self-end rounded-row" />
        <Skeleton className="h-3 w-24" />
        <SkeletonLines lines={5} />
      </div>
      <div className={`${COLUMN} mx-auto`}>
        <Skeleton className="h-24 rounded-panel" />
      </div>
    </Loading>
  );
}

/** The start screen before the projects arrive. */
export function NewThreadSkeleton() {
  return (
    <Loading className="h-full">
      <StartLayout
        heading={<Skeleton className="h-7 w-64" />}
        below={<SkeletonRows rows={3} icon meta />}
      >
        <Skeleton className="h-28 rounded-panel" />
        <div className="h-9" />
      </StartLayout>
    </Loading>
  );
}
