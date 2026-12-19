import { useEffect, useState } from "react";
import { connectDaemon, type DaemonStatus } from "@/lib/daemon-client";

export function useDaemonStatus(): DaemonStatus {
  const [status, setStatus] = useState<DaemonStatus>("connecting");
  useEffect(() => {
    const client = connectDaemon(setStatus);
    return () => client.close();
  }, []);
  return status;
}
