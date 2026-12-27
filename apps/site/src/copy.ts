const SHOWN_MS = 2000;
const LOOK =
  "absolute inset-y-px right-px grid w-12 place-items-center border-l border-line bg-paper hover:bg-ink hover:text-paper";

const icon = (shape: string) =>
  `<svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">${shape}</svg>`;
const COPY = icon(
  '<path d="M5.750 5.750h7.500v7.500h-7.500z"/><path d="M10.250 2.750h-7.500v7.500"/>',
);
const DONE = icon('<path d="m3 8.500 3.250 3.250L13 4.750"/>');
const FAILED = icon('<path d="m4 4 8 8M12 4l-8 8"/>');

/** Shows how it went. Boxes of code have an icon, other buttons have words. */
function say(button: HTMLElement, words: string, shape: string) {
  if (!button.dataset.icon) {
    button.textContent = words;
    return;
  }
  button.innerHTML = shape;
  button.ariaLabel = words;
  button.title = words;
}

async function copy(button: HTMLElement) {
  const text = button.dataset.copy || button.parentElement?.querySelector("pre")?.textContent;
  if (!text || button.dataset.copied !== undefined) return;
  const words = button.ariaLabel ?? button.textContent ?? "";
  button.dataset.copied = "";
  const done = await navigator.clipboard.writeText(text.trim()).then(
    () => true,
    () => false,
  );
  say(button, done ? "Copied" : "Couldn't copy", done ? DONE : FAILED);
  setTimeout(() => {
    say(button, words, COPY);
    delete button.dataset.copied;
  }, SHOWN_MS);
}

/** Puts a copy button on every box of code. */
function addButtons() {
  for (const code of document.querySelectorAll("pre")) {
    const box = document.createElement("div");
    box.className = "relative";
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.copy = "";
    button.dataset.icon = "true";
    button.ariaLive = "polite";
    button.className = LOOK;
    say(button, "Copy", COPY);
    // Room to scroll the end of a long line out from under the button.
    code.classList.add("pr-16!");
    code.replaceWith(box);
    box.append(code, button);
  }
}

export function startCopy() {
  addButtons();
  // One listener for every button, as the endless page has copies of them.
  document.addEventListener("click", ({ target }) => {
    const button = target instanceof Element ? target.closest<HTMLElement>("[data-copy]") : null;
    if (button) void copy(button);
  });
}
