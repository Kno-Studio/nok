import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createClaudeJobs, tailFile } from "../../src/adapters/claude/jobs.ts";
import { createClaudeAdapter } from "../../src/adapters/claude/run-turn.ts";
import { fakeSpawn } from "../helpers/fake-process.ts";
import { claudeFixture, collect } from "../helpers/fixtures.ts";
import { tempDir } from "../helpers/git-repo.ts";
import { jobLog } from "../helpers/job-log.ts";

const REPOS = [{ name: "repo", path: "/repo" }];

function recorded() {
  const base = join(tempDir(), "task");
  writeFileSync(`${base}.output`, "tick 1\ntick 2\n");
  return claudeFixture("background-job.jsonl").replaceAll("{{OUTPUT}}", base);
}

describe("Claude background jobs", () => {
  it("shows the job, and keeps the turn open until Claude has reported on it", async () => {
    const { jobs, startJob } = jobLog();
    const run = createClaudeAdapter({ spawn: fakeSpawn({ stdout: recorded() }) });
    const events = await collect(run({ repos: REPOS, prompt: "go", startJob }));

    const texts = events.flatMap((e) => (e.type === "message" ? [e.text] : []));
    expect(texts[0]).toBe("started.");
    expect(texts[1]).toMatch(/^The background loop finished/);
    expect(events.filter((e) => e.type === "done")).toEqual([
      { type: "done", reason: "completed" },
    ]);
    expect(events.at(-1)?.type).toBe("done");

    await vi.waitFor(() => expect(jobs[0]?.exits).toEqual([0]));
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ cwd: "/repo", output: "tick 1\ntick 2\n" });
    expect(jobs[0]?.command).toMatch(/^for i in 1 2/);
    expect(jobs[0]?.stop).toBeDefined();
  });

  it("still completes when Claude exits before reporting back", async () => {
    const lines = recorded().split("\n");
    const cut = lines.slice(0, lines.findIndex((l) => l.includes('"type": "result"')) + 1);
    const { jobs, startJob } = jobLog();
    const run = createClaudeAdapter({ spawn: fakeSpawn({ stdout: `${cut.join("\n")}\n` }) });
    const events = await collect(run({ repos: REPOS, prompt: "go", startJob }));
    expect(events.at(-1)).toEqual({ type: "done", reason: "completed" });
    await vi.waitFor(() => expect(jobs[0]?.exits).toEqual([null]));
  });

  it("ignores a foreground command that prints the same line", () => {
    const { jobs, startJob } = jobLog();
    const tracker = createClaudeJobs({ cwd: "/repo", startJob, stopTask: () => {} });
    const foreground = recorded().replace(
      '"run_in_background": true',
      '"run_in_background": false',
    );
    for (const line of foreground.split("\n").filter(Boolean)) tracker.push(JSON.parse(line));
    expect(jobs).toEqual([]);
  });

  it("tails a file as it grows, without splitting characters", async () => {
    const path = join(tempDir(), "out");
    const euro = Buffer.from("€");
    writeFileSync(path, Buffer.concat([Buffer.from("a"), euro.subarray(0, 1)]));
    let seen = "";
    const tail = tailFile(
      path,
      (data) => {
        seen += data;
      },
      5,
    );
    await vi.waitFor(() => expect(seen).toBe("a"));
    appendFileSync(path, euro.subarray(1));
    await tail.stop();
    expect(seen).toBe("a€");
  });
});
