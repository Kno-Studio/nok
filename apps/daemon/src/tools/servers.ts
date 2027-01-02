import type { DevServer } from "@nok/contracts";
import { text } from "../mcp/types.ts";
import { answer, type RegisterTools } from "./scope.ts";

const line = ({ url, repo, title, elsewhere }: DevServer) =>
  `${url} ${repo}${elsewhere ? " (the user's own copy, without your changes)" : ""}${title ? `: ${title}` : ""}`;

export function serverTools(list: () => Promise<DevServer[]>): RegisterTools {
  return (server) => {
    server.registerTool(
      "nok_dev_servers",
      {
        title: "List running servers",
        description:
          "List the web servers already running from this thread's repos, with the address and repo of each. Look here before you start one or guess a port.",
        annotations: { readOnlyHint: true },
      },
      answer(async () => {
        const servers = await list();
        return text(
          servers.map(line).join("\n") || "None are running. nok_terminal_run starts one.",
        );
      }),
    );
  };
}
