import { type BrowserLook, DEFAULT_LOOK, isLocalUrl, screenOf, toWebUrl } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { EmptyState } from "@nok/ui/components/empty-state";
import { Input } from "@nok/ui/components/input";
import { cn } from "cn";
import { ArrowLeft, ArrowRight, Bug, Ellipsis, ExternalLink, RotateCw, X } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { useNativeView } from "@/hooks/useNativeView";
import { openInBrowser } from "@/lib/open-link";
import { browserBridge, usePage } from "@/state/browser";
import { pageKey, type Scope } from "@/state/workbench";
import { LookMenu } from "./LookMenu";
import { PointButton, PointHint, usePointing } from "./PointButton";
import { ServerList, ServerMenu } from "./Servers";

const isPage = (url: string | undefined) => url !== undefined && /^https?:/.test(url);

function BarButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      variant="quiet"
      size="icon-sm"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="[&_svg]:size-4 [&_svg]:stroke-[1.75]"
    >
      {children}
    </Button>
  );
}

/** As large as the pane allows, in the shape of the screen and no larger than it. */
function screenStyle(look: BrowserLook): CSSProperties | undefined {
  const screen = screenOf(look);
  if (!screen) return undefined;
  const { width, height } = screen;
  return {
    width: `min(${width}px, 100cqw - 2rem, (100cqh - 2rem) * ${width / height})`,
    height: "auto",
    aspectRatio: `${width} / ${height}`,
  };
}

/** A web page the user and the thread's agent both see and use. Only the desktop app has it. */
export function BrowserPane({
  scope,
  id,
  url,
}: {
  scope: Scope;
  id: string | undefined;
  url: string | null;
}) {
  const bridge = browserBridge();
  const tab = pageKey(scope, id);
  const page = usePage(scope, id);
  const host = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const open = isPage(page?.url);
  const error = page && !page.loading ? page.error : null;
  const still = useNativeView(host, tab, open && !error);
  const pointing = usePointing(tab, scope);
  const look = page?.look ?? DEFAULT_LOOK;
  const address = open ? (page?.url ?? "") : (url ?? "");

  // The app was closed since: bring back the page the tab had.
  const missing = page === undefined;
  useEffect(() => {
    if (missing && url) void bridge?.open(tab, url).catch(() => {});
    else if (missing) field.current?.focus();
  }, [missing, url, tab, bridge]);

  if (!bridge) {
    return (
      <EmptyState title="Only in the desktop app">
        Open Nok’s desktop app to browse here, and to let agents try your app.
      </EmptyState>
    );
  }

  const openHere = (next: string) => void bridge.open(tab, next).catch(() => {});
  const go = () => {
    const next = toWebUrl(typed ?? address);
    if (!next) return;
    setTyped(null);
    field.current?.blur();
    openHere(next);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b border-line px-2 pb-2">
        <BarButton
          label="Back"
          disabled={!page?.canGoBack}
          onClick={() => bridge.move(tab, "back")}
        >
          <ArrowLeft />
        </BarButton>
        <BarButton
          label="Forward"
          disabled={!page?.canGoForward}
          onClick={() => bridge.move(tab, "forward")}
        >
          <ArrowRight />
        </BarButton>
        <BarButton
          label={page?.loading ? "Stop" : "Reload"}
          disabled={!page}
          onClick={() => bridge.move(tab, page?.loading ? "stop" : "reload")}
        >
          {page?.loading ? <X /> : <RotateCw />}
        </BarButton>
        <form
          className="min-w-0 flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            go();
          }}
        >
          <Input
            ref={field}
            aria-label="Address"
            placeholder="localhost:3000"
            spellCheck={false}
            autoComplete="off"
            value={typed ?? address}
            aria-invalid={typed !== null && typed !== "" && !toWebUrl(typed)}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setTyped(e.target.value)}
            onBlur={() => setTyped(null)}
            onKeyDown={(e) => {
              if (e.key === "Escape") e.currentTarget.blur();
            }}
          />
        </form>
        <ServerMenu scope={scope} onOpen={openHere} />
        <PointButton
          on={pointing.what !== null}
          disabled={!open || error !== null}
          onClick={() => pointing.point(pointing.what ? null : "element")}
        />
        <LookMenu look={look} disabled={!open} onChange={(next) => bridge.look(tab, next)} />
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="quiet" size="icon-sm" aria-label="More" disabled={!open}>
                <Ellipsis className="size-4" strokeWidth={1.75} />
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-auto min-w-48">
            <DropdownMenuItem onClick={() => openInBrowser(address)}>
              <ExternalLink /> Open in your browser
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => bridge.move(tab, "inspect")}>
              <Bug /> Developer tools
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {pointing.what && <PointHint what={pointing.what} point={pointing.point} />}
      <div
        className={cn(
          "@container-size relative min-h-0 flex-1",
          open && !error && "bg-canvas",
          screenOf(look) && "flex items-center justify-center",
        )}
      >
        {error ? (
          <EmptyState
            title="The page didn’t load"
            action={
              <Button variant="soft" onClick={() => bridge.move(tab, "reload")}>
                Try again
              </Button>
            }
          >
            {isLocalUrl(address) ? "Is its server running? " : ""}
            {error}
          </EmptyState>
        ) : open ? (
          <div ref={host} className="relative size-full" style={screenStyle(look)}>
            {still && (
              <>
                <img src={still} alt="" className="absolute inset-0 size-full" />
                {/* Menus are see-through, and only readable over the app's own colour. */}
                <div className="absolute inset-0 hidden bg-canvas/75 in-[:has(>[data-base-ui-portal]>*)]:block" />
              </>
            )}
          </div>
        ) : (
          !url && <ServerList scope={scope} onOpen={openHere} />
        )}
      </div>
    </div>
  );
}
