const has = (selector: string) => document.querySelector(selector) !== null;

export const anyDialogOpen = () => has("[role=dialog], [role=alertdialog]");

/** One that covers the app, unlike a popover, which has the same role. */
export const modalOpen = () =>
  has("[role=dialog]:not([data-slot=popover-content]), [role=alertdialog]");
