/**
 * Placeholder data for the first-run shell, taken from docs/design/screens/FirstRun.html.
 * Replaced by daemon data once spaces and threads exist (V0 workspace milestone).
 */

export interface Space {
  id: string;
  name: string;
  repoCount: number;
}

export interface Profile {
  id: string;
  name: string;
  spaces: Space[];
  emptyThreadsNote: string;
}

export interface StartItem {
  id: string;
  kind: "resume" | "explain" | "impact";
  label: string;
  meta: string;
}

export const demoProfiles: Profile[] = [
  {
    id: "work",
    name: "Work",
    spaces: [
      { id: "fae-crm", name: "FAE CRM", repoCount: 3 },
      { id: "putman", name: "Putman", repoCount: 1 },
      { id: "kno-site", name: "Kno site", repoCount: 2 },
    ],
    emptyThreadsNote: "Nothing here yet. Your earlier Claude Code sessions are under Pick up.",
  },
  {
    id: "personal",
    name: "Personal",
    spaces: [
      { id: "side-projects", name: "Side projects", repoCount: 4 },
      { id: "nok", name: "Nok", repoCount: 2 },
      { id: "dotfiles", name: "Dotfiles", repoCount: 1 },
    ],
    emptyThreadsNote: "No threads in Personal yet.",
  },
];

export const demoStartItems: StartItem[] = [
  {
    id: "s1",
    kind: "resume",
    label: "Resume: fix login redirect on Safari",
    meta: "Claude Code · 2h",
  },
  {
    id: "s2",
    kind: "explain",
    label: "How do fae-crm-api and fae-crm-web talk to each other?",
    meta: "explain",
  },
  { id: "s3", kind: "impact", label: "What breaks if I rename user.phone?", meta: "3 repos" },
];

export const demoUsage = { plan: "Claude Max", percentLeft: 62 };
export const demoRepoChip = "fae-crm-api +2";
