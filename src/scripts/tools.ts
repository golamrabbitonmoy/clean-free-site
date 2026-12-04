// The tools act: an exploded app window. Clicking a row in the floating
// sidebar (or the arrows under it) brings that tool's screen in as a circle
// that grows from the row, with a glow in the tool's colour at its edge. The
// name tag and number card drop back, change, and float forward again, and
// the number counts up. It builds itself the first time it comes into view,
// leans toward the pointer, and plays through the tools on its own until
// someone takes over. Under "Reduce motion" it is a short fade and nothing
// moves by itself.
import { reduced, finePointer, clamp, easeOut } from "./motion";

type Tool = {
  name: string; group: string; line: string; big: string; sub: string; alt: string;
  color: string; y: number; href: string; src: string; srcset: string;
};

const EASE = "cubic-bezier(.22,1,.36,1)";
const AUTO_EVERY = 3800;
// The sidebar's middle, as a share of the screenshot's width (238 / 1100 / 2).
const SIDE_X = 10.8;

export function mountTools() {
  const found = document.querySelector<HTMLElement>("[data-tools]");
  const json = document.querySelector("[data-tools-data]")?.textContent;
  if (!found || !json) return;
  const root: HTMLElement = found;
  const tools: Tool[] = JSON.parse(json);
  const q = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const scene = q("[data-tw-scene]"), rig = q("[data-tw-rig]"), base = q("[data-tw-base]"), fx = q("[data-tw-fx]");
  const side = q("[data-tw-side]"), tag = q("[data-tw-tag]"), stat = q("[data-tw-stat]");
  const rows = [...root.querySelectorAll<HTMLButtonElement>(".row")];
  const cap = q("[data-tw-cap]"), more = q<HTMLAnchorElement>("[data-tw-more]");
  const sizes = q<HTMLImageElement>(".lyr").sizes;

  let cur = 0;
  let busy = false;
  let queued: number | null = null;
  let user = false; // once someone picks a tool, it never plays by itself again

  const img = (cls: string, t: Tool, alt: string) => {
    const el = new Image();
    el.className = cls;
    el.sizes = sizes;
    el.srcset = t.srcset;
    el.src = t.src;
    el.alt = alt;
    el.width = 1100;
    el.height = 803;
    el.decoding = "async";
    if (!alt) el.setAttribute("aria-hidden", "true");
    return el;
  };
  // Fetch the next screen before it is needed, so the ripple never shows an empty frame.
  const warm = (i: number) => {
    const t = tools[(i + tools.length) % tools.length];
    const el = new Image();
    el.sizes = sizes;
    el.srcset = t.srcset;
    el.src = t.src;
    return el.decode().catch(() => {});
  };

  function count(el: HTMLElement, text: string) {
    const m = text.match(/\d+(?:\.\d+)?/);
    if (!m || reduced.matches) return void (el.textContent = text);
    const end = parseFloat(m[0]);
    const dec = (m[0].split(".")[1] ?? "").length;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = easeOut(clamp((now - t0) / 700));
      el.textContent = text.replace(m[0], (end * k).toFixed(dec));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function words(t: Tool, i: number) {
    root.style.setProperty("--c", t.color);
    const ico = tag.querySelector<HTMLElement>(".ico")!;
    ico.style.backgroundImage = `url(${base.querySelector<HTMLImageElement>(".lyr:last-of-type")?.currentSrc || t.src})`;
    ico.style.setProperty("--y", String(t.y));
    tag.querySelector("span")!.textContent = t.name;
    stat.querySelector("span")!.textContent = t.sub;
    count(stat.querySelector("b")!, t.big);
    q("[data-tw-grp]").textContent = t.group;
    q("[data-tw-name]").textContent = t.name;
    q("[data-tw-line]").textContent = t.line;
    q("[data-tw-count]").textContent = `${i + 1} of ${tools.length}`;
    more.hidden = !t.href;
    if (t.href) more.href = t.href;
    rows.forEach((r, j) => r.setAttribute("aria-pressed", String(j === i)));
  }

  const out = (el: HTMLElement, z: number) =>
    el.animate([{ opacity: 1 }, { opacity: 0, transform: `translateZ(${z - 40}px) translateY(6px)` }], { duration: 220, easing: "ease-in", fill: "forwards" }).finished;
  const into = (el: HTMLElement, z: number, delay = 0) =>
    el.animate([{ opacity: 0, transform: `translateZ(${z - 50}px) translateY(8px)` }, { opacity: 1, transform: `translateZ(${z}px)` }], { duration: 620, delay, easing: EASE, fill: "forwards" });

  async function show(i: number) {
    i = (i + tools.length) % tools.length;
    if (i === cur) return;
    if (busy) return void (queued = i);
    busy = true;
    const t = tools[i];
    const calm = reduced.matches;
    root.dataset.cur = t.name;
    await warm(i);

    const oldScreens = [...base.querySelectorAll<HTMLImageElement>(".lyr")];
    const next = img("lyr", t, t.alt);
    base.insertBefore(next, fx);
    const sl = img("sl", t, "");
    side.insertBefore(sl, side.querySelector(".rows"));
    root.style.setProperty("--c", t.color);

    const labels = calm ? Promise.resolve() : Promise.all([out(tag, 90), out(stat, 120)]);
    sl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: calm ? 150 : 450, easing: "ease-out" });

    let done: Promise<unknown>;
    if (calm) {
      done = next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 }).finished;
    } else {
      const at = `${SIDE_X}% ${(t.y * 100).toFixed(2)}%`;
      const ease = "cubic-bezier(.65,0,.35,1)";
      done = next.animate([{ clipPath: `circle(0% at ${at})` }, { clipPath: `circle(150% at ${at})` }], { duration: 900, easing: ease }).finished;
      const ring = document.createElement("div");
      ring.className = "ring";
      ring.style.left = `${SIDE_X}%`;
      ring.style.top = `${t.y * 100}%`;
      fx.append(ring);
      ring.animate([{ opacity: 0.9, transform: "scale(.5)" }, { opacity: 0, transform: "scale(60)" }], { duration: 900, easing: ease })
        .finished.then(() => ring.remove());
    }

    await labels;
    words(t, i);
    if (!calm) {
      into(tag, 90);
      into(stat, 120, 90);
    }
    await done;
    oldScreens.forEach((el) => el.remove());
    side.querySelectorAll(".sl").forEach((el) => el !== sl && el.remove());
    cur = i;
    busy = false;
    warm(i + 1);
    if (queued !== null) {
      const n = queued;
      queued = null;
      show(n);
    }
  }

  // Someone took over: no more autoplay, and announce changes from now on.
  const take = () => {
    user = true;
    cap.setAttribute("aria-live", "polite");
  };
  rows.forEach((r, j) => r.addEventListener("click", () => (take(), show(j))));
  q("[data-tw-prev]").addEventListener("click", () => (take(), show((queued ?? cur) - 1)));
  q("[data-tw-next]").addEventListener("click", () => (take(), show((queued ?? cur) + 1)));

  // Plays through the tools while the window is on screen, the pointer isn't
  // over it, nothing in it has focus and the tab is visible.
  let visible = false;
  let hover = false;
  let timer = 0;
  const tick = () => {
    timer = 0;
    if (user || reduced.matches) return;
    if (visible && !hover && !root.contains(document.activeElement) && !document.hidden) show(cur + 1);
    timer = window.setTimeout(tick, AUTO_EVERY);
  };
  const play = () => {
    if (!timer && !user && !reduced.matches) timer = window.setTimeout(tick, AUTO_EVERY);
  };
  scene.addEventListener("pointerenter", () => (hover = true));
  scene.addEventListener("pointerleave", () => (hover = false));

  // Lean toward the pointer (a mouse or trackpad, not on phones).
  if (finePointer.matches) {
    scene.addEventListener("pointermove", (e) => {
      if (reduced.matches || innerWidth <= 700) return;
      const r = scene.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      rig.style.setProperty("--ry", `${(-20 + x * 22).toFixed(2)}deg`);
      rig.style.setProperty("--rx", `${(16 - y * 14).toFixed(2)}deg`);
    });
    scene.addEventListener("pointerleave", () => {
      rig.style.removeProperty("--ry");
      rig.style.removeProperty("--rx");
    });
  }

  // The first time it comes into view, the window rises and tilts into place,
  // then the sidebar lifts off it and the labels float out after.
  function build() {
    if (reduced.matches) return;
    const lean = getComputedStyle(rig).transform;
    rig.animate([{ transform: "translateY(70px) scale(.92)", opacity: 0 }, { transform: lean, opacity: 1 }], { duration: 1200, easing: EASE });
    q(".shadow").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1200, delay: 300, fill: "backwards" });
    side.animate([{ transform: "translateZ(0)", boxShadow: "none" }, { transform: "translateZ(46px)" }], { duration: 900, delay: 650, easing: EASE, fill: "backwards" });
    tag.animate([{ transform: "translateZ(0)", opacity: 0 }, { transform: "translateZ(90px)", opacity: 1 }], { duration: 900, delay: 950, easing: EASE, fill: "backwards" });
    stat.animate([{ transform: "translateZ(0)", opacity: 0 }, { transform: "translateZ(120px)", opacity: 1 }], { duration: 900, delay: 1100, easing: EASE, fill: "backwards" });
    setTimeout(() => count(stat.querySelector("b")!, tools[cur].big), 1100);
  }

  let built = false;
  new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (!visible) return;
      if (!built) {
        built = true;
        build();
        warm(cur + 1);
      }
      play();
    },
    { threshold: 0.35 },
  ).observe(scene);
}
