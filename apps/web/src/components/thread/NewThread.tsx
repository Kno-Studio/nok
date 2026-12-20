import type { RepoFile } from "@nok/contracts";
import { FolderPlus } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { greeting } from "@/lib/greeting";
import { Composer } from "./Composer";
import { ComposerOptions } from "./ComposerOptions";
import { Notice } from "./Notice";

interface NewThreadProps {
  notice: string | null;
  needsSpace: boolean;
  onAddSpace: () => void;
  repoChip?: ReactNode;
  threadModeChip?: ReactNode;
  agentChip?: ReactNode;
  onSubmit?: (text: string) => void;
  composerAbove?: ReactNode;
  below?: ReactNode;
  files?: () => Promise<RepoFile[]>;
  multiRepo?: boolean;
}

export function NewThread({
  notice,
  needsSpace,
  onAddSpace,
  repoChip,
  threadModeChip,
  agentChip,
  onSubmit,
  composerAbove,
  below,
  files,
  multiRepo,
}: NewThreadProps) {
  return (
    <div className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center px-8">
      <div className="relative w-full max-w-3xl">
        <div className="absolute inset-x-0 bottom-full flex flex-col gap-5.5 pb-5.5">
          {notice && <Notice>{notice}</Notice>}
          <div>
            <p className="mb-1.5 text-base text-fg-muted">{greeting()}</p>
            <h1 className="text-display font-semibold tracking-display">
              {needsSpace ? "Add a repo to start" : "What should we work on?"}
            </h1>
          </div>
        </div>

        {needsSpace ? (
          <div className="flex flex-col items-start gap-4">
            <p className="max-w-lg text-base text-fg-2">
              A space is one or more repos that make up a system, like an API and its web app.
              Threads in it can read, search and edit all of them.
            </p>
            <Button onClick={onAddSpace}>
              <FolderPlus className="size-3.5" strokeWidth={1.75} />
              Add space
            </Button>
          </div>
        ) : (
          <>
            <Composer
              onSubmit={onSubmit}
              above={composerAbove}
              files={files}
              multiRepo={multiRepo}
            />
            <div className="absolute inset-x-0 top-full flex flex-col gap-6">
              <ComposerOptions
                repoChip={repoChip}
                threadModeChip={threadModeChip}
                agentChip={agentChip}
                modeLabel="Supervised"
                sendHint
              />
              {below}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
