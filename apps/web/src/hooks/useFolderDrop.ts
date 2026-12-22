import { desktopBridge } from "@nok/client-runtime";
import { type DragEvent, useState } from "react";
import { openProject } from "@/state/projects";
import { getSession } from "@/state/session";

const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");

/** Opens a dropped folder as a project. Desktop only: a web page can't learn its path. */
export function useFolderDrop() {
  const [over, setOver] = useState(false);
  const bridge = desktopBridge();
  if (!bridge) return { over: false, props: {} };
  return {
    over,
    props: {
      onDragOver: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setOver(true);
      },
      onDragLeave: (e: DragEvent) => {
        // Moving onto a row inside is still over the sidebar.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      },
      onDrop: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(false);
        const file = e.dataTransfer.files[0];
        const path = file && bridge.pathForFile(file);
        if (path) getSession().run(openProject(path));
      },
    },
  };
}
