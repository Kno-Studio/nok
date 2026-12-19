/** Right pane. Closed by default; opens on the first diff or with ⌘J. Only Changes in V0. */
export function Workbench() {
  return (
    <section
      aria-label="Workbench"
      className="mr-3 mb-3 flex w-117.5 shrink-0 flex-col overflow-hidden rounded-panel border border-panel-line bg-panel"
    >
      <div role="tablist" className="flex h-11 items-center gap-0.5 px-2.5">
        <button
          type="button"
          role="tab"
          aria-selected="true"
          className="inline-flex min-h-7.5 items-center rounded-row bg-surface px-2.5 text-note font-semibold shadow-xs"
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
