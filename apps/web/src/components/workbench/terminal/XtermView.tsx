import "@xterm/xterm/css/xterm.css";
import { desktopBridge } from "@nok/client-runtime";
import { isLocalUrl } from "@nok/contracts";
import { fonts, terminalTheme } from "@nok/tokens";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Terminal } from "@xterm/xterm";
import { useEffect, useRef } from "react";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { openInBrowser } from "@/lib/open-link";
import { useAppearance } from "@/state/appearance";
import { getSession } from "@/state/session";
import { ui, useUi } from "@/state/ui";
import { showBrowser } from "@/state/workbench";

const EXITED = "\r\n\x1b[2m[Process exited]\x1b[0m\r\n";

/** A local server's address opens beside it, where the agent can see it too. */
function openLink(url: string) {
  if (isLocalUrl(url) && desktopBridge()) showBrowser(url);
  else openInBrowser(url);
}

/** One live shell, or a background job's output. Remounting it reattaches and replays the daemon's recent output. */
export function XtermView({
  terminalId,
  exited,
  readOnly = false,
  autoFocus = false,
}: {
  terminalId: string;
  exited: boolean;
  /** An agent's background job: output only. */
  readOnly?: boolean;
  autoFocus?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const term = useRef<Terminal | null>(null);
  const theme = useResolvedTheme();
  const palette = useAppearance((a) => a.palette);

  // Theme changes are applied by the effect below, without recreating the terminal.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const session = getSession();
    const t = new Terminal({
      fontFamily: fonts.mono,
      fontSize: 12,
      lineHeight: 1.25,
      cursorBlink: !readOnly,
      cursorInactiveStyle: readOnly ? "none" : "outline",
      disableStdin: readOnly,
      // A job's output comes from a pipe, with bare newlines.
      convertEol: readOnly,
      scrollback: 5000,
      allowProposedApi: false,
      theme: terminalTheme(theme, palette),
    });
    const fit = new FitAddon();
    t.loadAddon(fit);
    t.loadAddon(new WebLinksAddon((_, uri) => openLink(uri)));
    t.open(el);
    term.current = t;
    if (autoFocus && !exited) t.focus();

    // The socket is ordered and the daemon reads its buffer when it answers attach, so output
    // that arrives before the answer is already in the buffer: drop it, then stream the rest.
    let attached = false;
    const off = session.onTerminal((msg) => {
      if (!attached || msg.terminalId !== terminalId) return;
      if (msg.kind === "terminal_output") t.write(msg.data);
      else if (msg.kind === "terminal_exit") t.write(EXITED);
    });
    session.request("terminal.attach", { terminalId }).then(
      ({ buffer }) => {
        t.write(buffer);
        if (exited) t.write(EXITED);
        attached = true;
      },
      () => t.write(EXITED),
    );

    const input = t.onData((data) => {
      session.request("terminal.input", { terminalId, data }).catch(() => {});
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const resize = new ResizeObserver(() => {
      if (el.clientWidth === 0) return;
      fit.fit();
      clearTimeout(timer);
      timer = setTimeout(() => {
        session
          .request("terminal.resize", { terminalId, cols: t.cols, rows: t.rows })
          .catch(() => {});
      }, 80);
    });
    resize.observe(el);

    return () => {
      clearTimeout(timer);
      resize.disconnect();
      input.dispose();
      off();
      t.dispose();
      term.current = null;
    };
  }, [terminalId, exited, readOnly, autoFocus]);

  // Only when asked to, so a reload with a terminal open leaves the cursor in the composer.
  const focus = useUi((s) => s.focusTerminal);
  useEffect(() => {
    if (!focus || readOnly) return;
    term.current?.focus();
    ui.set({ focusTerminal: false });
  }, [focus, readOnly]);

  useEffect(() => {
    if (term.current) term.current.options.theme = terminalTheme(theme, palette);
  }, [theme, palette]);

  // xterm paints its viewport black under the theme background, and the edge shows through.
  return (
    <div
      ref={host}
      className="h-full min-h-0 w-full px-2 pt-2 [&_.xterm-viewport]:bg-transparent!"
    />
  );
}
