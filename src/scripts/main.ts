// Wires up the page. Each scene is only loaded if its section is
// on the page; heavy ones (three.js) load when they get near the screen.
import { initMotion } from "./motion";

initMotion();

// Nav: glass once scrolled, and a hairline that shows how far you are.
const nav = document.querySelector<HTMLElement>("[data-nav]");
const bar = document.querySelector<HTMLElement>("[data-progress]");
const onScroll = () => {
  nav?.classList.toggle("scrolled", scrollY > 20);
  const max = document.documentElement.scrollHeight - innerHeight;
  if (bar) bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
};
addEventListener("scroll", onScroll, { passive: true });
onScroll();

/**
 * Load a scene's code, trying once more if the first fetch fails (a flaky
 * network, or a new deploy that replaced the old chunk). If it still can't
 * load, `fallback` shows the still version instead of an empty space.
 */
function load<T>(get: () => Promise<T>, run: (m: T) => void, fallback?: () => void) {
  get()
    .catch(() => new Promise<T>((ok, fail) => setTimeout(() => get().then(ok, fail), 1500)))
    .then(run)
    .catch((e) => {
      console.warn("[clean-free] a scene couldn't load:", e);
      fallback?.();
    });
}

/** Import a scene once its element is within a screen of the viewport. */
function whenNear(el: Element | null, load: () => void, margin = "100% 0px") {
  if (!el) return;
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    load();
  }, { rootMargin: margin });
  io.observe(el);
}

const heroGl = document.querySelector<HTMLCanvasElement>("[data-hero-gl]");
if (heroGl) {
  // Start the 3D bubble once the page has painted, so the headline and
  // Download button never wait for three.js.
  const data = JSON.parse(document.querySelector("[data-hero-layers]")!.textContent!);
  const start = () =>
    load(
      () => import("./hero3d"),
      ({ mountHero }) => mountHero(heroGl, data.layers, data.total, [...document.querySelectorAll<HTMLElement>(".hero .chip")]),
      () => heroGl.closest(".hero")?.classList.add("no-webgl"),
    );
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  const later = () => (idle ? idle(start, { timeout: 1200 }) : setTimeout(start, 200));
  if (document.readyState === "complete") later();
  else addEventListener("load", later, { once: true });
}

whenNear(document.querySelector("[data-story]"), () => load(() => import("./story"), (m) => m.mountStory()));
whenNear(document.querySelector("[data-jar]"), () =>
  load(() => import("./jar3d"), (m) => m.mountJar(), () => document.querySelector("[data-jar]")?.classList.add("no-webgl")),
);
whenNear(document.querySelector("[data-dev]"), () => load(() => import("./dev"), (m) => m.mountDev()));
whenNear(document.querySelector("[data-demos]"), () => load(() => import("./demos"), (m) => m.mountDemos()));
whenNear(document.querySelector("[data-compare]"), () => load(() => import("./beforeafter"), (m) => m.mountCompare()));

// Copy buttons: <button data-copy="text"> with a [data-copy-label] inside.
document.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach((btn) => {
  const label = btn.querySelector<HTMLElement>("[data-copy-label]");
  btn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(btn.dataset.copy ?? "");
      if (label) label.textContent = "Copied";
    } catch {
      if (label) label.textContent = "Select and copy";
    }
    setTimeout(() => label && (label.textContent = "Copy"), 2000);
  });
});
