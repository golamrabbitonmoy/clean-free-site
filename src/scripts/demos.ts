// Act four: the "Try it" demos. Tabs recolour the act's spotlight with each
// tool's palette from the app. Every demo asks before anything "moves".
import { clamp, easeOut, lerp, reduced } from "./motion";

export function mountDemos() {
  const root = document.querySelector<HTMLElement>("[data-demos]")!;
  tabs(root);
  explorer(root);
  largeFiles(root);
  duplicates(root);
  cleanup(root);
}

// ---------------------------------------------------------------- tabs
function tabs(root: HTMLElement) {
  const ts = [...root.querySelectorAll<HTMLButtonElement>("[data-demo-tab]")];
  const panes = [...root.querySelectorAll<HTMLElement>("[data-demo]")];
  const pick = (t: HTMLButtonElement) => {
    ts.forEach((x) => {
      x.setAttribute("aria-selected", String(x === t));
      x.tabIndex = x === t ? 0 : -1;
    });
    panes.forEach((p) => (p.hidden = p.dataset.demo !== t.dataset.demoTab));
    root.style.setProperty("--s1", t.dataset.s1!);
    root.style.setProperty("--s2", t.dataset.s2!);
    root.style.setProperty("--acc", t.dataset.acc!);
  };
  ts.forEach((t, i) => {
    t.addEventListener("click", () => pick(t));
    t.addEventListener("keydown", (e) => {
      const k = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!k) return;
      e.preventDefault();
      const n = ts[(i + k + ts.length) % ts.length];
      pick(n);
      n.focus();
    });
  });
}

const gbs = (n: number) => (n >= 1 ? `${n.toFixed(1)} GB` : `${Math.round(n * 1000)} MB`);

// ---------------------------------------------------------------- Space Explorer
type Node = { name: string; gb: number; color: string; lock?: boolean; kids?: Node[] };
const HOME: Node = {
  name: "Home", gb: 163, color: "#ff93b3", kids: [
    { name: "Library", gb: 52.6, color: "#9a3cc8", kids: [
      { name: "Containers", gb: 21.4, color: "#c77dff", lock: true },
      { name: "Caches", gb: 8.2, color: "#ffb3c6" },
      { name: "Developer", gb: 14.1, color: "#7fd8ff" },
      { name: "Application Support", gb: 6.3, color: "#e0aaff", lock: true },
      { name: "Mail", gb: 2.6, color: "#8fe3f0" },
    ] },
    { name: "Dev", gb: 31.4, color: "#4fd1c5", kids: [
      { name: "engine", gb: 12.1, color: "#4fd1c5" },
      { name: "shop-web", gb: 2.1, color: "#7fd8ff" },
      { name: "ml-notebooks", gb: 1.3, color: "#a0e7e5" },
      { name: "live-app", gb: 1.1, color: "#5ec2b7" },
      { name: "old-blog", gb: 0.7, color: "#3fa79c" },
    ] },
    { name: "Pictures", gb: 24.8, color: "#ff6b9a" },
    { name: "Downloads", gb: 18.7, color: "#ffc66e", kids: [
      { name: "ubuntu-24.04.iso", gb: 6.1, color: "#ffc66e" },
      { name: "Xcode_16.dmg", gb: 4.1, color: "#ffad60" },
      { name: "photos-backup.zip", gb: 2.6, color: "#ff8f5a" },
      { name: "Everything else", gb: 5.9, color: "#e5734a" },
    ] },
    { name: "Movies", gb: 14.2, color: "#de5279" },
    { name: "Music", gb: 9.1, color: "#ff93b3" },
    { name: "Documents", gb: 7.6, color: "#f7a8c4" },
  ],
};

function explorer(root: HTMLElement) {
  const stage = root.querySelector<HTMLElement>("[data-ex-stage]")!;
  let sys = root.querySelector<HTMLElement>("[data-ex-sys]")!;
  const list = root.querySelector<HTMLElement>("[data-ex-list]")!;
  const crumbs = root.querySelector<HTMLElement>("[data-ex-crumbs]")!;
  let path: Node[] = [HOME];

  const render = (node: Node, el: HTMLElement) => {
    const kids = [...(node.kids ?? [])].sort((a, b) => b.gb - a.gb);
    const max = Math.max(...kids.map((k) => k.gb), 1);
    const sun = 13 + Math.sqrt(node.gb / 163) * 9; // % of stage
    el.innerHTML = "";
    // Glow and sun.
    el.insertAdjacentHTML("beforeend", `<div class="sun" style="--c:${node.color};--s:${sun}"><b>${gbs(node.gb)}</b><span>${node.name}</span></div>`);
    kids.forEach((k, i) => {
      const orbit = 36 + i * (58 / Math.max(kids.length, 1)); // % of the stage
      const size = 3.2 + Math.sqrt(k.gb / max) * 8;
      const dur = 40 + i * 14;
      const start = (i * 137) % 360;
      el.insertAdjacentHTML("beforeend", `
        <div class="orbit" style="--o:${orbit};--dur:${dur}s;--a:${start}deg">
          <button type="button" class="planet${k.lock ? " lock" : ""}" style="--c:${k.color};--p:${size}" data-i="${i}" aria-label="${k.name}, ${gbs(k.gb)}${k.lock ? ", protected" : ""}" ${k.kids ? "" : 'tabindex="-1"'}>
            <span class="pl"></span><span class="lbl">${k.name}<em>${gbs(k.gb)}</em></span>
          </button>
        </div>`);
    });
    el.querySelectorAll<HTMLButtonElement>(".planet").forEach((b) => {
      const k = kids[+b.dataset.i!];
      b.addEventListener("click", () => k.kids && dive(k, b));
    });
    list.innerHTML = kids.map((k, i) => `<li><button type="button" data-i="${i}" ${k.kids ? "" : "disabled"} style="--c:${k.color}"><i></i><span>${k.name}${k.lock ? " 🔒" : ""}</span><em>${gbs(k.gb)}</em></button></li>`).join("");
    list.querySelectorAll<HTMLButtonElement>("button").forEach((b) => {
      const k = kids[+b.dataset.i!];
      b.addEventListener("click", () => k.kids && dive(k, el.querySelector(`.planet[data-i="${b.dataset.i}"]`)!));
    });
    crumbs.innerHTML = path.map((p, i) => (i < path.length - 1 ? `<button type="button" data-up="${i}">${p.name}</button> ›` : `<span>${p.name}</span>`)).join(" ");
    crumbs.querySelectorAll<HTMLButtonElement>("[data-up]").forEach((b) => b.addEventListener("click", () => up(+b.dataset.up!)));
  };

  const swap = (next: Node, origin: { x: number; y: number } | null, zoomIn: boolean) => {
    if (reduced.matches) return render(next, sys);
    const old = sys;
    const fresh = document.createElement("div");
    fresh.className = "ex-sys in";
    // Keep Astro's scoped-style attribute so the component's CSS applies.
    for (const at of old.getAttributeNames()) if (at.startsWith("data-astro-cid")) fresh.setAttribute(at, "");
    if (origin) fresh.style.transformOrigin = `${origin.x}% ${origin.y}%`;
    stage.append(fresh);
    render(next, fresh);
    if (origin) old.style.transformOrigin = `${origin.x}% ${origin.y}%`;
    old.style.transform = zoomIn ? "scale(2.6)" : "scale(.4)";
    old.classList.add("out");
    if (!zoomIn) fresh.style.transform = "scale(2.2)";
    requestAnimationFrame(() => requestAnimationFrame(() => {
      fresh.classList.remove("in");
      fresh.style.transform = "";
    }));
    setTimeout(() => old.remove(), 750);
    sys = fresh;
  };
  const dive = (k: Node, planet: HTMLElement | null) => {
    path = [...path, k];
    let origin = null;
    if (planet) {
      const s = stage.getBoundingClientRect(), p = planet.getBoundingClientRect();
      origin = { x: ((p.left + p.width / 2 - s.left) / s.width) * 100, y: ((p.top + p.height / 2 - s.top) / s.height) * 100 };
    }
    swap(k, origin, true);
  };
  const up = (i: number) => {
    path = path.slice(0, i + 1);
    swap(path[i], { x: 50, y: 50 }, false);
  };
  render(HOME, sys);
}

// ---------------------------------------------------------------- Large Files
function largeFiles(root: HTMLElement) {
  const rows = [...root.querySelectorAll<HTMLElement>("[data-lf] [data-file]")];
  const go = root.querySelector<HTMLButtonElement>("[data-lf-go]")!;
  const label = root.querySelector<HTMLElement>("[data-lf-label]")!;
  const note = root.querySelector<HTMLElement>("[data-lf-note]")!;
  let done = false;
  const sync = () => {
    const gb = rows.filter((r) => r.querySelector("input")!.checked && !r.classList.contains("gone")).reduce((n, r) => n + +r.dataset.gb!, 0);
    if (!done) {
      label.textContent = gb ? `Move ${gbs(gb)} to the Trash` : "Pick a file";
      go.disabled = !gb;
    }
  };
  rows.forEach((r) => r.querySelector("input")!.addEventListener("change", sync));
  go.addEventListener("click", () => {
    if (done) {
      rows.forEach((r) => r.classList.remove("gone"));
      done = false;
      note.textContent = "Files go to the Trash, so you can put them back until you empty it.";
      return sync();
    }
    const picked = rows.filter((r) => r.querySelector("input")!.checked && !r.classList.contains("locked"));
    const gb = picked.reduce((n, r) => n + +r.dataset.gb!, 0);
    picked.forEach((r, i) => setTimeout(() => r.classList.add("gone"), reduced.matches ? 0 : i * 140));
    done = true;
    note.textContent = `${gbs(gb)} moved to the Trash. The locked file stayed where it was.`;
    label.textContent = "Reset the demo";
  });
  sync();
}

// ---------------------------------------------------------------- Duplicates
function duplicates(root: HTMLElement) {
  const groups = [...root.querySelectorAll<HTMLElement>("[data-group]")];
  const go = root.querySelector<HTMLButtonElement>("[data-dups-go]")!;
  const label = root.querySelector<HTMLElement>("[data-dups-label]")!;
  const note = root.querySelector<HTMLElement>("[data-dups-note]")!;
  const size = (g: HTMLElement) => parseFloat(g.querySelector("legend .small")!.textContent!) * (g.querySelector("legend .small")!.textContent!.includes("GB") ? 1000 : 1);
  let done = false;
  const sync = () => {
    groups.forEach((g) => g.querySelectorAll<HTMLElement>(".dcard").forEach((c) => {
      c.querySelector("[data-fate]")!.textContent = c.querySelector("input")!.checked ? "Keep" : "Can go";
    }));
    const mb = groups.reduce((n, g) => n + size(g) * (g.querySelectorAll(".dcard").length - 1), 0);
    label.textContent = `Clear ${mb >= 1000 ? (mb / 1000).toFixed(1) + " GB" : mb + " MB"} of copies`;
  };
  groups.forEach((g) => g.addEventListener("change", sync));
  go.addEventListener("click", () => {
    if (done) {
      root.querySelectorAll(".dcard.gone").forEach((c) => c.classList.remove("gone"));
      root.querySelectorAll<HTMLInputElement>(".dcard input").forEach((i) => (i.disabled = false));
      done = false;
      note.textContent = "Storage Intelligence also flags likely duplicates elsewhere: same size, same sampled content.";
      return sync();
    }
    let k = 0;
    groups.forEach((g) => g.querySelectorAll<HTMLElement>(".dcard").forEach((c) => {
      const inp = c.querySelector("input")!;
      inp.disabled = true;
      if (!inp.checked) setTimeout(() => c.classList.add("gone"), reduced.matches ? 0 : k++ * 120);
    }));
    done = true;
    note.textContent = "Copies cleared. One of each stayed, and the emails themselves were never touched.";
    label.textContent = "Reset the demo";
  });
  sync();
}

// ---------------------------------------------------------------- Cleanup
function cleanup(root: HTMLElement) {
  const svg = root.querySelector<SVGSVGElement>("[data-cu-ring]")!;
  const num = root.querySelector<HTMLElement>("[data-cu-num]")!;
  const sws = [...root.querySelectorAll<HTMLInputElement>("[data-cu]")];
  const go = root.querySelector<HTMLButtonElement>("[data-cu-go]")!;
  const label = root.querySelector<HTMLElement>("[data-cu-label]")!;
  const note = root.querySelector<HTMLElement>("[data-cu-note]")!;
  const sub = root.querySelector<HTMLElement>("[data-cu-sub]")!;
  const NS = "http://www.w3.org/2000/svg";
  const R = 84, C = 2 * Math.PI * R;
  const total = sws.reduce((n, s) => n + +s.dataset.gb!, 0);
  const arcs = sws.map((s) => {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", "100"); c.setAttribute("cy", "100"); c.setAttribute("r", String(R));
    c.setAttribute("fill", "none"); c.setAttribute("stroke", s.dataset.color!); c.setAttribute("stroke-width", "14");
    c.setAttribute("stroke-linecap", "round");
    c.style.transition = "stroke-dasharray .7s cubic-bezier(.22,1,.36,1), stroke-dashoffset .7s cubic-bezier(.22,1,.36,1), opacity .5s";
    c.style.transform = "rotate(-90deg)"; c.style.transformOrigin = "100px 100px";
    svg.append(c);
    return c;
  });
  const track = document.createElementNS(NS, "circle");
  track.setAttribute("cx", "100"); track.setAttribute("cy", "100"); track.setAttribute("r", String(R));
  track.setAttribute("fill", "none"); track.setAttribute("stroke", "rgba(255,255,255,.07)"); track.setAttribute("stroke-width", "14");
  svg.prepend(track);
  const sparks = document.createElementNS(NS, "g");
  svg.append(sparks);

  let shown = total;
  let cleared = new Set<string>();
  const tween = (to: number) => {
    const from = shown, t0 = performance.now();
    const step = (t: number) => {
      const k = reduced.matches ? 1 : easeOut(clamp((t - t0) / 900));
      shown = lerp(from, to, k);
      num.textContent = shown.toFixed(1);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const layout = () => {
    let off = 0;
    const gap = 3;
    sws.forEach((s, i) => {
      const on = s.checked && !cleared.has(s.dataset.cu!);
      const len = on ? (+s.dataset.gb! / total) * C : 0;
      arcs[i].style.strokeDasharray = `${Math.max(0, len - gap)} ${C}`;
      arcs[i].style.strokeDashoffset = String(-off);
      arcs[i].style.opacity = on ? "1" : "0";
      off += (+s.dataset.gb! / total) * C;
    });
    const gb = sws.filter((s) => s.checked && !cleared.has(s.dataset.cu!)).reduce((n, s) => n + +s.dataset.gb!, 0);
    tween(gb);
    if (!cleared.size) {
      label.textContent = gb ? `Clean ${gb.toFixed(1)} GB` : "Pick something";
      go.disabled = !gb;
    }
  };
  sws.forEach((s) => s.addEventListener("change", layout));
  go.addEventListener("click", () => {
    if (cleared.size) {
      cleared = new Set();
      sub.textContent = "GB ready to clear";
      sws.forEach((s) => { s.disabled = false; s.closest(".sw")!.classList.remove("cleared"); });
      note.textContent = "Everything here is something your Mac makes again when it needs it.";
      return layout();
    }
    const picked = sws.filter((s) => s.checked);
    const gb = picked.reduce((n, s) => n + +s.dataset.gb!, 0);
    picked.forEach((s, i) => setTimeout(() => {
      spark(arcs[sws.indexOf(s)], s.dataset.color!);
      cleared.add(s.dataset.cu!);
      s.closest(".sw")!.classList.add("cleared");
      layout();
    }, reduced.matches ? 0 : i * 180));
    sws.forEach((s) => (s.disabled = true));
    label.textContent = "Measure again";
    // Once it's all gone, the ring shows what was freed instead.
    setTimeout(() => {
      sub.textContent = "GB freed";
      tween(gb);
    }, reduced.matches ? 0 : picked.length * 180 + 700);
    note.textContent = `${gb.toFixed(1)} GB cleared. Your apps rebuild these as they need them.`;
  });
  // A little burst of light where an arc was.
  function spark(arc: SVGCircleElement, color: string) {
    if (reduced.matches) return;
    const off = -parseFloat(arc.style.strokeDashoffset || "0");
    const len = parseFloat(arc.style.strokeDasharray || "0");
    const a0 = (off / C) * Math.PI * 2 - Math.PI / 2, a1 = ((off + len) / C) * Math.PI * 2 - Math.PI / 2;
    for (let i = 0; i < 18; i++) {
      const a = lerp(a0, a1, Math.random());
      const c = document.createElementNS(NS, "circle");
      const x = 100 + Math.cos(a) * R, y = 100 + Math.sin(a) * R;
      c.setAttribute("cx", String(x)); c.setAttribute("cy", String(y)); c.setAttribute("r", String(1 + Math.random() * 1.8));
      c.setAttribute("fill", color);
      const dx = Math.cos(a) * (14 + Math.random() * 26), dy = Math.sin(a) * (14 + Math.random() * 26) - 10;
      c.animate([{ transform: "translate(0,0)", opacity: 1 }, { transform: `translate(${dx}px, ${dy}px)`, opacity: 0 }], { duration: 700 + Math.random() * 500, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" });
      sparks.append(c);
      setTimeout(() => c.remove(), 1300);
    }
  }
  layout();
}
