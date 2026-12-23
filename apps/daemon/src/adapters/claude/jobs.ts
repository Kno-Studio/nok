import { open } from "node:fs/promises";
import type { BackgroundJob, JobHandle } from "../types.ts";
import {
  AssistantMessage,
  BackgroundTasks,
  TaskNotification,
  UserMessage,
} from "./stream-schema.ts";

const POLL_MS = 500;
const CHUNK = 64 * 1024;

const STARTED =
  /^Command running in background with ID: (\S+)\. Output is being written to: (.+?\.output)\./;
const EXIT_CODE = /\(exit code (\d+)\)/;

/** Sends what's appended to `path` to `onData`. `stop` reads the rest first. */
export function tailFile(path: string, onData: (data: string) => void, pollMs = POLL_MS) {
  const decoder = new TextDecoder();
  let offset = 0;
  let reading: Promise<void> = Promise.resolve();

  async function readMore() {
    const handle = await open(path, "r").catch(() => undefined);
    if (!handle) return;
    try {
      const buf = Buffer.alloc(CHUNK);
      for (;;) {
        const { bytesRead } = await handle.read(buf, 0, CHUNK, offset);
        if (bytesRead === 0) return;
        offset += bytesRead;
        onData(decoder.decode(buf.subarray(0, bytesRead), { stream: true }));
      }
    } catch {
      // The file went away; the job's end is reported separately.
    } finally {
      await handle.close();
    }
  }
  const read = () => {
    reading = reading.then(readMore);
    return reading;
  };
  const timer = setInterval(() => void read(), pollMs);
  void read();
  return {
    stop: () => {
      clearInterval(timer);
      return read();
    },
  };
}

interface Job {
  handle: JobHandle;
  tail: ReturnType<typeof tailFile>;
}

/**
 * Follows Claude's background commands. Claude writes each one's output to a file it names in
 * the tool result, and says when it ends.
 */
export function createClaudeJobs({
  cwd,
  startJob,
  stopTask,
  pollMs,
}: {
  cwd: string;
  startJob: (job: BackgroundJob) => JobHandle | undefined;
  stopTask: (id: string) => void;
  pollMs?: number;
}) {
  const asked = new Map<string, string>();
  const jobs = new Map<string, Job>();
  let commands: string[] = [];
  let agents: string[] = [];

  const end = (id: string, exitCode: number | null) => {
    const job = jobs.get(id);
    if (!job) return;
    jobs.delete(id);
    void job.tail.stop().then(() => job.handle.exit(exitCode));
  };

  return {
    /** How many commands Claude has running in the background. */
    commands: () => commands.length,
    /** How many other tasks, which are sub-agents, it waits on. */
    agents: () => agents.length,
    stopAgents() {
      for (const id of agents) stopTask(id);
    },
    push(data: unknown) {
      const running = BackgroundTasks.safeParse(data);
      if (running.success) {
        const isCommand = (t: { task_type?: string }) => t.task_type === "local_bash";
        const { tasks } = running.data;
        commands = tasks.filter(isCommand).map((t) => t.task_id);
        agents = tasks.filter((t) => !isCommand(t)).map((t) => t.task_id);
        return;
      }
      const ended = TaskNotification.safeParse(data);
      if (ended.success) {
        const code = EXIT_CODE.exec(ended.data.summary ?? "")?.[1];
        end(ended.data.task_id, code === undefined ? null : Number(code));
        return;
      }
      const assistant = AssistantMessage.safeParse(data);
      if (assistant.success) {
        for (const block of assistant.data.message.content) {
          if (block.type !== "tool_use" || block.name !== "Bash") continue;
          const input = block.input as { command?: unknown; run_in_background?: unknown } | null;
          if (input?.run_in_background === true && typeof input.command === "string") {
            asked.set(block.id as string, input.command);
          }
        }
        return;
      }
      const user = UserMessage.safeParse(data);
      if (!user.success || typeof user.data.message.content === "string") return;
      for (const block of user.data.message.content) {
        if (block.type !== "tool_result") continue;
        const command = asked.get(block.tool_use_id as string);
        const started = typeof block.content === "string" ? STARTED.exec(block.content) : null;
        // Only a call that asked for it: other output could imitate this line.
        if (command === undefined || !started) continue;
        const [, id, path] = started as unknown as [string, string, string];
        const handle = startJob({ command, cwd, stop: () => stopTask(id) });
        if (handle) jobs.set(id, { handle, tail: tailFile(path, handle.output, pollMs) });
      }
    },
    /** Claude has exited, and its background commands with it. */
    close() {
      for (const id of [...jobs.keys()]) end(id, null);
    },
  };
}
