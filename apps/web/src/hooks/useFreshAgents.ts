import { useEffect } from "react";
import { refreshAgents } from "@/state/agents";

/** Coming back to the window may follow a sign-in or an update in the terminal. */
export function useFreshAgents() {
  useEffect(() => {
    window.addEventListener("focus", refreshAgents);
    return () => window.removeEventListener("focus", refreshAgents);
  }, []);
}
