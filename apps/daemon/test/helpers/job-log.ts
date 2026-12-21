import type { BackgroundJob, JobHandle } from "../../src/adapters/types.ts";

export interface LoggedJob extends BackgroundJob {
  output: string;
  exits: (number | null)[];
}

/** A `startJob` that records what adapters report. */
export function jobLog() {
  const jobs: LoggedJob[] = [];
  const startJob = (job: BackgroundJob): JobHandle => {
    const logged: LoggedJob = { ...job, output: "", exits: [] };
    jobs.push(logged);
    return {
      output: (data) => {
        logged.output += data;
      },
      exit: (code) => logged.exits.push(code),
    };
  };
  return { jobs, startJob };
}
