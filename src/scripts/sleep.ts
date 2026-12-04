// Act four, Sleep. Pick a project on the glass tile; the terminal types the
// checks Clean Free runs. "Put to sleep" closes a bubble around it, lifts it
// into the GitHub cloud and leaves a ghost, while the folder panel shows what
// stays (the private files and a Wake file) and where the rest went (the
// Trash). "Wake up" brings the bubble down, fills its rim with the clone's
// progress, pops it and puts everything back. Under "Reduce motion" every
// step lands at once.
import { reduced, finePointer } from "./motion";

type Project = {
  id: string; name: string; mark: string; a: string; b: string; size: string; gb: number; branches: number;
  files: string[]; keep: string[]; again: string;
};

const W = 440;

export function mountSleep() {
  const root = document.querySelector<HTMLElement>("[data-sleep]");
  const json = root?.querySelector("[data-sleep-data]")?.textContent;
  if (!root || !json) return;
  const projects: Project[] = JSON.parse(json);
  const q = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const stage = q("[data-stage]"), scene = q("[data-scene]"), term = q("[data-term]");
  const nest = q("[data-nest]"), cloudBody = q("[data-cloud-body]"), count = q("[data-cloud-count]");
  const flyer = q("[data-flyer]"), ripple = q("[data-ripple]");
  const files = q("[data-files]"), folderPath = q("[data-folder-path]"), path = q("[data-path]");
  const trashNote = q("[data-trash-note]"), note = q("[data-note]");
  const go = q<HTMLButtonElement>("[data-go]"), goLabel = q("[data-go-label]");
  const stands = new Map([...root.querySelectorAll<HTMLElement>("[data-stand]")].map((s) => [s.dataset.stand!, s]));

  const asleep = new Set<string>();
  let pick = projects[0];
  let busy = false;
  let typed = 0; // which typing run is current; a newer one stops the older

  const wait = (ms: number) => new Promise((r) => setTimeout(r, reduced.matches ? 0 : ms));
  const k = () => scene.getBoundingClientRect().width / W || 1;

  // Scale the 440 x 360 scene to its box, and lean the tile toward the pointer.
  const fit = () => scene.style.setProperty("--k", String(stage.clientWidth / W));
  fit();
  new ResizeObserver(fit).observe(stage);
  if (finePointer.matches && !reduced.matches) {
    stage.addEventListener("pointermove", (e) => {
      const r = stage.getBoundingClientRect();
      scene.style.setProperty("--px", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
    });
    stage.addEventListener("pointerleave", () => scene.style.setProperty("--px", "0"));
  }

  // ---- the terminal
  const line = (html: string) => {
    term.querySelector(".cur")?.remove();
    const div = document.createElement("div");
    div.innerHTML = html;
    term.append(div);
  };
  const cursor = () => {
    const s = document.createElement("span");
    s.className = "cur";
    term.lastElementChild?.append(" ", s);
  };
  async function type(lines: string[], gap = 260) {
    const run = ++typed;
    term.innerHTML = "";
    for (const l of lines) {
      if (run !== typed) return false;
      line(l);
      await wait(gap);
    }
    cursor();
    return run === typed;
  }

  // ---- the folder panel
  function showFiles(p: Project, sleeping: boolean) {
    files.innerHTML = "";
    const names = sleeping ? [...p.keep, `Wake ${p.name}.cleanfree`] : p.files;
    for (const n of names) {
      const li = document.createElement("li");
      li.textContent = n;
      if (p.keep.includes(n)) li.className = "keep";
      if (n.endsWith(".cleanfree")) li.className = "wake";
      files.append(li);
    }
    folderPath.textContent = `~/Projects/${p.name}`;
    path.textContent = `~/Projects/${p.name}`;
    trashNote.hidden = !sleeping;
    trashNote.textContent = sleeping ? `${p.name} (${p.size}) is in the Trash. Empty it and the space is free; GitHub keeps the copy.` : "";
  }

  const checks = (p: Project) => [
    `<span class="m">~/Projects/${p.name}</span> <span class="c">›</span> git ls-remote --heads --tags origin`,
    `  <span class="g">✓</span> ${p.branches} ${p.branches === 1 ? "branch" : "branches"} on GitHub, same commits`,
    `<span class="c">›</span> git status  <span class="m">→ nothing uncommitted, no stash</span>`,
    p.keep.length
      ? `  <span class="y">◆</span> ${p.keep.join(", ")} isn't in Git. It stays in the folder.`
      : `  <span class="g">✓</span> every file is in Git`,
    `  <span class="m">${p.again}</span>`,
    `<span class="g">Ready to sleep</span> · ${p.size}`,
  ];

  function sync() {
    const sleeping = asleep.has(pick.id);
    goLabel.textContent = sleeping ? "Wake up" : "Put to sleep";
    for (const [id, s] of stands) s.classList.toggle("picked", id === pick.id);
    root.querySelectorAll<HTMLButtonElement>("[data-pick]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pick === pick.id)));
    count.hidden = asleep.size === 0;
    count.textContent = String(asleep.size);
  }

  async function select(p: Project) {
    if (busy) return;
    pick = p;
    sync();
    const sleeping = asleep.has(p.id);
    showFiles(p, sleeping);
    if (sleeping) {
      note.textContent = "Asleep in GitHub. Wake it to bring it back.";
      await type([`<span class="m">${p.name}</span> is asleep · online at github.com/you/${p.name}`, `<span class="m">Wake clones it back into ~/Projects/${p.name}.</span>`], 120);
      return;
    }
    note.textContent = "Nothing moves until you click.";
    const s = stands.get(p.id)!;
    s.classList.add("checking");
    ripple.classList.remove("go");
    void ripple.offsetWidth;
    ripple.classList.add("go");
    await type(checks(p));
    s.classList.remove("checking");
  }

  // ---- flights between the tile and the cloud
  const centre = (el: Element) => {
    const sr = scene.getBoundingClientRect(), r = el.getBoundingClientRect(), kk = k();
    return { x: (r.left + r.width / 2 - sr.left) / kk, y: (r.top + r.height / 2 - sr.top) / kk, w: r.width / kk };
  };
  function fly(from: { x: number; y: number; w: number }, to: { x: number; y: number; w: number }, up: boolean, p: Project) {
    if (reduced.matches) return Promise.resolve();
    flyer.style.setProperty("--b", p.b);
    flyer.querySelector("i")!.textContent = p.mark;
    flyer.classList.add("on");
    const s = 32, lift = up ? -46 : -24;
    const mid = { x: from.x + (to.x - from.x) * 0.45 + (to.x > from.x ? -18 : 18), y: Math.min(from.y, to.y) + lift };
    const at = (pt: { x: number; y: number }, sc: number, rot: number) =>
      `translate(${pt.x - s / 2}px, ${pt.y - s / 2}px) scale(${sc}) rotate(${rot}deg)`;
    const a = flyer.animate(
      [
        { transform: at(from, from.w / s, 0) },
        { transform: at(mid, 1.08, up ? -8 : 8), offset: 0.5 },
        { transform: at(to, to.w / s, 0) },
      ],
      { duration: up ? 1250 : 1050, easing: "cubic-bezier(.45,0,.25,1)", fill: "forwards" },
    );
    return a.finished.then(() => {
      flyer.classList.remove("on");
      a.cancel();
    });
  }
  const docked = (p: Project) => {
    const b = flyer.cloneNode(true) as HTMLElement;
    b.classList.remove("flying", "on");
    b.removeAttribute("data-flyer");
    b.style.cssText = "";
    b.style.setProperty("--b", p.b);
    b.querySelector("i")!.textContent = p.mark;
    b.dataset.docked = p.id;
    return b;
  };

  async function sleep() {
    const p = pick, s = stands.get(p.id)!;
    busy = true;
    go.disabled = true;
    note.textContent = "Putting it to sleep…";
    term.innerHTML = "";
    line(`<span class="c">›</span> git ls-remote origin  <span class="m">→ still the same commits</span>`);
    s.classList.add("checking");
    await wait(700);
    s.classList.remove("checking");
    s.classList.add("wrapped");
    line(`<span class="c">›</span> copying ${p.keep.length ? p.keep.join(", ") : "nothing"} aside`);
    await wait(600);
    line(`<span class="c">›</span> moving ${p.name} to the Trash`);
    await wait(650);
    line(`<span class="c">›</span> leaving Wake ${p.name}.cleanfree in its place`);
    await wait(450);

    // Into the cloud: an invisible slot is made first, so the bubble knows where to land.
    const slot = docked(p);
    slot.style.visibility = "hidden";
    nest.append(slot);
    const from = centre(s.querySelector("[data-wrap]")!);
    s.classList.add("hidden-bubble");
    s.classList.replace("wrapped", "asleep");
    await fly(from, centre(slot), true, p);
    slot.style.visibility = "";
    s.classList.remove("hidden-bubble");
    if (!reduced.matches) {
      cloudBody.classList.remove("caught");
      void cloudBody.offsetWidth;
      cloudBody.classList.add("caught");
    }
    asleep.add(p.id);
    showFiles(p, true);
    line(`<span class="g">Asleep.</span> ${p.size} is in the Trash · GitHub has the copy`);
    cursor();
    note.textContent = "Its folder kept the private files and a Wake file.";
    busy = false;
    go.disabled = false;
    sync();
  }

  async function wake() {
    const p = pick, s = stands.get(p.id)!;
    const slot = nest.querySelector<HTMLElement>(`[data-docked="${p.id}"]`);
    busy = true;
    go.disabled = true;
    note.textContent = "Waking it up…";
    term.innerHTML = "";
    line(`<span class="c">›</span> git clone --progress github.com/you/${p.name}`);
    const ring = s.querySelector<HTMLElement>(".ring")!;
    ring.style.setProperty("--p", "0");
    s.classList.add("waking", "hidden-bubble");
    s.classList.remove("asleep");
    const from = slot ? centre(slot) : null;
    if (slot) slot.style.visibility = "hidden";
    if (from) await fly(from, centre(s.querySelector("[data-wrap]")!), false, p);
    slot?.remove();
    s.classList.remove("hidden-bubble");
    const progress = document.createElement("div");
    term.append(progress);
    for (let pct = 0; pct <= 100; pct += 5) {
      ring.style.setProperty("--p", String(pct / 100));
      progress.innerHTML = `  <span class="m">Receiving objects: ${pct}%</span>`;
      await wait(55);
    }
    line(`<span class="c">›</span> branches back · moving ${p.keep.length ? p.keep.join(", ") : "nothing"} back in`);
    await wait(450);
    s.classList.replace("waking", "back");
    asleep.delete(p.id);
    showFiles(p, false);
    line(`<span class="g">Awake.</span> Same folder, same branches. ${p.again.split(" · ")[1]}.`);
    cursor();
    note.textContent = "Back where it was. Pick another, or put it to sleep again.";
    await wait(900);
    s.classList.remove("back");
    busy = false;
    go.disabled = false;
    sync();
  }

  root.querySelectorAll<HTMLButtonElement>("[data-pick]").forEach((b) =>
    b.addEventListener("click", () => {
      const p = projects.find((x) => x.id === b.dataset.pick);
      if (p && (p !== pick || !busy)) select(p);
    }),
  );
  go.addEventListener("click", () => {
    if (busy) return;
    if (asleep.has(pick.id)) wake();
    else sleep();
  });

  sync();
  showFiles(pick, false);
  // Type the first checks once the workspace is on screen.
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    select(pick);
  }, { threshold: 0.35 });
  io.observe(stage);
}
