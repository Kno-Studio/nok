import { existsSync } from "node:fs";
import {
  type AgentSkill,
  type AgentStatuses,
  type ClientRequest,
  PROTOCOL_VERSION,
  type RepoInfo,
  type RpcResult,
  type ServerMessage,
} from "@nok/contracts";
import type { AgentRegistry } from "./agents/registry.ts";
import { type BrowserRelay, createBrowserRelay } from "./browser/relay.ts";
import { type Attachments, createAttachments } from "./files/attachments.ts";
import { rootNamed, serverPlaces, workRoots } from "./files/roots.ts";
import { listCommits, readCommit } from "./git/log.ts";
import type { PushLog } from "./orchestrator/push-log.ts";
import type { ThreadManager } from "./orchestrator/threads.ts";
import { readRules, removeRule } from "./permissions/rules.ts";
import type { ProfileStore } from "./profiles/store.ts";
import type { Terminals } from "./pty/terminals.ts";
import { createPullLister, type ListPulls } from "./pulls/list.ts";
import { rpcError, unhandled } from "./rpc-error.ts";
import { createServerList, type ServerList } from "./servers/list.ts";
import { listRepoFiles } from "./spaces/files.ts";
import { listFolders } from "./spaces/folders.ts";
import { initRepo, inspectFolder } from "./spaces/git.ts";
import type { SpaceStore } from "./spaces/store.ts";
import { DAEMON_VERSION } from "./version.ts";
import { createWorkbench } from "./workbench.ts";

export interface HandlerDeps {
  threads: ThreadManager;
  spaces: SpaceStore;
  profiles: ProfileStore;
  browser?: BrowserRelay;
  servers?: ServerList;
  agentStatus: () => Promise<AgentStatuses>;
  suggestRepos: () => Promise<RepoInfo[]>;
  history?: AgentRegistry["history"];
  setup?: {
    scan: () => Promise<RpcResult<"setup.scan">>;
    importSkills: (paths: string[]) => Promise<AgentSkill[]>;
  };
  log: PushLog;
  terminals: Terminals;
  attachments?: Attachments;
  listPulls?: ListPulls;
  broadcast: (msg: ServerMessage) => void;
}

export function createHandler({
  threads,
  spaces,
  profiles,
  agentStatus,
  suggestRepos,
  history = { summary: async () => ({ agents: [] }), sessions: async () => [] },
  setup = {
    scan: async () => ({ skills: [] }),
    importSkills: async () => [],
  },
  log,
  terminals,
  attachments = createAttachments(),
  listPulls = createPullLister(),
  broadcast,
  browser = createBrowserRelay({ broadcast }),
  servers = createServerList(),
}: HandlerDeps) {
  const workbench = createWorkbench({
    terminals,
    spaces,
    threads,
    report: threads.report,
    spaceOf: threads.spaceOf,
  });
  const spacesChanged = async () =>
    broadcast({ kind: "spaces_changed", spaces: await spaces.list() });
  const profilesChanged = () => broadcast({ kind: "profiles_changed", profiles: profiles.list() });
  const knownRepo = (path: string) => {
    if (!spaces.isKnownRepo(path)) throw rpcError("not_found", "That repo isn't in any space.");
  };
  const repoAt = (at: { spaceId: string; threadId: string | null; repo: string }) =>
    rootNamed(workRoots({ spaces, threads }, at.spaceId, at.threadId), at.repo).path;
  const knownProfile = (profileId: string | undefined) => {
    if (profileId !== undefined && !profiles.exists(profileId)) {
      throw rpcError("not_found", "That profile was removed.");
    }
  };

  return async function handle(req: ClientRequest): Promise<unknown> {
    switch (req.method) {
      case "ping":
        return { pong: true, at: Date.now() };
      case "hello":
        return { protocolVersion: PROTOCOL_VERSION, daemonVersion: DAEMON_VERSION };
      case "browser.accept":
        browser.accept(req.params.requestId);
        return { ok: true };
      case "browser.finish":
        browser.finish(req.params.requestId, req.params.outcome);
        return { ok: true };
      case "servers.list": {
        const { spaceId, threadId } = req.params;
        return { servers: await servers(serverPlaces({ spaces, threads }, spaceId, threadId)) };
      }
      case "agents.status":
        return agentStatus();
      case "thread.start":
        // Throws not_found for a removed space before any thread exists.
        spaces.repoPaths(req.params.spaceId);
        return {
          threadId: threads.start(
            req.params.prompt,
            req.params.spaceId,
            req.params.mode,
            req.params.model,
            req.params.resume,
            req.params.agent,
            req.params.permission,
            req.params.images,
            req.params.effort,
            req.params.planning,
          ),
        };
      case "thread.changes":
        return { repos: await threads.changes(req.params.threadId) };
      case "thread.commit":
        return { commits: await threads.commit(req.params.threadId, req.params.message) };
      case "thread.model":
        threads.setModel(req.params.threadId, req.params.model, req.params.agent);
        return { ok: true };
      case "thread.effort":
        threads.setEffort(req.params.threadId, req.params.effort);
        return { ok: true };
      case "thread.schedule":
        threads.schedule(req.params.threadId, req.params.prompt, req.params.at);
        return { ok: true };
      case "thread.unschedule":
        threads.unschedule(req.params.threadId);
        return { ok: true };
      case "thread.rename":
        threads.rename(req.params.threadId, req.params.title);
        return { ok: true };
      case "thread.delete":
        threads.delete(req.params.threadId);
        return { ok: true };
      case "history.summary":
        return history.summary();
      case "history.sessions": {
        const { spaceId } = req.params;
        const repos = spaceId === undefined ? null : spaces.repoPaths(spaceId);
        const sessions = (await history.sessions()).filter(
          (s) =>
            !threads.hasSession(s.id) &&
            (repos
              ? repos.some((r) => s.cwd === r || s.cwd.startsWith(`${r}/`))
              : existsSync(s.cwd)),
        );
        if (repos) return { sessions: sessions.slice(0, 8) };
        // Some from each agent, so the one used most doesn't hide the others.
        const taken = new Map<string, number>();
        const latest = sessions.filter(({ agent }) => {
          const n = taken.get(agent) ?? 0;
          taken.set(agent, n + 1);
          return n < 5;
        });
        return { sessions: latest };
      }
      case "setup.scan":
        return setup.scan();
      case "skills.import":
        return { skills: await setup.importSkills(req.params.paths) };
      case "repo.files":
        return listRepoFiles(
          workRoots({ spaces, threads }, req.params.spaceId, req.params.threadId),
        );
      case "thread.discard":
        await threads.discard(req.params.threadId);
        return { ok: true };
      case "thread.send":
        threads.send(req.params.threadId, req.params.prompt, req.params.images);
        return { ok: true };
      case "thread.rewind":
        threads.rewind(req.params.threadId, req.params.messageId);
        return { ok: true };
      case "thread.fork":
        return { threadId: threads.fork(req.params.threadId, req.params.messageId) };
      case "thread.interrupt":
        threads.interrupt(req.params.threadId);
        return { ok: true };
      case "thread.approve":
        threads.approve(req.params.threadId, req.params.approvalId, req.params);
        return { ok: true };
      case "thread.permission":
        threads.setPermission(req.params.threadId, req.params.mode);
        return { ok: true };
      case "thread.planning":
        threads.setPlanning(req.params.threadId, req.params.on);
        return { ok: true };
      case "thread.approvePlan":
        threads.approvePlan(req.params.threadId);
        return { ok: true };
      case "profiles.list":
        return { profiles: profiles.list() };
      case "profile.create": {
        const profile = profiles.create(req.params);
        profilesChanged();
        return profile;
      }
      case "profile.update": {
        const { profileId, ...changes } = req.params;
        const profile = profiles.update(profileId, changes);
        profilesChanged();
        return profile;
      }
      case "profile.remove":
        profiles.remove(req.params.profileId);
        profilesChanged();
        return { ok: true };
      case "rules.list": {
        const space = await spaces.get(req.params.spaceId);
        return {
          repos: space.repos.map((r) => ({
            name: r.name,
            path: r.path,
            trusted: r.trusted,
            rules: readRules(r.path),
          })),
        };
      }
      case "rule.remove":
        knownRepo(req.params.repoPath);
        removeRule(req.params.repoPath, req.params.rule);
        return { ok: true };
      case "repo.trust":
        knownRepo(req.params.path);
        spaces.trust(req.params.path, req.params.trusted);
        await spacesChanged();
        return { ok: true };
      case "threads.list":
        return log.list();
      case "thread.events":
        return log.thread(req.params.threadId);
      case "spaces.list":
        return { spaces: await spaces.list() };
      case "space.create": {
        knownProfile(req.params.profileId);
        const first = spaces.isEmpty();
        const space = await spaces.create(
          req.params.name,
          req.params.repoPaths,
          req.params.profileId,
        );
        if (first) threads.adopt(space.id);
        await spacesChanged();
        return space;
      }
      case "project.open": {
        knownProfile(req.params.profileId);
        const first = spaces.isEmpty();
        const opened = await spaces.open(req.params.path, req.params.profileId);
        if (first) threads.adopt(opened.space.id);
        await spacesChanged();
        return opened;
      }
      case "folder.list":
        return listFolders(req.params.path);
      case "repo.init":
        knownRepo(req.params.path);
        await initRepo(req.params.path);
        await spacesChanged();
        return { ok: true };
      case "space.update": {
        const { spaceId, ...changes } = req.params;
        knownProfile(changes.profileId);
        const space = await spaces.update(spaceId, changes);
        await spacesChanged();
        return space;
      }
      case "space.remove":
        spaces.remove(req.params.spaceId);
        await spacesChanged();
        return { ok: true };
      case "repos.suggest":
        return { repos: await suggestRepos() };
      case "repo.inspect":
        return inspectFolder(req.params.path);
      case "pulls.list": {
        const { spaceId, fresh } = req.params;
        return { repos: await listPulls(spaces.repoPaths(spaceId), fresh) };
      }
      case "commits.list":
        return listCommits(repoAt(req.params), req.params);
      case "commits.read":
        return readCommit(repoAt(req.params), req.params.sha);
      case "attachment.add":
        return { id: await attachments.add(req.params.mime, req.params.base64) };
      case "attachment.read":
        return attachments.read(req.params.id);
      case "terminal.open":
      case "terminal.run":
      case "terminal.exec":
      case "terminal.list":
      case "terminal.attach":
      case "terminal.input":
      case "terminal.resize":
      case "terminal.stop":
      case "terminal.close":
      case "repo.read":
      case "editors.list":
      case "editor.open":
        return workbench(req);
      default:
        return unhandled(req);
    }
  };
}

export type Handler = ReturnType<typeof createHandler>;
