const SHOWN_MS = 2000;

/** One listener for every button, as the endless page has copies of them. */
export function startCopyLink() {
  document.addEventListener("click", async ({ target }) => {
    const button =
      target instanceof Element ? target.closest<HTMLElement>("[data-copy-link]") : null;
    const link = button?.dataset.copyLink;
    if (!button || !link || button.dataset.copied !== undefined) return;
    const words = button.textContent;
    button.dataset.copied = "";
    try {
      await navigator.clipboard.writeText(link);
      button.textContent = "Link copied";
    } catch {
      button.textContent = new URL(link).host;
    }
    setTimeout(() => {
      button.textContent = words;
      delete button.dataset.copied;
    }, SHOWN_MS);
  });
}
