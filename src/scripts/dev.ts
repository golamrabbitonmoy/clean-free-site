// Act three, the developer workspace. When it scrolls into view, the
// terminal types what Clean Free checks and each row of the tree gets its
// verdict. Nothing moves until "Clear" is clicked; then the picked rows
// dissolve into particles that fly to the Trash, and the log says what
// happened. "Run it again" resets the demo.
import { reduced } from "./motion";

type Line = { html: string; row?: string };
const SCAN: Line[] = [
  { html: `<span class="m">~/Dev</span> <span class="c">›</span> 6 projects found` },
  { html: `<span class="c">shop-web</span> · Next.js · last commit 2 hours ago` },
  { html: `  <span class="y">src/</span> and <span class="y">.git/</span> are your code and history. Never candidates.`, row: "git" },
  { html: `<span class="c">›</span> git status  <span class="m">→ 6 untracked files</span>`, row: "untracked" },
  { html: `  Shown so you know. Left alone.`, row: "pkg" },
  { html: `<span class="c">›</span> git ls-files -- .next  <span class="m">→ nothing tracked</span>`, row: "next" },
  { html: `  <span class="g">.next/</span> build output · 320 MB · safe`, },
  { html: `<span class="c">›</span> git ls-files -- node_modules  <span class="m">→ nothing tracked</span>`, row: "nm" },
  { html: `  <span class="g">node_modules/</span> packages · 1.7 GB · review`, },
  { html: `<span class="m">Waiting for you.</span> <span class="cur"></span>` },
];
const SIZES: Record<string, number> = { next: 0.32, nm: 1.7 };

export function mountDev() {
  const root = document.querySelector<HTMLElement>("[data-dev]")!;
  const ws = root.querySelector<HTMLElement>("[data-ws]")!;
  const term = root.querySelector<HTMLElement>("[data-term]")!;
  const rows = new Map([...root.querySelectorAll<HTMLElement>("[data-row]")].map((r) => [r.dataset.row!, r]));
  const review = root.querySelector<HTMLElement>("[data-review]")!;
  const picks = [...root.querySelectorAll<HTMLInputElement>("[data-pick]")];
  const go = root.querySelector<HTMLButtonElement>("[data-go]")!;
  const goLabel = root.querySelector<HTMLElement>("[data-go-label]")!;
  const note = root.querySelector<HTMLElement>("[data-review-note]")!;
  const fx = root.querySelector<HTMLCanvasElement>("[data-fx]")!;
  const trash = root.querySelector<HTMLElement>("[data-ws-trash]")!;
  const ctx = fx.getContext("2d")!;

  let state: "idle" | "scanning" | "ready" | "done" = "idle";
  const wait = (ms: number) => new Promise((r) => setTimeout(r, reduced.matches ? 0 : ms));

  async function scan() {
    state = "scanning";
    review.classList.add("waiting");
    picks.forEach((p) => (p.checked = true));
    sync();
    term.innerHTML = "";
    for (const r of rows.values()) r.classList.remove("checked", "lit", "gone");
    review.classList.remove("done");
    note.textContent = "Nothing moves until you click.";
    for (const line of SCAN) {
      const div = document.createElement("div");
      term.append(div);
      // Type plain text, then swap in the coloured version.
      const plain = line.html.replace(/<[^>]+>/g, "");
      if (!reduced.matches && !line.html.includes("cur")) {
        for (let i = 1; i <= plain.length; i += 3) {
          div.textContent = plain.slice(0, i);
          await wait(12);
        }
      }
      div.innerHTML = line.html;
      if (line.row) {
        const r = rows.get(line.row);
        r?.classList.add("checked", "lit");
        if (line.row === "git") rows.get("src")?.classList.add("checked");
        setTimeout(() => r?.classList.remove("lit"), 900);
      }
      await wait(line.row ? 260 : 160);
    }
    state = "ready";
    review.classList.remove("waiting");
    sync();
  }

  function sync() {
    const gb = picks.filter((p) => p.checked).reduce((n, p) => n + SIZES[p.dataset.pick!], 0);
    goLabel.textContent = gb ? `Clear ${gb >= 1 ? gb.toFixed(1) + " GB" : Math.round(gb * 1000) + " MB"}` : "Pick something";
    go.disabled = !gb || state !== "ready";
    picks.forEach((p) => rows.get(p.dataset.pick!)?.classList.toggle("lit", p.checked && state === "ready"));
  }
  picks.forEach((p) => p.addEventListener("change", sync));

  go.addEventListener("click", async () => {
    if (state === "done") return void scan();
    if (state !== "ready") return;
    const chosen = picks.filter((p) => p.checked).map((p) => p.dataset.pick!);
    if (!chosen.length) return;
    state = "done";
    go.disabled = true;
    term.querySelector(".cur")?.parentElement?.remove();
    for (const id of chosen) {
      const r = rows.get(id)!;
      burst(r);
      await wait(120);
      r.classList.add("gone");
      const line = document.createElement("div");
      line.innerHTML = id === "next"
        ? `<span class="g">✓</span> .next/ cleared · 320 MB · <span class="m">next build re-creates it</span>`
        : `<span class="g">✓</span> node_modules/ moved to the Trash · 1.7 GB`;
      term.append(line);
      await wait(380);
    }
    const total = chosen.reduce((n, id) => n + SIZES[id], 0);
    const end = document.createElement("div");
    end.innerHTML = `<span class="m">Written to "What Clean Free did".</span> ${total.toFixed(1)} GB freed.`;
    term.append(end);
    review.classList.add("done");
    note.textContent = "Done. src/, .git/ and your untracked files are as they were.";
    goLabel.textContent = "Run it again";
    go.disabled = false;
  });

  // ---------------------------------------------------------------- particles
  type P = { x: number; y: number; vx: number; vy: number; t: number; life: number; c: string; tx: number; ty: number };
  let parts: P[] = [];
  let raf = 0;
  function burst(row: HTMLElement) {
    if (reduced.matches) return;
    const wr = ws.getBoundingClientRect();
    const rr = row.getBoundingClientRect();
    const tr = trash.getBoundingClientRect();
    const tx = tr.left - wr.left + tr.width / 2, ty = tr.top - wr.top + 8;
    for (let i = 0; i < 70; i++) {
      parts.push({
        x: rr.left - wr.left + Math.random() * rr.width,
        y: rr.top - wr.top + Math.random() * rr.height,
        vx: (Math.random() - 0.5) * 2.4, vy: -Math.random() * 2.2,
        t: -Math.random() * 0.25, life: 0.9 + Math.random() * 0.5,
        c: Math.random() < 0.5 ? "#7fd8ff" : Math.random() < 0.5 ? "#c9b8ff" : "#ffffff", tx, ty,
      });
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  let lastT = 0;
  function tick(now: number) {
    const dt = lastT ? Math.min(0.033, (now - lastT) / 1000) : 0.016;
    lastT = now;
    const b = ws.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    if (fx.width !== Math.round(b.width * dpr)) { fx.width = Math.round(b.width * dpr); fx.height = Math.round(b.height * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, b.width, b.height);
    let arrived = false;
    parts = parts.filter((p) => {
      p.t += dt;
      if (p.t < 0) return true;
      const k = Math.min(1, p.t / p.life);
      // First a little scatter, then pulled to the Trash.
      p.x += p.vx * (1 - k) * 2;
      p.y += p.vy * (1 - k) * 2;
      const pull = k * k * 0.22;
      p.x += (p.tx - p.x) * pull;
      p.y += (p.ty - p.y) * pull;
      ctx.globalAlpha = Math.sin(k * Math.PI) * 0.95;
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.6 * (1 - k * 0.6), 0, Math.PI * 2); ctx.fill();
      if (k >= 1) arrived = true;
      return k < 1;
    });
    if (arrived) {
      trash.classList.add("bump");
      setTimeout(() => trash.classList.remove("bump"), 180);
    }
    if (parts.length) raf = requestAnimationFrame(tick);
    else { raf = 0; lastT = 0; ctx.clearRect(0, 0, b.width, b.height); }
  }

  // ---------------------------------------------------------------- tabs
  const tabs = [...root.querySelectorAll<HTMLButtonElement>("[data-tab]")];
  const panes = [...root.querySelectorAll<HTMLElement>("[data-pane]")];
  const pick = (t: HTMLButtonElement) => {
    tabs.forEach((x) => {
      const on = x === t;
      x.setAttribute("aria-selected", String(on));
      x.tabIndex = on ? 0 : -1;
    });
    panes.forEach((p) => (p.hidden = p.dataset.pane !== t.dataset.tab));
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => pick(t));
    t.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
      pick(n);
      n.focus();
    });
  });
  const toolTerm = root.querySelector<HTMLElement>("[data-tool-term]")!;
  root.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach((b, _, all) =>
    b.addEventListener("click", () => {
      all.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      const cmd = b.dataset.tool!;
      const isCmd = /^(xcrun|docker)/.test(cmd);
      toolTerm.innerHTML = isCmd
        ? `<span class="c">$</span> ${cmd}\n<span class="m">Runs only after you click Clean, and you see this line first.</span>`
        : `<span class="${b.dataset.kind === "never" ? "y" : "g"}">${b.dataset.kind === "never" ? "Never" : "Safe"}</span>  ${cmd}`;
    }),
  );

  // Start the scan once the workspace is mostly in view.
  const io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting && state === "idle") {
      io.disconnect();
      scan();
    }
  }, { threshold: 0.45 });
  io.observe(ws);
  sync();
}
