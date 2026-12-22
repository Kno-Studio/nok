import { getSession } from "./session";

const MIN_GAP_MS = 15_000;
let checkedAt = 0;

/** Looks again for new models, sign-ins and updates, such as after a trip to the terminal. */
export function refreshAgents() {
  if (Date.now() - checkedAt < MIN_GAP_MS) return;
  checkedAt = Date.now();
  getSession()
    .checkAgents()
    .catch(() => {});
}
