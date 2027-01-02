import { z } from "zod";
import { Ok, SpaceId, ThreadId } from "../common.ts";
import { ProfileId } from "../profiles.ts";
import { FolderList, RepoInfo, RepoPaths, Space, SpaceName } from "../spaces.ts";
import { RepoFile } from "../thread.ts";

export const spaceMethods = {
  /** With a threadId, lists the thread's worktrees, so files it created show up. */
  "repo.files": {
    params: z.object({ spaceId: SpaceId, threadId: ThreadId.nullable().optional() }),
    result: z.object({ files: z.array(RepoFile), truncated: z.boolean() }),
  },
  "spaces.list": {
    params: z.object({}),
    result: z.object({ spaces: z.array(Space) }),
  },
  "space.create": {
    params: z.object({ name: SpaceName, repoPaths: RepoPaths, profileId: ProfileId.optional() }),
    result: Space,
  },
  "space.update": {
    params: z.object({
      spaceId: SpaceId,
      name: SpaceName.optional(),
      repoPaths: RepoPaths.optional(),
      profileId: ProfileId.optional(),
      checkChanges: z.boolean().optional(),
    }),
    result: Space,
  },
  /** Hides the space and its threads. Never touches the repos on disk. */
  "space.remove": {
    params: z.object({ spaceId: SpaceId }),
    result: Ok,
  },
  /**
   * Opens a folder as a project: a space with that one folder. Goes to the project that already
   * has it, if there is one. `wholeRepo` is true when the folder was inside a repo.
   */
  "project.open": {
    params: z.object({ path: z.string().trim().min(1), profileId: ProfileId.optional() }),
    result: z.object({ space: Space, wholeRepo: z.boolean() }),
  },
  /** The folders inside `path`, or inside the home folder. */
  "folder.list": {
    params: z.object({ path: z.string().trim().min(1).optional() }),
    result: FolderList,
  },
  /** Runs `git init` in a project's folder. */
  "repo.init": {
    params: z.object({ path: z.string().min(1) }),
    result: Ok,
  },
  "repos.suggest": {
    params: z.object({}),
    result: z.object({ repos: z.array(RepoInfo) }),
  },
  "repo.inspect": {
    params: z.object({ path: z.string().trim().min(1) }),
    result: RepoInfo,
  },
} as const;
