import type { MessageActions } from "@/components/thread/UserMessage";
import { restoreDraft } from "./drafts";
import { getSession } from "./session";
import { confirmThen, REWIND_COPY } from "./ui";
import { runInTerminal } from "./workbench";

/** Going back to, or off from, one of a thread's messages. */
export function messageActions(threadId: string): MessageActions {
  const session = getSession();
  const rewind = (messageId: string) => session.request("thread.rewind", { threadId, messageId });
  return {
    run: (command) => void runInTerminal(threadId, command),
    fork: (message) =>
      session.run(
        session.request("thread.fork", { threadId, messageId: message.id }).then((forked) => {
          restoreDraft(forked.threadId, message);
          session.openThread(forked.threadId);
        }),
      ),
    rewind: (message) =>
      confirmThen(REWIND_COPY, () =>
        session.run(rewind(message.id).then(() => restoreDraft(threadId, message))),
      ),
    edit: async (message, text) => {
      const edited = { text, images: message.images };
      const replaced = rewind(message.id).then(() =>
        session
          .request("thread.send", { threadId, prompt: text, images: message.images })
          .catch((err: Error) => {
            restoreDraft(threadId, edited);
            throw err;
          }),
      );
      session.run(replaced);
      return replaced.then(
        () => true,
        () => false,
      );
    },
  };
}
