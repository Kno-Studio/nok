import { demoStartItems } from "@/lib/demo";
import { greeting } from "@/lib/greeting";
import { Composer } from "./Composer";
import { ComposerOptions } from "./ComposerOptions";
import { Notice } from "./Notice";
import { StartList } from "./StartList";

interface NewThreadProps {
  /** One line telling the user what blocks them (daemon offline, Claude signed out...). */
  notice: string | null;
  repoLabel: string;
  onSubmit?: (text: string) => void;
}

/**
 * The empty thread: composer dead centre, greeting above, settings and suggestions below.
 * Above and below are positioned off the composer so it never moves as they change.
 */
export function NewThread({ notice, repoLabel, onSubmit }: NewThreadProps) {
  return (
    <div className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center px-8">
      <div className="relative w-full max-w-3xl">
        <div className="absolute inset-x-0 bottom-full flex flex-col gap-5.5 pb-5.5">
          {notice && <Notice>{notice}</Notice>}
          <div>
            <p className="mb-1.5 text-base text-fg-muted">{greeting()}</p>
            <h1 className="text-display font-semibold tracking-display">What should we work on?</h1>
          </div>
        </div>

        <Composer onSubmit={onSubmit} />

        <div className="absolute inset-x-0 top-full">
          <ComposerOptions
            repoLabel={repoLabel}
            agentLabel="Claude"
            modeLabel="Supervised"
            sendHint
          />
          <StartList items={demoStartItems} />
        </div>
      </div>
    </div>
  );
}
