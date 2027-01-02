import { desktopBridge } from "@nok/client-runtime";
import { PROTOCOL_VERSION } from "@nok/contracts";
import { formatDebugInfo } from "@/lib/debug-info";
import { getSession } from "./session";

export async function readDebugInfo(): Promise<string> {
  const session = getSession();
  const { status, agents } = session.getState();
  const daemon = await session
    .request("hello", { client: "web" })
    .then((r) => ({ version: r.daemonVersion, protocol: PROTOCOL_VERSION }))
    .catch(() => null);
  return formatDebugInfo({
    app: desktopBridge()?.app ?? null,
    browser: navigator.userAgent,
    daemon,
    connection: status,
    agents,
  });
}
