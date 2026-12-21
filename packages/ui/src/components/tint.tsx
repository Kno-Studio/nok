/** What kind of thing the agent did: changed files, ran something, or looked something up. */
export type Tint = "edit" | "run" | "look";

export const tintText: Record<Tint, string> = {
  edit: "text-tint-edit",
  run: "text-tint-run",
  look: "text-tint-look",
};

export const tintBlock: Record<Tint, string> = {
  edit: "bg-tint-edit/15 text-tint-edit",
  run: "bg-tint-run/15 text-tint-run",
  look: "bg-tint-look/15 text-tint-look",
};
