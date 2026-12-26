import { onTheme } from "../theme.ts";
import { isShown, redrawCopies } from "./copies.ts";

interface Film {
  video: HTMLVideoElement;
  /** The same film shown elsewhere on the page. */
  twins: HTMLCanvasElement[];
}

const films = [...document.querySelectorAll<HTMLVideoElement>("video[data-film]")].map(
  (video): Film => ({ video, twins: [] }),
);
const seen = new Set<Element>();
let playing = false;
let held = false;

function update() {
  for (const { video, twins } of films) {
    const visible = isShown(video) && [video, ...twins].some((element) => seen.has(element));
    if (playing && !held && visible) {
      // Refused in Low Power Mode, which leaves the still picture up.
      video.play().catch(() => {});
    } else video.pause();
  }
}

const watch = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) seen.add(target);
    else seen.delete(target);
  }
  update();
});

function show({ video, twins }: Film) {
  for (const twin of twins) {
    if (video.readyState < 2) break;
    if (!seen.has(twin) && twin.width === video.videoWidth) continue;
    if (twin.width !== video.videoWidth) {
      twin.width = video.videoWidth;
      twin.height = video.videoHeight;
    }
    twin.getContext("2d")?.drawImage(video, 0, 0);
    redrawCopies(twin);
  }
  redrawCopies(video);
}

/** Pairs of the film on show and the same one in the other theme. */
const pairs = () =>
  films.flatMap((film) => {
    const other = films.find(
      (one) => one !== film && one.video.dataset.film === film.video.dataset.film,
    );
    return other && isShown(film.video) && film.video.clientWidth ? [{ film, other }] : [];
  });

/** Gets the other theme's film to the same moment, so a switch doesn't jump. */
function getReady() {
  for (const { film, other } of pairs()) {
    if (film.video.readyState < 2) continue;
    other.video.preload = "auto";
    other.video.currentTime = film.video.currentTime;
  }
}
for (const kind of ["pointerover", "pointerdown", "focusin"]) {
  document.addEventListener(kind, ({ target }) => {
    if (target instanceof Element && target.closest("[data-theme-switch]")) getReady();
  });
}

onTheme(() => {
  for (const { film, other } of pairs()) {
    const [now, before] = [film.video, other.video];
    if (before.readyState >= 2 && Math.abs(now.currentTime - before.currentTime) > 0.5) {
      now.preload = "auto";
      now.currentTime = before.currentTime;
    }
    show(film);
  }
  update();
});

export function playFilms(on: boolean) {
  playing = on;
  update();
}

/** Stops the films while the page rolls: copying every frame into the strips slows Safari down. */
export function holdFilms(on: boolean) {
  held = on;
  update();
}

export function addFilmTwin(video: HTMLVideoElement, twin: HTMLCanvasElement) {
  const film = films.find((one) => one.video === video);
  if (!film) return;
  film.twins.push(twin);
  watch.observe(twin);
  if (video.readyState >= 2) return show(film);
  const still = new Image();
  still.onload = () => {
    if (video.readyState >= 2) return;
    twin.width = still.naturalWidth;
    twin.height = still.naturalHeight;
    twin.getContext("2d")?.drawImage(still, 0, 0);
  };
  still.src = video.poster;
}

export function removeFilmTwins() {
  for (const film of films) {
    for (const twin of film.twins) {
      watch.unobserve(twin);
      seen.delete(twin);
    }
    film.twins = [];
  }
}

for (const film of films) {
  const { video } = film;
  watch.observe(video);
  // Frames that arrive while the page is held still need showing.
  video.addEventListener("seeked", () => show(film));
  if ("requestVideoFrameCallback" in video) {
    const next = () => {
      show(film);
      video.requestVideoFrameCallback(next);
    };
    video.requestVideoFrameCallback(next);
  } else {
    (video as HTMLVideoElement).addEventListener("timeupdate", () => show(film));
  }
}
