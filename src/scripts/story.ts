// Act one, "The reveal": a scroll-scrubbed canvas scene. Scrolling back
// plays it backward.
//
//   0.00–0.18  clutter: dark glass file cards and a haze of tiny files, unlit
//   0.18–0.38  reveal: a beam sweeps across; cards light up with their colour, icon, name and size
//   0.38–0.60  sort: cards morph into slices of one glass storage bar; the haze
//              pours in as grains that fill each category's "everything else" slice
//   0.60–0.78  ask: what's safe to lose glows mint; a dialog asks; a click on Clear
//   0.78–0.96  vanish: only those slices dissolve into the Trash, the bar closes up, free space grows
//
// Wide screens get a horizontal bar, narrow ones a vertical one. Under
// "Reduce motion" it's one still picture: sorted, with the picks marked.
import { clamp, easeInOut, easeOut, lerp, reduced, scrub, seg } from "./motion";
import { layers, free, clearable, fmt, TOTAL } from "../lib/demo-mac";

type Card = {
  name: string; gb: number; cat: number; clear: boolean; lock: boolean; glyph: string;
  // clutter
  cx: number; cy: number; cw: number; ch: number; cr: number; z: number;
  // slice along the bar's main axis, before (m0) and after (m1) clearing
  m0: number; m1: number; len: number;
  delay: number; shade: number;
  parts: { ox: number; oy: number; bend: number; d: number; r: number }[];
};
type Grain = { cat: number; x: number; y: number; u: number; v: number; r: number; delay: number; tw: number };
type Rest = { cat: number; gb: number; m0: number; m1: number; len: number; label: string };

// [name, GB, category, glyph, clear?, never?]
const NAMED: [string, number, string, string, boolean?, boolean?][] = [
  ["System", 38, "macOS", "OS", false, true],
  ["Xcode.app", 12.4, "Apps", "APP"], ["Final Cut Pro.app", 6.2, "Apps", "APP"], ["Logic Pro.app", 4.8, "Apps", "APP"],
  ["Pixel Studio.app", 2.9, "Apps", "APP"], ["Notebook Pro.app", 1.1, "Apps", "APP"],
  ["Photos Library", 84, "Photos & media", "LIB"], ["Movies", 18.5, "Photos & media", "MOV"], ["Music", 9.2, "Photos & media", "AUD"],
  ["Projects", 31, "Documents", "DIR"], ["Desktop", 22, "Documents", "DIR"], ["ubuntu-24.04.iso", 6.1, "Documents", "ISO"],
  ["Xcode_16.dmg", 4.1, "Documents", "DMG"], ["photos-backup.zip", 2.6, "Documents", "ZIP"], ["Screen Recording.mov", 1.3, "Documents", "MOV"],
  ["Rust target · engine", 9.9, "Developer", "BLD", true], ["Gradle caches", 9.6, "Developer", "PKG", true], ["npm cache", 7.1, "Developer", "PKG", true],
  ["DerivedData · MyShop", 6.4, "Developer", "BLD", true], ["3 old simulators", 4.1, "Developer", "SIM", true], ["Docker build cache", 2.9, "Developer", "BLD", true],
  ["pnpm store", 1.31, "Developer", "PKG", true], ["Next.js build", 0.32, "Developer", "BLD", true], ["uv cache", 0.17, "Developer", "PKG", true],
  ["Docker volumes", 3.3, "Developer", "VOL", false, true], ["Xcode archives", 2.3, "Developer", "ARC", false, true],
  ["Mailboxes", 14, "Mail", "EML", false, true], ["Duplicate attachments", 2.1, "Mail", "EML", true], ["Mail Downloads", 1.1, "Mail", "EML", true],
  ["App caches", 3.4, "Caches & logs", "CCH", true], ["Browser caches", 1.6, "Caches & logs", "CCH", true], ["Logs", 1.4, "Caches & logs", "LOG", true],
];
const REST_LABEL: Record<string, string> = {
  Apps: "38 more apps", "Photos & media": "Other media", Documents: "Everything else", Developer: "Projects & toolchains", "Caches & logs": "Other caches",
};

export function mountStory() {
  const section = document.querySelector<HTMLElement>("[data-story]")!;
  const canvas = section.querySelector<HTMLCanvasElement>("[data-story-canvas]")!;
  const wrap = canvas.parentElement!;
  const ask = section.querySelector<HTMLElement>("[data-ask]")!;
  const ok = section.querySelector<HTMLElement>("[data-ask-ok]")!;
  const cursor = section.querySelector<SVGElement>("[data-cursor]")!;
  const beats = [...section.querySelectorAll<HTMLElement>("[data-beat]")];
  const freeEl = section.querySelector<HTMLElement>("[data-free]")!;
  const ctx = canvas.getContext("2d")!;
  const rnd = mulberry(11);

  // ---------------------------------------------------------------- model
  const catIdx = (label: string) => layers.findIndex((l) => l.label === label);
  const cards: Card[] = NAMED.map(([name, gb, cat, glyph, clear, lock]) => ({
    name, gb, cat: catIdx(cat), clear: !!clear, lock: !!lock, glyph,
    cx: 0, cy: 0, cw: 0, ch: 0, cr: 0, z: 1, m0: 0, m1: 0, len: 0,
    delay: rnd(), shade: (rnd() - 0.5) * 0.14,
    parts: Array.from({ length: clear ? 22 : 0 }, () => ({ ox: rnd(), oy: rnd(), bend: (rnd() - 0.5) * 2, d: rnd() * 0.35, r: 0.8 + rnd() * 1.8 })),
  }));
  const rests: Rest[] = layers
    .map((l, ci) => ({ cat: ci, gb: l.gb - cards.filter((c) => c.cat === ci).reduce((n, c) => n + c.gb, 0), m0: 0, m1: 0, len: 0, label: REST_LABEL[l.label] ?? "Other" }))
    .filter((r) => r.gb > 0.05);
  const grains: Grain[] = [];
  const restGb = rests.reduce((n, r) => n + r.gb, 0);
  const G = innerWidth < 700 ? 260 : 460;
  for (const r of rests) {
    const n = Math.max(10, Math.round((r.gb / restGb) * G));
    for (let i = 0; i < n; i++) grains.push({ cat: r.cat, x: 0, y: 0, u: rnd(), v: rnd(), r: 0.6 + rnd() * 1.5, delay: rnd(), tw: rnd() * 6 });
  }

  // ---------------------------------------------------------------- layout
  let W = 0, H = 0, dpr = 1, vertical = false;
  let bar = { x: 0, y: 0, L: 0, T: 0 };
  let scale = 1;
  const segs: { start0: number; end0: number; start1: number; end1: number; clear0: number }[] = [];
  const labelRow: number[] = [];
  const trash = { x: 0, y: 0 };
  const GAP = 3;

  const layout = () => {
    const r = wrap.getBoundingClientRect();
    W = r.width; H = r.height;
    dpr = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    vertical = W < 600;
    if (vertical) {
      const T = Math.min(112, W * 0.3);
      bar = { x: W * 0.1, y: H * 0.05, L: H * 0.8, T };
      trash.x = W - 34; trash.y = H * 0.9;
    } else {
      const T = clamp(H * 0.14, 58, 104);
      bar = { x: W * 0.03, y: H * 0.6 - T / 2, L: W * 0.94, T };
      trash.x = bar.x + bar.L - 26; trash.y = bar.y + bar.T + 74;
    }
    scale = (bar.L - GAP * layers.length) / TOTAL;
    // Slices: kept files, then "everything else", then what's safe to clear.
    let a = 0, b = 0;
    segs.length = 0;
    layers.forEach((_, ci) => {
      const mine = cards.filter((c) => c.cat === ci);
      const kept = mine.filter((c) => !c.clear).sort((x, y) => y.gb - x.gb);
      const gone = mine.filter((c) => c.clear).sort((x, y) => y.gb - x.gb);
      const rest = rests.find((x) => x.cat === ci);
      const s0 = a, s1 = b;
      for (const it of [...kept, ...(rest ? [rest] : []), ...gone] as (Card | Rest)[]) {
        it.len = it.gb * scale;
        it.m0 = a; a += it.len;
        it.m1 = b;
        if (!("clear" in it && it.clear)) b += it.len;
      }
      segs.push({ start0: s0, end0: a, start1: s1, end1: b, clear0: gone.length ? gone[0].m0 : -1 });
      a += GAP; b += GAP;
    });
    // Category labels: rows so they never overlap.
    ctx.font = "600 13px -apple-system, BlinkMacSystemFont, sans-serif";
    const rowsEnd: number[] = [];
    labelRow.length = 0;
    const freeMid0 = (segs[segs.length - 1].end0 + bar.L) / 2;
    [...segs.map((s) => (s.start0 + s.end0) / 2), freeMid0].forEach((mid, ci) => {
      const w = Math.max(ctx.measureText(ci < layers.length ? layers[ci].label : "Free").width, 52) + 18;
      let row = 0;
      while (rowsEnd[row] !== undefined && rowsEnd[row] > mid - w / 2) row++;
      rowsEnd[row] = mid + w / 2;
      labelRow.push(row);
    });
    // Clutter: cards in a loose cloud with depth; grains as a haze.
    const s = Math.min(W, H);
    const rl = mulberry(5);
    for (const c of cards) {
      const tier = c.gb > 15 ? 2 : c.gb > 3 ? 1 : 0;
      c.z = 0.72 + rl() * 0.42;
      c.cw = [128, 156, 188][tier] * clamp(s / 640, 0.62, 1.1) * c.z;
      c.ch = [40, 46, 54][tier] * clamp(s / 640, 0.72, 1.1) * c.z;
      const ang = rl() * Math.PI * 2, d = Math.pow(rl(), 0.75);
      c.cx = W / 2 + Math.cos(ang) * d * W * 0.4 - c.cw / 2;
      c.cy = H * 0.47 + Math.sin(ang) * d * H * 0.36 - c.ch / 2;
      c.cr = (rl() - 0.5) * 0.5;
    }
    cards.sort((x, y) => x.z - y.z);
    for (const g of grains) {
      const ang = rl() * Math.PI * 2, d = Math.sqrt(rl());
      g.x = W / 2 + Math.cos(ang) * d * W * 0.46;
      g.y = H * 0.47 + Math.sin(ang) * d * H * 0.42;
    }
  };

  /** A rect along the bar for main-axis [m, m + len]. */
  const sliceRect = (m: number, len: number) =>
    vertical
      ? { x: bar.x, y: bar.y + bar.L - m - len, w: bar.T, h: len }
      : { x: bar.x + m, y: bar.y, w: len, h: bar.T };

  // ---------------------------------------------------------------- draw
  const draw = (p: number) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const now = performance.now() / 1000;
    const reveal = seg(p, 0.16, 0.38);
    const sweep = lerp(-0.3 * W, 1.3 * W, easeInOut(reveal));
    const sorted = seg(p, 0.46, 0.6);
    const askK = seg(p, 0.6, 0.68);
    const vanish = seg(p, 0.79, 0.95);
    const settle = easeInOut(seg(vanish, 0.3, 0.92));
    const lit = (x: number) => (reduced.matches ? 1 : clamp((sweep - x) / (W * 0.14)));
    const main = (m0: number, m1: number) => lerp(m0, m1, settle);
    // While it asks (and until things settle), what stays steps back a little.
    const dimOthers = 1 - 0.5 * askK * (1 - settle);
    const radius = bar.T * 0.28;
    const capsule = () => (vertical ? rr(ctx, bar.x, bar.y, bar.T, bar.L, radius) : rr(ctx, bar.x, bar.y, bar.L, bar.T, radius));

    // Beam of light.
    if (reveal > 0 && reveal < 1) {
      const fade = Math.sin(reveal * Math.PI);
      const g = ctx.createLinearGradient(sweep - W * 0.3, 0, sweep + W * 0.12, 0);
      g.addColorStop(0, "rgba(200,170,255,0)");
      g.addColorStop(0.7, `rgba(200,170,255,${0.08 * fade})`);
      g.addColorStop(0.82, `rgba(240,232,255,${0.11 * fade})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // The bar's housing, fading in as things sort.
    if (sorted > 0) {
      ctx.save();
      ctx.globalAlpha = sorted;
      const w = vertical ? bar.T : bar.L, h = vertical ? bar.L : bar.T;
      rr(ctx, bar.x - 7, bar.y - 7, w + 14, h + 14, radius + 7);
      ctx.fillStyle = "rgba(255,255,255,0.035)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    // Free space at the end of the bar (grows as things vanish).
    const lastEnd = main(segs[segs.length - 1].end0, segs[segs.length - 1].end1);
    if (sorted > 0) {
      ctx.save();
      capsule(); ctx.clip();
      const fr = sliceRect(lastEnd + GAP, bar.L - lastEnd - GAP);
      ctx.beginPath(); ctx.rect(fr.x, fr.y, fr.w, fr.h); ctx.clip();
      ctx.globalAlpha = sorted;
      ctx.fillStyle = `rgba(159,245,208,${0.03 + vanish * 0.05})`;
      ctx.fillRect(fr.x, fr.y, fr.w, fr.h);
      // Fine diagonal hatching marks empty space.
      ctx.strokeStyle = `rgba(159,245,208,${0.1 + vanish * 0.12})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const span = fr.w + fr.h;
      for (let k = -span; k < span; k += 9) { ctx.moveTo(fr.x + k, fr.y + fr.h); ctx.lineTo(fr.x + k + fr.h, fr.y); }
      ctx.stroke();
      ctx.restore();
    }

    // "Everything else" slices fill in as their grains arrive.
    if (sorted > 0) {
      ctx.save();
      capsule(); ctx.clip();
      for (const r of rests) {
        const rc = sliceRect(main(r.m0, r.m1), r.len - gapOf(r.len));
        const col = layers[r.cat].color;
        ctx.globalAlpha = sorted * dimOthers;
        const g = vertical ? ctx.createLinearGradient(rc.x, 0, rc.x + rc.w, 0) : ctx.createLinearGradient(0, rc.y, 0, rc.y + rc.h);
        g.addColorStop(0, shade(col, -0.32));
        g.addColorStop(1, shade(col, -0.55));
        ctx.fillStyle = g;
        ctx.fillRect(rc.x, rc.y, rc.w, rc.h);
        const fits = vertical ? rc.h > 30 && rc.w > 70 : rc.w > 96;
        if (fits) {
          ctx.globalAlpha = sorted * 0.85;
          ctx.fillStyle = "rgba(255,255,255,0.82)";
          ctx.font = "600 11.5px -apple-system, BlinkMacSystemFont, sans-serif";
          ctx.textAlign = "left";
          ctx.fillText(clip(ctx, r.label, rc.w - 18), rc.x + 9, vertical ? rc.y + rc.h / 2 - 1 : rc.y + 20);
          ctx.fillStyle = "rgba(255,255,255,0.55)";
          ctx.font = "500 11px -apple-system, BlinkMacSystemFont, sans-serif";
          ctx.fillText(`${fmt(r.gb)} GB`, rc.x + 9, vertical ? rc.y + rc.h / 2 + 12 : rc.y + 35);
        }
      }
      ctx.restore();
    }

    // Grains: a haze in the dark, then sand in their slice.
    for (const g of grains) {
      const r = rests.find((x) => x.cat === g.cat)!;
      const k = easeInOut(seg(p, 0.4 + g.delay * 0.12, 0.54 + g.delay * 0.12));
      const rc = sliceRect(main(r.m0, r.m1), r.len - gapOf(r.len));
      const tx = rc.x + 3 + g.u * Math.max(0, rc.w - 6), ty = rc.y + 3 + g.v * Math.max(0, rc.h - 6);
      const mx = (g.x + tx) / 2, my = Math.min(g.y, ty) - 40 - g.delay * 60;
      const x = qb(g.x, mx, tx, k), y = qb(g.y, my, ty, k);
      const l = lit(g.x);
      const tw = reduced.matches ? 1 : 0.6 + 0.4 * Math.sin(now * 1.6 + g.tw);
      ctx.globalAlpha = lerp(0.18, 0.8, l) * (k > 0.98 ? 0.45 + 0.25 * tw : tw);
      ctx.fillStyle = l > 0.05 ? mix("#8a84a8", mix(layers[g.cat].color, "#ffffff", 0.25 * k), l) : "#6e6888";
      ctx.beginPath(); ctx.arc(x, y, g.r * (1 - k * 0.35), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Trash, once there's something to ask about.
    const trashK = Math.max(askK, vanish > 0 ? 1 : 0);
    if (trashK > 0) drawTrash(ctx, trash.x, trash.y, trashK, vanish);

    // Cards → slices.
    for (const c of cards) {
      const col = layers[c.cat].color;
      const l = lit(c.cx);
      const k = easeInOut(seg(p, 0.38 + c.delay * 0.1, 0.52 + c.delay * 0.1));
      const sr = sliceRect(main(c.m0, c.m1), Math.max(1, c.len - gapOf(c.len)));
      const x = lerp(c.cx, sr.x, k), y = lerp(c.cy, sr.y, k);
      const w = lerp(c.cw, sr.w, k), h = lerp(c.ch, sr.h, k);
      const rot = lerp(c.cr, 0, k);
      let alpha = lerp(0.3 + c.z * 0.2, 1, l) * (c.clear ? 1 : lerp(1, dimOthers, k));
      let gone = 0;
      if (c.clear && vanish > 0) {
        gone = clamp((vanish - c.delay * 0.35) / 0.3);
        alpha *= 1 - gone;
      }
      if (alpha > 0.01) {
        ctx.save();
        if (k > 0.96) { capsule(); ctx.clip(); }
        ctx.translate(x + w / 2, y + h / 2);
        ctx.rotate(rot);
        ctx.globalAlpha = alpha;
        const rad = lerp(12 * c.z, 0, k);
        // Glass card → solid slice of colour.
        const glass = mix("#1a1530", shade(col, -0.55), l * 0.35);
        const solid = shade(col, c.shade);
        const grd = vertical && k > 0.5 ? ctx.createLinearGradient(-w / 2, 0, w / 2, 0) : ctx.createLinearGradient(0, -h / 2, 0, h / 2);
        grd.addColorStop(0, mix(glass, mix(solid, "#ffffff", 0.1), k));
        grd.addColorStop(1, mix(glass, shade(solid, -0.14), k));
        ctx.fillStyle = grd;
        if (l > 0.3 && k < 0.6 && !reduced.matches) {
          ctx.shadowColor = hexA(col, 0.55);
          ctx.shadowBlur = 24 * l * (1 - k) * c.z;
        }
        rr(ctx, -w / 2, -h / 2, w, h, rad);
        ctx.fill();
        ctx.shadowBlur = 0;
        // Rim: faint when unlit, the category colour when lit.
        if (k < 0.9) {
          ctx.lineWidth = 1;
          ctx.strokeStyle = l > 0.02 ? hexA(col, 0.25 + 0.45 * l * (1 - k)) : "rgba(255,255,255,0.09)";
          ctx.stroke();
          // A bright top edge, like the app's glass.
          ctx.strokeStyle = `rgba(255,255,255,${0.1 + 0.15 * l})`;
          ctx.beginPath(); ctx.moveTo(-w / 2 + rad, -h / 2 + 0.5); ctx.lineTo(w / 2 - rad, -h / 2 + 0.5); ctx.stroke();
        }
        // Card content: icon tile, name, size.
        const ck = 1 - clamp(k * 2.4);
        if (ck > 0.02) {
          ctx.globalAlpha = alpha * ck * lerp(0.45, 1, l);
          const ic = h * 0.62;
          const ix = -w / 2 + h * 0.19, iy = -ic / 2;
          const ig = ctx.createLinearGradient(0, iy, 0, iy + ic);
          ig.addColorStop(0, mix("#4a4466", mix(col, "#ffffff", 0.3), l));
          ig.addColorStop(1, mix("#2e2944", shade(col, -0.15), l));
          ctx.fillStyle = ig;
          rr(ctx, ix, iy, ic, ic, ic * 0.26);
          ctx.fill();
          ctx.fillStyle = l > 0.3 ? "rgba(20,12,38,0.85)" : "rgba(255,255,255,0.35)";
          ctx.font = `700 ${Math.max(7, ic * 0.27)}px ui-monospace, "SF Mono", Menlo, monospace`;
          ctx.textAlign = "center";
          ctx.fillText(c.glyph, ix + ic / 2, iy + ic * 0.6);
          ctx.globalAlpha = alpha * ck * l;
          ctx.textAlign = "left";
          const tx = ix + ic + h * 0.22;
          ctx.fillStyle = "rgba(255,255,255,0.94)";
          ctx.font = `600 ${Math.max(9, h * 0.27)}px -apple-system, BlinkMacSystemFont, sans-serif`;
          ctx.fillText(clip(ctx, c.name, w / 2 - tx - 8), tx, -1);
          ctx.fillStyle = c.lock ? "rgba(201,184,255,0.8)" : "rgba(255,255,255,0.55)";
          ctx.font = `500 ${Math.max(8.5, h * 0.23)}px -apple-system, BlinkMacSystemFont, sans-serif`;
          ctx.fillText(clip(ctx, `${fmt(c.gb)} GB${c.lock ? " · never touched" : ""}`, w / 2 - tx - 8), tx, h * 0.3);
        }
        // Slice content once it's in the bar: name and size, if it fits.
        const sk = clamp((k - 0.8) / 0.2) * sorted;
        if (sk > 0.02) {
          ctx.globalAlpha = alpha * sk;
          ctx.textAlign = "left";
          const fits = vertical ? h > 30 && w > 70 : w > 96;
          if (fits) {
            ctx.fillStyle = "rgba(10,6,22,0.85)";
            ctx.font = "650 11.5px -apple-system, BlinkMacSystemFont, sans-serif";
            ctx.fillText(clip(ctx, c.name, w - 18 - (c.lock ? 14 : 0)), -w / 2 + 9, vertical ? -1 : -h / 2 + 20);
            ctx.fillStyle = "rgba(10,6,22,0.6)";
            ctx.font = "550 11px -apple-system, BlinkMacSystemFont, sans-serif";
            ctx.fillText(`${fmt(c.gb)} GB`, -w / 2 + 9, vertical ? 12 : -h / 2 + 35);
          }
          if (c.lock && (vertical ? h > 18 : w > 24)) {
            ctx.globalAlpha = alpha * sk * 0.7;
            lockIcon(ctx, w / 2 - 14, vertical ? 0 : h / 2 - 14);
          }
        }
        // Picked for clearing: mint glow while it asks.
        if (c.clear && askK > 0 && gone === 0) {
          const pulse = reduced.matches ? 1 : 0.65 + 0.35 * Math.sin(now * 2.6 + c.delay * 6);
          ctx.globalAlpha = askK;
          ctx.fillStyle = `rgba(159,245,208,${0.18 * pulse})`;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.strokeStyle = `rgba(159,245,208,${0.9 * pulse})`;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(-w / 2 + 0.75, -h / 2 + 0.75, w - 1.5, h - 1.5);
        }
        ctx.restore();
      }
      // Particles to the Trash.
      if (c.clear && vanish > 0) {
        for (const pt of c.parts) {
          const t = clamp((vanish - c.delay * 0.35 - pt.d * 0.4) / 0.45);
          if (t <= 0 || t >= 1) continue;
          const sx = x + pt.ox * w, sy = y + pt.oy * h;
          const e = easeInOut(t);
          const mx = (sx + trash.x) / 2 + pt.bend * 70, my = Math.min(sy, trash.y) - 70 - Math.abs(pt.bend) * 40;
          ctx.globalAlpha = Math.sin(t * Math.PI) * 0.95;
          ctx.fillStyle = mix(mix(col, "#9ff5d0", 0.5), "#ffffff", t * 0.6);
          ctx.beginPath(); ctx.arc(qb(sx, mx, trash.x, e), qb(sy, my, trash.y + 6, e), pt.r * (1 - t * 0.5), 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }

    // Glass over the whole bar, labels, and the closing shimmer.
    if (sorted > 0) {
      ctx.save();
      ctx.globalAlpha = sorted;
      capsule();
      const sheen = vertical ? ctx.createLinearGradient(bar.x, 0, bar.x + bar.T, 0) : ctx.createLinearGradient(0, bar.y, 0, bar.y + bar.T);
      sheen.addColorStop(0, "rgba(255,255,255,0.3)");
      sheen.addColorStop(0.16, "rgba(255,255,255,0.07)");
      sheen.addColorStop(0.55, "rgba(255,255,255,0)");
      sheen.addColorStop(1, "rgba(0,0,0,0.22)");
      ctx.fillStyle = sheen;
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1;
      ctx.stroke();
      const sh = seg(p, 0.93, 1);
      if (sh > 0 && sh < 1 && !reduced.matches) {
        ctx.clip();
        const at = lerp(-0.2, 1.2, easeOut(sh)) * bar.L;
        const g = vertical
          ? ctx.createLinearGradient(0, bar.y + bar.L - at - 90, 0, bar.y + bar.L - at + 90)
          : ctx.createLinearGradient(bar.x + at - 90, 0, bar.x + at + 90, 0);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.5, "rgba(255,255,255,0.32)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(bar.x - 10, bar.y - 10, (vertical ? bar.T : bar.L) + 20, (vertical ? bar.L : bar.T) + 20);
      }
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = sorted;
      const placed: number[] = [];
      layers.forEach((l, ci) => {
        const s = segs[ci];
        const mid = (main(s.start0, s.start1) + main(s.end0, s.end1)) / 2;
        const left = l.gb - ("clear" in l ? l.clear : 0) * easeOut(vanish);
        if (vertical) {
          const at = bar.y + bar.L - mid;
          let ly = at;
          for (const q of placed) if (ly > q - 38) ly = q - 38; // labels go up the bar, keep them apart
          placed.push(ly);
          const lx = bar.x + bar.T + 34;
          leader(ctx, bar.x + bar.T + 6, at, lx - 6, ly - 4, l.color);
          label(ctx, lx, ly - 4, l.label, `${fmt(left)} GB`, "left");
        } else {
          const ly = bar.y - 28 - labelRow[ci] * 40;
          const mx = bar.x + mid;
          leader(ctx, mx, bar.y - 9, mx, ly + 10, l.color);
          label(ctx, mx, ly - 8, l.label, `${fmt(left)} GB`, "center");
        }
      });
      // Free space.
      const fm = lastEnd + (bar.L - lastEnd) / 2;
      const freeNow = free + clearable * easeOut(vanish);
      ctx.fillStyle = "#9ff5d0";
      if (vertical) {
        const ly = Math.min(bar.y + bar.L - fm, (placed[placed.length - 1] ?? H) - 38) - 4;
        label(ctx, bar.x + bar.T + 34, ly, "Free", `${fmt(freeNow)} GB`, "left", "#9ff5d0");
      } else {
        const ly = bar.y - 28 - labelRow[layers.length] * 40;
        leader(ctx, bar.x + fm, bar.y - 9, bar.x + fm, ly + 10, "#9ff5d0");
        label(ctx, bar.x + fm, ly - 8, "Free", `${fmt(freeNow)} GB`, "center", "#9ff5d0");
      }
      // Brackets under each category's clearable part, while it asks.
      if (askK > 0) {
        ctx.save();
        ctx.globalAlpha = askK * (1 - clamp(vanish * 3));
        ctx.strokeStyle = "#9ff5d0";
        ctx.lineWidth = 1.5;
        segs.forEach((s) => {
          if (s.clear0 < 0) return;
          const a0 = s.clear0, a1 = s.end0;
          ctx.beginPath();
          if (vertical) {
            const x = bar.x - 8, y0 = bar.y + bar.L - a0, y1 = bar.y + bar.L - a1;
            ctx.moveTo(x + 4, y0); ctx.lineTo(x, y0); ctx.lineTo(x, y1); ctx.lineTo(x + 4, y1);
          } else {
            const y = bar.y + bar.T + 9;
            ctx.moveTo(bar.x + a0, y - 4); ctx.lineTo(bar.x + a0, y); ctx.lineTo(bar.x + a1, y); ctx.lineTo(bar.x + a1, y - 4);
          }
          ctx.stroke();
        });
        ctx.restore();
      }
      // What's safe to clear, while it asks.
      if (askK > 0 && vanish < 1) {
        ctx.globalAlpha = askK * (1 - vanish);
        ctx.fillStyle = "#9ff5d0";
        ctx.font = "600 12.5px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.textAlign = "left";
        const tx = vertical ? bar.x : bar.x, ty = vertical ? bar.y + bar.L + 30 : bar.y + bar.T + 36;
        rr(ctx, tx, ty - 10, 10, 10, 2);
        ctx.fill();
        ctx.fillText(`Safe to clear · ${fmt(clearable)} GB`, tx + 16, ty);
      }
      ctx.restore();
    }

    // DOM: dialog, cursor, beats, counter.
    const dlg = seg(p, 0.62, 0.67) * (1 - seg(p, 0.77, 0.8));
    ask.style.opacity = String(dlg);
    ask.style.transform = `translate(0, ${lerp(12, 0, dlg)}px) scale(${lerp(0.96, 1, dlg)})`;
    const cur = seg(p, 0.66, 0.73);
    const press = p > 0.735 && p < 0.79;
    ok.classList.toggle("pressed", press);
    const wr = wrap.getBoundingClientRect(), or = ok.getBoundingClientRect();
    const tx = or.left - wr.left + or.width * 0.55, ty = or.top - wr.top + or.height * 0.6;
    const e = easeInOut(cur);
    cursor.style.opacity = String(seg(p, 0.65, 0.67) * (1 - seg(p, 0.77, 0.79)));
    cursor.style.transform = `translate(${lerp(W * 0.92, tx, e)}px, ${lerp(H * 0.8, ty, e) + (press ? 1 : 0)}px)`;
    const at = p < 0.16 ? 0 : p < 0.38 ? 1 : p < 0.6 ? 2 : p < 0.78 ? 3 : 4;
    if (!section.classList.contains("still"))
      beats.forEach((b, i) => {
        b.classList.toggle("on", i === at);
        b.classList.toggle("done", i < at);
      });
    freeEl.textContent = `${fmt(free + clearable * easeOut(vanish))} GB`;
  };

  if (reduced.matches) {
    section.classList.add("still");
    beats.forEach((b) => b.classList.add("on"));
    layout();
    draw(0.7);
    new ResizeObserver(() => { layout(); draw(0.7); }).observe(wrap);
    return;
  }
  layout();
  let last = 0;
  new ResizeObserver(() => { layout(); draw(last); }).observe(wrap);
  scrub(section, (p) => { last = p; draw(p); }, 0.12);
  // Keep the grains twinkling and the "ask" glow breathing while on screen.
  let on = false;
  new IntersectionObserver(([en]) => (on = en.isIntersecting)).observe(section);
  const idle = () => {
    if (on) draw(last);
    requestAnimationFrame(idle);
  };
  requestAnimationFrame(idle);
}

// ---------------------------------------------------------------- helpers
/** No gap between slices too thin to show one. */
const gapOf = (len: number) => (len > 9 ? 1.5 : 0);
function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
const qb = (a: number, b: number, c: number, t: number) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;
function rgb(c: string): number[] {
  if (c.startsWith("rgb")) return c.match(/[\d.]+/g)!.slice(0, 3).map(Number);
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a: string, b: string, t: number) {
  const A = rgb(a), B = rgb(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * clamp(t))).join(",")})`;
}
function hexA(c: string, a: number) { const [r, g, b] = rgb(c); return `rgba(${r},${g},${b},${a})`; }
function shade(c: string, k: number) { return mix(c, k < 0 ? "#000000" : "#ffffff", Math.abs(k)); }
function clip(c: CanvasRenderingContext2D, s: string, w: number) {
  if (w <= 10) return "";
  if (c.measureText(s).width <= w) return s;
  while (s.length > 1 && c.measureText(s + "…").width > w) s = s.slice(0, -1);
  return s.length > 1 ? s + "…" : "";
}
function leader(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, col: string) {
  c.strokeStyle = hexA(col, 0.5);
  c.lineWidth = 1;
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  c.fillStyle = col;
  c.beginPath(); c.arc(x0, y0, 2.2, 0, Math.PI * 2); c.fill();
}
function label(c: CanvasRenderingContext2D, x: number, y: number, name: string, value: string, align: CanvasTextAlign, valueColor = "rgba(255,255,255,0.55)") {
  c.textAlign = align;
  c.fillStyle = "rgba(255,255,255,0.94)";
  c.font = "600 13px -apple-system, BlinkMacSystemFont, sans-serif";
  c.fillText(name, x, y);
  c.fillStyle = valueColor;
  c.font = "500 12px -apple-system, BlinkMacSystemFont, sans-serif";
  c.fillText(value, x, y + 16);
}
function mulberry(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function lockIcon(c: CanvasRenderingContext2D, x: number, y: number) {
  c.strokeStyle = "rgba(10,6,22,0.8)"; c.lineWidth = 1.4;
  c.beginPath(); c.arc(x, y - 3, 3.2, Math.PI, 0); c.stroke();
  c.fillStyle = "rgba(10,6,22,0.8)"; c.fillRect(x - 4.5, y - 3, 9, 7);
}
function drawTrash(c: CanvasRenderingContext2D, x: number, y: number, k: number, v: number) {
  const bump = v > 0.1 && v < 0.95 ? Math.sin(v * 60) * 1.2 : 0;
  c.save();
  c.globalAlpha = k;
  c.translate(x, y + (1 - k) * 10 + bump);
  const g = c.createRadialGradient(0, 4, 2, 0, 4, 42);
  g.addColorStop(0, `rgba(159,245,208,${0.22 + v * 0.35})`);
  g.addColorStop(1, "rgba(159,245,208,0)");
  c.fillStyle = g; c.beginPath(); c.arc(0, 4, 42, 0, Math.PI * 2); c.fill();
  c.fillStyle = "rgba(255,255,255,0.1)"; c.strokeStyle = "rgba(255,255,255,0.6)"; c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(-13, -8); c.lineTo(-10, 18); c.lineTo(10, 18); c.lineTo(13, -8); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.roundRect(-16, -13, 32, 5, 2); c.stroke();
  c.beginPath(); c.moveTo(-4, 0); c.lineTo(-3.5, 12); c.moveTo(4, 0); c.lineTo(3.5, 12); c.stroke();
  c.fillStyle = "rgba(255,255,255,0.6)"; c.font = "600 10.5px -apple-system, sans-serif"; c.textAlign = "center";
  c.fillText("Trash", 0, 34);
  c.restore();
}
