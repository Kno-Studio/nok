import { addFilmTwin, removeFilmTwins } from "../figures/film.ts";
import { addTwin, removeTwins } from "../figures/play.ts";

const KEY = "nok-endless";
const buttons = () => document.querySelectorAll<HTMLButtonElement>("[data-endless]");

/** Repeats the top of the page below the footer, then moves back up once it fills the window. */
export function endless({ changed, moved }: { changed(): void; moved(by: number): void }) {
  let twin: HTMLElement | undefined;

  const start = () => {
    const [header, main] = [
      document.querySelector("body > header"),
      document.querySelector("main"),
    ];
    if (!header || !main) return;
    twin = document.createElement("div");
    twin.ariaHidden = "true";
    twin.className = "mt-24";
    document.body.append(twin);

    const tall = Math.max(innerHeight, screen.height) + 200;
    for (const part of [header, ...main.children]) {
      const copy = part.cloneNode(true) as HTMLElement;
      for (const layer of copy.querySelectorAll("[data-strips]")) layer.remove();
      for (const block of copy.querySelectorAll("[data-rolled]"))
        block.removeAttribute("data-rolled");
      for (const named of [copy, ...copy.querySelectorAll("[id]")]) named.removeAttribute("id");
      for (const control of copy.querySelectorAll<HTMLElement>("a, button, summary")) {
        control.tabIndex = -1;
        // Copied halfway through its motion, a button would stay that way.
        delete control.dataset.turning;
        delete control.dataset.live;
      }
      const drawings = part.querySelectorAll("canvas");
      twin.append(copy);
      copy.querySelectorAll("canvas").forEach((canvas, i) => {
        const source = drawings[i];
        if (source) addTwin(source, canvas);
      });
      const films = part.querySelectorAll("video");
      copy.querySelectorAll("video").forEach((video, i) => {
        const [source, canvas] = [films[i], document.createElement("canvas")];
        canvas.className = video.className;
        video.replaceWith(canvas);
        if (source) addFilmTwin(source, canvas);
      });
      if (twin.offsetHeight > tall) break;
    }
  };

  const set = (on: boolean) => {
    if (on && !twin) start();
    if (!on) {
      twin?.remove();
      twin = undefined;
      removeTwins();
      removeFilmTwins();
    }
    for (const button of buttons()) button.ariaPressed = String(on);
    changed();
  };

  addEventListener(
    "scroll",
    () => {
      const top = document.querySelector<HTMLElement>("body > header");
      if (!top || !twin) return;
      // The header itself bends while scrolling, so measure from boxes that don't.
      const page = document.body.getBoundingClientRect().top;
      const length = twin.getBoundingClientRect().top - page - top.offsetTop;
      if (scrollY < length) return;
      scrollTo({ top: scrollY - length, behavior: "instant" });
      moved(length);
    },
    { passive: true },
  );
  document.addEventListener("click", ({ target }) => {
    if (!(target instanceof Element) || !target.closest("[data-endless]")) return;
    const on = !twin;
    localStorage.setItem(KEY, on ? "on" : "off");
    set(on);
  });
  // Jumping back up stops a finger's scroll dead, so touch screens start without it.
  const choice =
    localStorage.getItem(KEY) ?? (matchMedia("(pointer: fine)").matches ? "on" : "off");
  set(choice === "on");
}
