// The prototype's motion kit: one easing family, small distances, and a still
// version of everything under "Reduce motion".

export const reduced = matchMedia("(prefers-reduced-motion: reduce)");
export const finePointer = matchMedia("(pointer: fine)");

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Progress of `p` through [a, b], clamped to 0..1. */
export const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Wrap each word of `.split` headings in masks so they can rise in. */
export function splitText(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>(".split").forEach((el) => {
    if (el.dataset.split) return;
    el.dataset.split = "1";
    let i = 0;
    const walk = (node: Node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const parts = (n.textContent ?? "").split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach((p) => {
            if (!p) return;
            if (/^\s+$/.test(p)) return frag.append(" ");
            const w = document.createElement("span");
            w.className = "w";
            const s = document.createElement("span");
            s.style.setProperty("--i", String(i++));
            s.textContent = p;
            w.append(s);
            frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && (n as Element).tagName !== "BR") walk(n);
      });
    };
    walk(el);
  });
}

/** Add `.in` once an element scrolls into view. */
export function reveals(root: ParentNode = document) {
  const els = root.querySelectorAll<HTMLElement>(".rv, .reveal, .split, [data-count]");
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target as HTMLElement;
        el.classList.add("in");
        if (el.dataset.count) countUp(el);
        io.unobserve(el);
      }),
    { rootMargin: "0px 0px -12% 0px", threshold: 0.01 },
  );
  els.forEach((el) => io.observe(el));
}

/** Animated counter: data-count="126.4" data-dec="1" data-suffix=" GB". */
export function countUp(el: HTMLElement, from = 0) {
  const to = parseFloat(el.dataset.count ?? "0");
  const dec = parseInt(el.dataset.dec ?? "0", 10);
  const suf = el.dataset.suffix ?? "";
  if (reduced.matches) return void (el.textContent = to.toFixed(dec) + suf);
  const t0 = performance.now();
  const dur = 1400;
  const tick = (t: number) => {
    const k = easeOut(clamp((t - t0) / dur));
    el.textContent = lerp(from, to, k).toFixed(dec) + suf;
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** Buttons that lean toward the pointer, at most ~10 px. */
export function magnetic(root: ParentNode = document) {
  if (!finePointer.matches) return;
  root.querySelectorAll<HTMLElement>("[data-magnetic]").forEach((el) => {
    const strength = parseFloat(el.dataset.magnetic || "0.3");
    el.addEventListener("pointermove", (e) => {
      if (reduced.matches) return;
      const r = el.getBoundingClientRect();
      const x = e.clientX - (r.left + r.width / 2);
      const y = e.clientY - (r.top + r.height / 2);
      el.style.setProperty("--mx", `${clamp(x * strength, -12, 12)}px`);
      el.style.setProperty("--my", `${clamp(y * strength, -10, 10)}px`);
    });
    el.addEventListener("pointerleave", () => {
      el.style.setProperty("--mx", "0px");
      el.style.setProperty("--my", "0px");
    });
  });
}

/** Cards that tilt (max 8°) and catch a light where the pointer is. */
export function tilt(root: ParentNode = document) {
  if (!finePointer.matches) return;
  root.querySelectorAll<HTMLElement>(".tilt").forEach((el) => {
    const max = parseFloat(el.dataset.tilt || "6");
    el.addEventListener("pointermove", (e) => {
      if (reduced.matches) return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      el.style.setProperty("--ry", `${(px - 0.5) * max}deg`);
      el.style.setProperty("--rx", `${(0.5 - py) * max}deg`);
      el.style.setProperty("--gx", `${px * 100}%`);
      el.style.setProperty("--gy", `${py * 100}%`);
    });
    el.addEventListener("pointerleave", () => {
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
    });
  });
}

/**
 * Scroll progress of a tall section through the viewport, smoothed. `cb`
 * gets 0 when the section's top reaches the top of the screen and 1 when its
 * bottom reaches the bottom (the span a sticky child stays pinned).
 */
export function scrub(section: HTMLElement, cb: (p: number) => void, smooth = 0.14) {
  let target = 0;
  let cur = -1;
  let raf = 0;
  let visible = false;
  const read = () => {
    const r = section.getBoundingClientRect();
    const span = r.height - innerHeight;
    target = span > 0 ? clamp(-r.top / span) : r.top < innerHeight / 2 ? 1 : 0;
  };
  const loop = () => {
    raf = 0;
    read();
    const k = reduced.matches ? 1 : smooth;
    cur = cur < 0 ? target : cur + (target - cur) * k;
    if (Math.abs(target - cur) < 0.0005) cur = target;
    cb(cur);
    if (visible && cur !== target) raf = requestAnimationFrame(loop);
  };
  const kick = () => {
    if (!raf) raf = requestAnimationFrame(loop);
  };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) kick();
  }).observe(section);
  addEventListener("scroll", () => visible && kick(), { passive: true });
  addEventListener("resize", kick);
  kick();
}

/** Run `fn` each frame only while `el` is on screen. Returns a stop function. */
export function whileVisible(el: Element, fn: (t: number, dt: number) => void) {
  let raf = 0;
  let last = performance.now();
  const loop = (t: number) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    fn(t / 1000, dt);
    raf = requestAnimationFrame(loop);
  };
  const io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(loop);
    } else if (!e.isIntersecting && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  });
  io.observe(el);
  return () => {
    io.disconnect();
    cancelAnimationFrame(raf);
  };
}

export function initMotion() {
  splitText();
  reveals();
  magnetic();
  tilt();
}
