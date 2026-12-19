/** Right pane, flat like the sidebar. Closed by default; opens with ⌘J. Only Changes in V0. */
export function Workbench() {
  return (
    <section aria-label="Workbench" className="flex h-full min-w-0 flex-col">
      <div role="tablist" className="flex h-13 items-center gap-0.5 px-3">
        <button
          type="button"
          role="tab"
          aria-selected="true"
          className="inline-flex min-h-7.5 items-center rounded-row bg-hover px-2.5 text-note font-semibold"
        >
          Changes
        </button>
      </div>
      <div className="flex flex-1 items-center justify-center px-6 text-center text-note text-fg-muted">
        Changes show up here once a thread edits files.
      </div>
    </section>
  );
}
