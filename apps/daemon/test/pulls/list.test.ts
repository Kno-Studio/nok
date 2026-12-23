import { describe, expect, it, vi } from "vitest";
import { checksOf, createPullLister, type RunGh } from "../../src/pulls/list.ts";

const listed = {
  number: 12,
  title: "feat(api): sign-in limit",
  state: "OPEN",
  isDraft: false,
  url: "https://github.com/storefront/shop-api/pull/12",
  headRefName: "feat/api-limit",
  author: { login: "sam" },
  additions: 40,
  deletions: 6,
  updatedAt: "2026-12-23T07:48:51Z",
};
const done = (conclusion: string) => ({ status: "COMPLETED", conclusion });

const answering = (all: unknown[], open: unknown[] = []) =>
  vi.fn<RunGh>(async (_, args) => JSON.stringify(args.includes("all") ? all : open));

describe("pull requests", () => {
  it("lists them with their state and checks", async () => {
    const merged = { ...listed, number: 11, state: "MERGED", author: null };
    const draft = { ...listed, number: 13, isDraft: true };
    const open = [{ number: 12, statusCheckRollup: [done("SUCCESS"), done("FAILURE")] }];
    const [repo] = await createPullLister({ gh: answering([draft, listed, merged], open) })([
      "/dev/shop-api",
    ]);
    expect(repo?.problem).toBeNull();
    expect(repo?.pulls.map((p) => [p.number, p.state, p.checks, p.author])).toEqual([
      [13, "draft", null, "sam"],
      [12, "open", "failing", "sam"],
      [11, "merged", null, "ghost"],
    ]);
    expect(repo?.pulls[1]).toMatchObject({
      repo: "storefront/shop-api",
      branch: "feat/api-limit",
      updatedAt: Date.parse("2026-12-23T07:48:51Z"),
    });
  });

  it("sums up checks", () => {
    const running = { status: "IN_PROGRESS", conclusion: "" };
    expect(checksOf([])).toBeNull();
    expect(checksOf([done("SUCCESS"), done("SKIPPED"), { state: "SUCCESS" }])).toBe("passing");
    expect(checksOf([done("SUCCESS"), running])).toBe("pending");
    expect(checksOf([running, { state: "PENDING" }])).toBe("pending");
    expect(checksOf([done("FAILURE"), running])).toBe("failing");
  });

  it("still lists them when the checks can't be read", async () => {
    const gh: RunGh = async (_, args) => {
      if (args.includes("open")) throw new Error("timeout");
      return JSON.stringify([listed]);
    };
    const [repo] = await createPullLister({ gh })(["/dev/shop-api"]);
    expect(repo?.pulls).toHaveLength(1);
  });

  it("leaves out folders that aren't on GitHub, and says how to fix the rest", async () => {
    const failures: Record<string, Error> = {
      "/dev/notes": new Error("no git remotes found"),
      "/dev/shop-api": new Error("To get started with GitHub CLI, please run:  gh auth login"),
      "/dev/shop-docs": new Error(
        "GraphQL: Could not resolve to a Repository with the name 'storefront/shop-docs'. (repository)",
      ),
      "/dev/shop-web": Object.assign(new Error("spawn gh"), { code: "ENOENT" }),
    };
    const gh: RunGh = async (cwd) => {
      throw failures[cwd];
    };
    const repos = await createPullLister({ gh })(Object.keys(failures));
    expect(repos.map((r) => [r.path, r.problem?.fix])).toEqual([
      ["/dev/shop-api", "gh auth login"],
      ["/dev/shop-docs", "gh auth switch"],
      ["/dev/shop-web", "brew install gh"],
    ]);
  });

  it("asks again after a minute, when told to, or after a failure", async () => {
    let time = 0;
    const gh = answering([listed]);
    const list = createPullLister({ gh, now: () => time });
    await list(["/dev/shop-api"]);
    await list(["/dev/shop-api"]);
    expect(gh).toHaveBeenCalledTimes(2);
    await list(["/dev/shop-api"], true);
    expect(gh).toHaveBeenCalledTimes(4);
    time = 61_000;
    await list(["/dev/shop-api"]);
    expect(gh).toHaveBeenCalledTimes(6);

    gh.mockRejectedValue(new Error("offline"));
    await list(["/dev/shop-api"], true);
    await list(["/dev/shop-api"]);
    expect(gh).toHaveBeenCalledTimes(10);
  });
});
