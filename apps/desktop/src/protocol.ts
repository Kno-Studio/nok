import { pathToFileURL } from "node:url";
import { net, protocol } from "electron";
import { APP_SCHEME } from "./paths.ts";
import { resolveWebFile } from "./web-path.ts";

/** Must run before the app is ready. A standard, secure scheme keeps localStorage per origin. */
export function registerScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: APP_SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true },
    },
  ]);
}

const csp = (daemonPort: number) =>
  [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ws://127.0.0.1:${daemonPort}`,
    "object-src 'none'",
    "base-uri 'none'",
  ].join("; ");

/** Serves the web build at nok://app/. */
export function serveWeb(webDir: string, daemonPort: number): void {
  protocol.handle(APP_SCHEME, async (request) => {
    const file = resolveWebFile(webDir, request.url);
    if (!file) return new Response("Not found", { status: 404 });
    const res = await net.fetch(pathToFileURL(file).toString());
    const headers = new Headers(res.headers);
    if (file.endsWith(".html")) headers.set("Content-Security-Policy", csp(daemonPort));
    return new Response(res.body, { status: res.status, headers });
  });
}
