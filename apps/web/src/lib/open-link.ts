import { desktopBridge } from "@nok/client-runtime";

/** Opens a link in the user's own browser. */
export function openInBrowser(url: string) {
  const bridge = desktopBridge();
  if (bridge) void bridge.openExternal(url);
  else window.open(url, "_blank", "noopener");
}
