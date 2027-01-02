import { isLocalUrl } from "@nok/contracts";
import type { Devtools } from "./devtools.ts";

const MAX_LINES = 200;
const MAX_REQUESTS = 200;
const MAX_BODY = 20_000;
const MAX_URL = 300;
const SECRET = /token|key|secret|auth|pass|code|sig|session|jwt/i;

interface Line {
  level: string;
  text: string;
}

interface Request {
  /** What the agent calls it. */
  number: number;
  id: string;
  session?: string;
  method: string;
  url: string;
  type: string;
  status: number | null;
  mime: string;
  failed: string | null;
  startedAt: number;
  ms: number | null;
}

type May = (origin: string) => boolean;

/** An address without the values that may sign someone in. */
export function plainUrl(url: string): string {
  if (!URL.canParse(url)) return url.slice(0, MAX_URL);
  const parsed = new URL(url);
  if (parsed.protocol === "data:" || parsed.protocol === "blob:") return `${parsed.protocol}…`;
  for (const name of new Set(parsed.searchParams.keys())) {
    if (SECRET.test(name)) parsed.searchParams.set(name, "hidden");
  }
  parsed.hash = "";
  parsed.username = "";
  parsed.password = "";
  const { href } = parsed;
  return href.length > MAX_URL ? `${href.slice(0, MAX_URL)}…` : href;
}

/** What a page logged and asked for since it loaded. Never headers, cookies or what it sent. */
export function createJournal({ send, on }: Devtools) {
  let lines: Line[] = [];
  let requests: Request[] = [];
  let next = 1;
  let mainFrame: unknown;

  const find = (id: unknown, session?: string) =>
    requests.findLast((r) => r.id === id && r.session === session);

  on("Network.requestWillBeSent", (params, session) => {
    const { requestId, loaderId, type, timestamp, redirectResponse } = params as {
      requestId: string;
      loaderId: string;
      type: string;
      timestamp: number;
      redirectResponse?: { status: number };
    };
    const { url, method } = params.request as { url: string; method: string };
    const before = find(requestId, session);
    if (redirectResponse && before) {
      before.status = redirectResponse.status;
      before.ms = Math.round((timestamp - before.startedAt) * 1000);
    } else if (!session && requestId === loaderId && params.frameId === mainFrame) {
      requests = [];
    }
    const made: Request = {
      ...{ number: next++, id: requestId, session, method, url, type: type ?? "Other" },
      ...{ status: null, mime: "", failed: null, startedAt: timestamp, ms: null },
    };
    requests = [...requests, made].slice(-MAX_REQUESTS);
  });
  on("Network.responseReceived", ({ requestId, response }, session) => {
    const request = find(requestId, session);
    const { status, mimeType } = response as { status: number; mimeType: string };
    if (request) Object.assign(request, { status, mime: mimeType });
  });
  const ended = (requestId: unknown, timestamp: unknown, session?: string) => {
    const request = find(requestId, session);
    if (request) request.ms = Math.round(((timestamp as number) - request.startedAt) * 1000);
    return request;
  };
  on("Network.loadingFinished", ({ requestId, timestamp }, session) => {
    ended(requestId, timestamp, session);
  });
  on("Network.loadingFailed", ({ requestId, timestamp, errorText, blockedReason }, session) => {
    const request = ended(requestId, timestamp, session);
    if (request) request.failed = String(blockedReason ?? errorText);
  });

  const summary = (r: Request) =>
    [
      `[${r.number}]`,
      r.method,
      plainUrl(r.url),
      r.failed ? `failed: ${r.failed}` : (r.status ?? "no answer yet"),
      r.type.toLowerCase(),
      r.ms !== null && `${r.ms} ms`,
    ]
      .filter(Boolean)
      .join(" ");

  return {
    async start() {
      const { frameTree } = await send<{ frameTree: { frame: { id: string } } }>(
        "Page.getFrameTree",
      );
      mainFrame = frameTree.frame.id;
    },
    log(level: string, text: string, source: string, line: number) {
      const at = source ? ` (${plainUrl(source)}:${line})` : "";
      lines = [...lines, { level, text: text.slice(0, 1000) + at }].slice(-MAX_LINES);
    },
    newPage() {
      lines = [];
    },
    errors: () => lines.filter((l) => l.level === "error").map((l) => l.text),
    console: (onlyErrors: boolean) =>
      lines
        .filter((l) => !onlyErrors || l.level === "error" || l.level === "warning")
        .map((l) => `${l.level}: ${l.text}`)
        .join("\n") || "Nothing.",
    requests({ search = "", failed = false }: { search?: string; failed?: boolean }) {
      const wanted = requests.filter(
        (r) =>
          r.url.toLowerCase().includes(search.toLowerCase()) &&
          (!failed || r.failed !== null || (r.status ?? 0) >= 400),
      );
      return wanted.map(summary).join("\n") || "None.";
    },
    async request(number: number, may: May): Promise<string> {
      const request = requests.find((r) => r.number === number);
      if (!request) throw new Error(`There's no request ${number}. List them again.`);
      const about = `${summary(request)}\n${request.mime}`;
      const { origin } = new URL(request.url);
      if (!isLocalUrl(request.url) && !may(origin)) {
        return `${about}\n\nIts answer is from ${origin}. nok_browser_read with that as \`site\` asks the user, then look again.`;
      }
      const answer = await send<{ body: string; base64Encoded: boolean }>(
        "Network.getResponseBody",
        { requestId: request.id },
        request.session,
      ).catch(() => null);
      if (!answer) return `${about}\n\nIts answer isn't there, or isn't kept any more.`;
      if (answer.base64Encoded) return `${about}\n\nIts answer isn't text.`;
      const { body } = answer;
      const cut =
        body.length > MAX_BODY ? `${body.slice(0, MAX_BODY)}\n… the rest is cut off` : body;
      return `${about}\n\n${cut || "(empty)"}`;
    },
  };
}

export type Journal = ReturnType<typeof createJournal>;
