/** Page.astro sets `data-theme` before the page draws. */
const root = document.documentElement;
const KEY = "nok-theme";
const dark = matchMedia("(prefers-color-scheme: dark)");

/** Runs whenever the page turns light or dark. */
export function onTheme(run: () => void) {
  new MutationObserver(run).observe(root, { attributeFilter: ["data-theme"] });
}

export const siteColor = (name: string) =>
  getComputedStyle(root).getPropertyValue(`--color-${name}`);

function mark() {
  const on = root.dataset.theme === "dark";
  for (const button of document.querySelectorAll("[data-theme-switch]"))
    button.ariaPressed = String(on);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", getComputedStyle(document.body).backgroundColor);
}

export function startTheme() {
  document.addEventListener("click", ({ target }) => {
    if (!(target instanceof Element) || !target.closest("[data-theme-switch]")) return;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    // Matching the system again means following it again.
    if ((next === "dark") === dark.matches) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
    root.dataset.theme = next;
  });
  dark.addEventListener("change", () => {
    if (!localStorage.getItem(KEY)) root.dataset.theme = dark.matches ? "dark" : "light";
  });
  onTheme(mark);
  mark();
}
