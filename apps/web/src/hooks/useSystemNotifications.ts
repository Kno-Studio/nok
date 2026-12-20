import { desktopBridge, type ThreadsState } from "@nok/client-runtime";
import { useEffect, useRef } from "react";
import { changeText, type ThreadChange, threadChanges } from "@/lib/thread-changes";
import { useNok } from "@/state/session";
import { openThread } from "./useThreadToasts";

export const NOTIFY_KEY = "nok.notifications";

export const notificationsOn = () => localStorage.getItem(NOTIFY_KEY) !== "off";

/** Browser tabs need the user's permission once; the desktop app never asks. */
export async function enableNotifications(): Promise<boolean> {
  localStorage.setItem(NOTIFY_KEY, "on");
  if (desktopBridge() || typeof Notification === "undefined") return true;
  if (Notification.permission === "default") await Notification.requestPermission();
  return Notification.permission === "granted";
}

export function disableNotifications() {
  localStorage.setItem(NOTIFY_KEY, "off");
}

function show(change: ThreadChange) {
  const desktop = desktopBridge();
  if (desktop) {
    desktop.notify({ title: changeText(change), body: "Nok", threadId: change.threadId });
    return;
  }
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const n = new Notification(changeText(change), { body: "Nok", tag: change.threadId });
  n.onclick = () => {
    window.focus();
    openThread(change.threadId);
    n.close();
  };
}

/**
 * System notifications for the same changes as the toasts, but only while Nok's window isn't
 * focused, including for the open thread, since you aren't looking at it.
 */
export function useSystemNotifications() {
  const threads = useNok((s) => s.threads);
  const seen = useRef<ThreadsState | null>(null);

  useEffect(() => desktopBridge()?.onOpenThread(openThread), []);

  useEffect(() => {
    const before = seen.current;
    seen.current = threads;
    if (!notificationsOn() || document.hasFocus()) return;
    for (const change of threadChanges(before, threads)) show(change);
  }, [threads]);
}
