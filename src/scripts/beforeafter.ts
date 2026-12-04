// Act five, before / after: the handle follows the range input (drag,
// click or arrow keys). The first time it comes into view it peeks left and
// right once, so it's clear it can move.
import { easeInOut, reduced } from "./motion";

export function mountCompare() {
  const ba = document.querySelector<HTMLElement>("[data-ba]")!;
  const range = ba.querySelector<HTMLInputElement>("[data-ba-range]")!;
  const set = (v: number) => ba.style.setProperty("--pos", `${v}%`);
  let touched = false;
  range.addEventListener("input", () => {
    touched = true;
    set(+range.value);
  });
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting || reduced.matches) return;
    io.disconnect();
    const keys = [50, 30, 66, 50];
    const t0 = performance.now() + 500;
    const seg = 900;
    const tick = (t: number) => {
      if (touched) return;
      const k = Math.max(0, (t - t0) / seg);
      const i = Math.min(keys.length - 2, Math.floor(k));
      const v = keys[i] + (keys[i + 1] - keys[i]) * easeInOut(Math.min(1, k - i));
      set(v);
      range.value = String(Math.round(v));
      if (k < keys.length - 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, { threshold: 0.6 });
  io.observe(ba);
}
