import { cachedModels } from "../../agents/models.ts";
import type { Agent, AgentSetup } from "../types.ts";
import { detectAcp, execText } from "./detect.ts";
import type { AcpProfile } from "./profile.ts";
import { createAcpAdapter } from "./run-turn.ts";
import { createAcpSessions } from "./session.ts";

export function createAcpAgent(
  profile: AcpProfile,
  { command = profile.command, mcp }: AgentSetup,
): Agent {
  const sessions = createAcpSessions({ profile, command, mcp });
  const listModels = cachedModels(async () =>
    profile.parseModels(await execText(command, profile.modelsArgs)),
  );
  return {
    id: profile.id,
    runTurn: createAcpAdapter({ profile, sessions }),
    status: () => detectAcp({ profile, command, listModels }),
    close: sessions.close,
  };
}
