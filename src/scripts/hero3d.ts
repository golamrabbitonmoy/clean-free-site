// Hero centrepiece: the app icon made real. One big soap bubble holding the
// example Mac's storage as layers of glowing sand, small bubbles and dust
// drifting in the light. Cheap by design: one custom shader for every bubble
// (additive reflections and thin-film colour, no transmission pass), one
// points cloud for the sand and one for the dust. It renders only while the
// hero is on screen, and once (no motion) under "Reduce motion".
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  FrontSide,
  Group,
  Mesh,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from "three";
import { clamp, easeInOut, easeOut, lerp, reduced, whileVisible } from "./motion";
import { bubbleMaterial, pointsMaterial } from "./gl";

export type Layer = { label: string; gb: number; color: string; clear?: boolean };

/** Random point inside a unit sphere. */
function inSphere(): Vector3 {
  for (;;) {
    const v = new Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1);
    if (v.lengthSq() <= 1) return v;
  }
}

export function mountHero(canvas: HTMLCanvasElement, layers: Layer[], total: number, chips: HTMLElement[]) {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    canvas.closest(".hero")?.classList.add("no-webgl");
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.5 : 2));
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, 9);

  const tint = new Color("#b06cff");
  const rig = new Group();
  scene.add(rig);

  // ---------------------------------------------------------------- big bubble
  const R = 1.8;
  const geo = new SphereGeometry(R, 96, 64);
  const front = new Mesh(geo, bubbleMaterial(FrontSide, 1, tint));
  const back = new Mesh(geo, bubbleMaterial(BackSide, 0.28, tint));
  back.renderOrder = 1;
  front.renderOrder = 3;
  rig.add(back, front);

  // ---------------------------------------------------------------- sand
  // Each layer is as tall as its share of the disk; free space is the air on
  // top. Layers that are safe to clear glitter.
  const N = innerWidth < 700 ? 6500 : 10500;
  const used = layers.reduce((n, l) => n + l.gb, 0);
  const fill = used / total; // share of the volume that's sand
  const pos = new Float32Array(N * 3);
  const start = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const spark = new Float32Array(N);
  const pts: Vector3[] = [];
  for (let i = 0; i < N; i++) pts.push(inSphere().multiplyScalar(R * 0.9));
  // Fill from the bottom: sort by height, give the lowest `fill` share to sand.
  pts.sort((a, b) => a.y - b.y);
  const sandN = Math.round(N * fill);
  const order = [...layers]; // bottom → top as given
  const bounds: number[] = [];
  let acc = 0;
  for (const l of order) bounds.push((acc += l.gb / used));
  const c = new Color();
  for (let i = 0; i < N; i++) {
    const p = pts[i];
    const isSand = i < sandN;
    let li = 0;
    if (isSand) {
      const f = i / sandN;
      li = bounds.findIndex((b) => f <= b);
      if (li < 0) li = order.length - 1;
      c.set(order[li].color);
      // Slight variation inside a layer, like real sand.
      c.offsetHSL((Math.random() - 0.5) * 0.02, 0.05, (Math.random() - 0.5) * 0.08);
      size[i] = 34 + Math.random() * 18;
      spark[i] = order[li].clear && Math.random() < 0.22 ? Math.random() + 0.01 : 0;
      if (spark[i]) c.lerp(new Color("#ffffff"), 0.6);
      c.multiplyScalar(spark[i] ? 0.95 : 0.62);
    } else {
      // Free space: a few motes of light.
      if (Math.random() > 0.06) {
        size[i] = 0;
      } else {
        c.set("#d8c8ff").multiplyScalar(0.35);
        size[i] = 14 + Math.random() * 14;
      }
    }
    pos.set([p.x, p.y, p.z], i * 3);
    // Entrance: everything starts stirred up, then settles into layers.
    const s = inSphere().multiplyScalar(R * 0.88);
    start.set([s.x, s.y, s.z], i * 3);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const sandGeo = new BufferGeometry();
  const live = new Float32Array(start);
  sandGeo.setAttribute("position", new BufferAttribute(live, 3));
  sandGeo.setAttribute("aColor", new BufferAttribute(col, 3));
  sandGeo.setAttribute("aSize", new BufferAttribute(size, 1));
  sandGeo.setAttribute("aSpark", new BufferAttribute(spark, 1));
  const sandMat = pointsMaterial(0, 1);
  const sand = new Points(sandGeo, sandMat);
  sand.renderOrder = 2;
  rig.add(sand);

  // ---------------------------------------------------------------- small bubbles
  const smalls: { m: Group; speed: number; base: Vector3; phase: number }[] = [];
  const smallGeo = new SphereGeometry(1, 48, 32);
  const spots = [
    [-1.4, -3.3, -1.2, 0.3], [3.1, 1.9, -0.8, 0.22], [-2.6, 2.3, -2.5, 0.18], [2.7, -2.2, 0.6, 0.28],
    [-6.2, 2.6, -4.5, 0.42], [4.4, -0.2, -3.2, 0.36], [0.6, 2.9, -1.8, 0.12], [-1.1, -2.9, 0.4, 0.16],
  ];
  for (const [x, y, z, r] of spots) {
    const g = new Group();
    const f = new Mesh(smallGeo, bubbleMaterial(FrontSide, 0.95, tint));
    const b = new Mesh(smallGeo, bubbleMaterial(BackSide, 0.35, tint));
    g.add(b, f);
    g.scale.setScalar(r);
    g.position.set(x, y, z);
    scene.add(g);
    smalls.push({ m: g, speed: 0.08 + Math.random() * 0.1, base: new Vector3(x, y, z), phase: Math.random() * 10 });
  }

  // ---------------------------------------------------------------- dust
  const D = 520;
  const dpos = new Float32Array(D * 3);
  const dcol = new Float32Array(D * 3);
  const dsize = new Float32Array(D);
  const dsp = new Float32Array(D);
  for (let i = 0; i < D; i++) {
    dpos.set([(Math.random() - 0.5) * 16, (Math.random() - 0.5) * 10, -Math.random() * 8 + 1.5], i * 3);
    c.set(Math.random() < 0.5 ? "#c9a8ff" : "#ffb3e6").multiplyScalar(0.25 + Math.random() * 0.3);
    dcol.set([c.r, c.g, c.b], i * 3);
    dsize[i] = 6 + Math.random() * 14;
    dsp[i] = Math.random() < 0.3 ? Math.random() + 0.01 : 0;
  }
  const dustGeo = new BufferGeometry();
  dustGeo.setAttribute("position", new BufferAttribute(dpos, 3));
  dustGeo.setAttribute("aColor", new BufferAttribute(dcol, 3));
  dustGeo.setAttribute("aSize", new BufferAttribute(dsize, 1));
  dustGeo.setAttribute("aSpark", new BufferAttribute(dsp, 1));
  const dustMat = pointsMaterial(1);
  const dust = new Points(dustGeo, dustMat);
  scene.add(dust);

  // ---------------------------------------------------------------- layout
  let w = 0, h = 0;
  const center = new Vector3();
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    w = r.width; h = r.height;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // Grain size in device pixels, scaled with the canvas height.
    const px = (Math.min(devicePixelRatio, innerWidth < 700 ? 1.5 : 2) * h) / 900;
    for (const m of [sandMat, dustMat]) m.uniforms.uPx.value = px;
    // Desktop: the bubble sits right of the headline. Narrow: above it.
    const wide = w / h > 1.05;
    center.set(wide ? Math.min(2.3, (w / h) * 1.38) : 0, wide ? -0.05 : 1.25, 0);
    const s = wide ? clamp((w / h) * 0.56, 0.82, 0.94) : clamp((w / h) * 1.25, 0.62, 0.9);
    rig.scale.setScalar(s);
  };
  resize();
  new ResizeObserver(resize).observe(canvas);

  // ---------------------------------------------------------------- pointer
  const ptr = { x: 0, y: 0, tx: 0, ty: 0, stir: 0 };
  addEventListener("pointermove", (e) => {
    ptr.tx = (e.clientX / innerWidth) * 2 - 1;
    ptr.ty = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });

  // ---------------------------------------------------------------- chips
  // HTML labels pinned to points in the sand.
  const anchors = chips.map((el) => {
    const li = order.findIndex((l) => l.label === el.dataset.layer);
    const lo = li <= 0 ? 0 : bounds[li - 1];
    const mid = (lo + bounds[li]) / 2;
    // Height of that layer in the sphere: invert the fill by sampling.
    const idx = Math.min(N - 1, Math.round(mid * sandN));
    const y = pts[idx].y;
    const side = el.dataset.side === "left" ? -1 : 1;
    const rr = Math.sqrt(Math.max(0, (R * 0.86) ** 2 - y * y));
    return { el, local: new Vector3(side * rr * 0.92, y, rr * 0.35) };
  });
  const tmp = new Vector3();

  // ---------------------------------------------------------------- frame
  const t0 = performance.now() / 1000;
  let scrollK = 0;
  const hero = canvas.closest(".hero") as HTMLElement;
  addEventListener("scroll", () => {
    scrollK = clamp(scrollY / (hero.offsetHeight * 0.9));
  }, { passive: true });

  const frame = (now: number, dt: number) => {
    const t = now - t0;
    const still = reduced.matches;
    const intro = still ? 1 : easeOut(clamp((t - 0.15) / 1.6));
    const settle = still ? 1 : easeInOut(clamp((t - 0.5) / 2.4));

    ptr.x = lerp(ptr.x, ptr.tx, still ? 1 : 0.05);
    ptr.y = lerp(ptr.y, ptr.ty, still ? 1 : 0.05);

    rig.position.set(center.x + ptr.x * 0.18, center.y - ptr.y * 0.12 + scrollK * 1.2, center.z);
    rig.rotation.set(ptr.y * 0.18 + 0.12, ptr.x * 0.35 + (still ? 0.4 : t * 0.06), 0);
    const base = rig.scale.x;
    front.scale.setScalar(lerp(0.7, 1, intro));
    back.scale.copy(front.scale);
    sand.scale.copy(front.scale);
    void base;

    for (const m of [front.material, back.material] as ShaderMaterial[]) m.uniforms.uTime.value = t;
    sandMat.uniforms.uTime.value = t;
    dustMat.uniforms.uTime.value = t;
    sandMat.uniforms.uOpacity.value = intro * (1 - scrollK * 0.6);

    // Sand: settle from stirred to layered, then a slow swirl by height.
    const arr = live;
    for (let i = 0; i < N; i++) {
      const j = i * 3;
      let x = lerp(start[j], pos[j], settle);
      let y = lerp(start[j + 1], pos[j + 1], settle);
      let z = lerp(start[j + 2], pos[j + 2], settle);
      if (!still) {
        const a = t * 0.05 * (1 + (i % 7) * 0.02) + (1 - settle) * 3;
        const ca = Math.cos(a), sa = Math.sin(a);
        const nx = x * ca - z * sa;
        z = x * sa + z * ca;
        x = nx;
        y += Math.sin(t * 0.8 + i) * 0.006;
      }
      arr[j] = x; arr[j + 1] = y; arr[j + 2] = z;
    }
    sandGeo.attributes.position.needsUpdate = true;

    for (const s of smalls) {
      const k = still ? 0 : t;
      s.m.position.set(
        s.base.x + Math.sin(k * 0.3 + s.phase) * 0.25 - ptr.x * 0.3 * (1 + s.base.z * -0.15),
        s.base.y + Math.sin(k * s.speed * 4 + s.phase) * 0.3 + ptr.y * 0.2,
        s.base.z,
      );
      s.m.scale.setScalar(spots[smalls.indexOf(s)][3] * intro);
      for (const m of s.m.children as Mesh[]) (m.material as ShaderMaterial).uniforms.uTime.value = t + s.phase;
    }
    dust.position.set(-ptr.x * 0.4, -ptr.y * 0.25 + (still ? 0 : (t * 0.04) % 1), 0);
    dust.rotation.y = ptr.x * 0.05;

    renderer.render(scene, camera);

    // Chips follow their layer.
    rig.updateMatrixWorld();
    for (const a of anchors) {
      tmp.copy(a.local).applyMatrix4(sand.matrixWorld).project(camera);
      const x = (tmp.x * 0.5 + 0.5) * w;
      const y = (-tmp.y * 0.5 + 0.5) * h;
      // Flip a chip to the inside when it would run off the edge.
      const cw = a.el.offsetWidth + 40;
      const flip = a.el.dataset.side === "left" ? x - cw < 12 : x + cw > w - 12;
      a.el.classList.toggle("flip", flip);
      a.el.style.transform = `translate(${x}px, ${y}px)`;
      a.el.style.opacity = String(clamp((t - 2.2) / 0.8) * (1 - scrollK * 1.4));
    }
    void dt;
  };

  if (reduced.matches) {
    const once = () => frame(performance.now() / 1000 + 10, 0);
    once();
    new ResizeObserver(once).observe(canvas);
  }
  whileVisible(canvas, (now, dt) => {
    if (!reduced.matches) frame(now, dt);
  });
  hero.classList.add("ready");
}
