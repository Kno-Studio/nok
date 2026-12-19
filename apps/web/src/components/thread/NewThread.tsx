import type { DaemonStatus } from "@/lib/daemon-client";
import { demoRepoChip, demoStartItems } from "@/lib/demo";
import { greeting } from "@/lib/greeting";
import { Composer } from "./Composer";
import { ComposerOptions } from "./ComposerOptions";
import { Notice } from "./Notice";
import { StartList } from "./StartList";

/**
 * The empty thread: composer dead centre, greeting above, settings and suggestions below.
 * Above and below are positioned off the composer so it never moves as they change.
 */
export function NewThread({ daemonStatus }: { daemonStatus: DaemonStatus }) {
  return (
    <div className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center px-8">
      <div className="relative w-full max-w-160">
        <div className="absolute inset-x-0 bottom-full flex flex-col gap-5.5 pb-5.5">
          {daemonStatus === "offline" && (
            <Notice>
              Can’t reach the Nok daemon. Run <code className="font-mono text-xs">pnpm dev</code>,
              then this page reconnects by itself.
            </Notice>
          )}
          <div>
            <p className="mb-1.5 text-base text-fg-muted">{greeting()}</p>
            <h1 className="text-display font-semibold tracking-display">What should we work on?</h1>
          </div>
        </div>

        <Composer />

        <div className="absolute inset-x-0 top-full">
          <ComposerOptions repoLabel={demoRepoChip} agentLabel="Claude" modeLabel="Supervised" />
          <StartList items={demoStartItems} />
        </div>
      </div>
    </div>
  );
}
