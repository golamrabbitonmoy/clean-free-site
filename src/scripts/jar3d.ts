// Act two, the living jar: Storage Intelligence's sand jar in 3D. One glass
// jar (same bubble glass as the hero), one layer of sand per category, each
// as tall as its share of the disk, and glitter on what's safe to clear.
// Point at a layer (or focus its button in the legend) to read it. "After
// you clear" thins exactly the clearable layers, and the freed sand drifts
// up out of the jar as light.
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  FrontSide,
  Group,
  LatheGeometry,
  Mesh,
  PerspectiveCamera,
  Points,
  Raycaster,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { bubbleMaterial, pointsMaterial } from "./gl";
import { clamp, easeInOut, lerp, reduced, whileVisible } from "./motion";
import { layers, TOTAL, fmt } from "../lib/demo-mac";

const SAND_VS = /* glsl */ `
  varying vec3 vN; varying vec3 vW; varying vec3 vL;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz; vL = position;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const SAND_FS = /* glsl */ `
  uniform vec3 uColor; uniform float uHot; uniform float uDim; uniform float uTime;
  varying vec3 vN; varying vec3 vW; varying vec3 vL;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  void main() {
    vec3 N = normalize(vN);
    vec3 L = normalize(vec3(-0.4, 0.8, 0.6));
    float diff = 0.45 + 0.55 * max(dot(N, L), 0.0);
    float top = smoothstep(0.6, 0.95, N.y);
    // Grain: fine speckle that doesn't swim when the jar turns.
    float g = hash(floor(vL * 180.0));
    float g2 = hash(floor(vL * 60.0 + 3.0));
    vec3 c = uColor * (0.78 + g * 0.3 + g2 * 0.1) * diff;
    c += uColor * top * 0.25;
    // Rim light where the sand meets the glass.
    vec3 V = normalize(cameraPosition - vW);
    float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5);
    c += uColor * rim * 0.5;
    c = mix(c * uDim, c * 1.25 + uColor * 0.25, uHot);
    gl_FragColor = vec4(c, 1.0);
  }`;

// Cork: warm, speckled, with growth rings on its top face and darker sides.
const CORK_FS = /* glsl */ `
  varying vec3 vN; varying vec3 vW; varying vec3 vL;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  void main() {
    vec3 N = normalize(vN);
    vec3 L = normalize(vec3(-0.4, 0.85, 0.5));
    float diff = 0.35 + 0.65 * max(dot(N, L), 0.0);
    float top = smoothstep(0.7, 0.95, N.y);
    vec3 base = vec3(0.72, 0.53, 0.33);
    float g = hash(floor(vL * 140.0)) * 0.22 + hash(floor(vL * 40.0 + 7.0)) * 0.12;
    // Pores: a few darker flecks.
    float pore = step(0.93, hash(floor(vL * 70.0 + 3.0))) * 0.35;
    float rings = 0.08 * sin(length(vL.xz) * 60.0) * top;
    vec3 c = base * (0.72 + g - pore + rings) * diff;
    c = mix(c, c * 1.18, top);
    vec3 V = normalize(cameraPosition - vW);
    c += vec3(1.0, 0.85, 0.65) * pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.12;
    gl_FragColor = vec4(c, 1.0);
  }`;

// Inside radius and height of the jar, in scene units.
const RIN = 1.0;
const FLOOR = -1.25;
const BRIM = 1.2;

export function mountJar() {
  const root = document.querySelector<HTMLElement>("[data-jar]")!;
  const canvas = root.querySelector<HTMLCanvasElement>("canvas")!;
  const tip = root.querySelector<HTMLElement>("[data-jar-tip]")!;
  const legend = [...root.querySelectorAll<HTMLButtonElement>("[data-layer]")];
  const states = [...root.querySelectorAll<HTMLButtonElement>("[data-state]")];
  const freeEl = root.querySelector<HTMLElement>("[data-jar-free]")!;

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    root.classList.add("no-webgl");
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.5 : 2));
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  // A little above the jar, so the tops of the cork and the sand show.
  camera.position.set(0, 1.7, 7.4);
  camera.lookAt(0, 0.05, 0);
  const rig = new Group();
  scene.add(rig);
  const tint = new Color("#c89a48");

  // ---------------------------------------------------------------- glass jar
  // A lathe profile: rounded base, straight walls, shoulder, neck, lip.
  const prof: Vector2[] = [];
  const r = RIN + 0.06;
  prof.push(new Vector2(0.001, FLOOR - 0.12));
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    prof.push(new Vector2(r - 0.22 + Math.sin(a) * 0.22, FLOOR - 0.12 + 0.22 - Math.cos(a) * 0.22));
  }
  prof.push(new Vector2(r, BRIM - 0.05));
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    prof.push(new Vector2(lerp(r, 0.72, Math.sin(a)), BRIM - 0.05 + (1 - Math.cos(a)) * 0.32));
  }
  // A rolled lip: a half round on the outside of the neck.
  prof.push(new Vector2(0.72, BRIM + 0.36));
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI;
    prof.push(new Vector2(0.74 + Math.cos(a) * 0.07, BRIM + 0.44 + Math.sin(a) * 0.07));
  }
  prof.push(new Vector2(0.7, BRIM + 0.5));
  const jarGeo = new LatheGeometry(prof, 96);
  const jarBack = new Mesh(jarGeo, bubbleMaterial(BackSide, 0.32, tint));
  const jarFront = new Mesh(jarGeo, bubbleMaterial(FrontSide, 0.85, tint));
  jarBack.renderOrder = 0;
  jarFront.renderOrder = 5;
  rig.add(jarBack, jarFront);

  // Cork: pushed into the neck, a third of it standing proud of the lip.
  const cork = new Mesh(new CylinderGeometry(0.7, 0.64, 0.5, 64), new ShaderMaterial({ vertexShader: SAND_VS, fragmentShader: CORK_FS }));
  cork.position.y = BRIM + 0.6;
  cork.renderOrder = 2;
  rig.add(cork);

  // ---------------------------------------------------------------- sand
  // Heights: the jar from FLOOR to BRIM is the whole disk.
  const H = BRIM - FLOOR;
  const meshes = layers.map((l) => {
    const m = new Mesh(
      new CylinderGeometry(RIN - 0.02, RIN - 0.02, 1, 72, 1),
      new ShaderMaterial({ vertexShader: SAND_VS, fragmentShader: SAND_FS, uniforms: { uColor: { value: new Color(l.color) }, uHot: { value: 0 }, uDim: { value: 1 }, uTime: { value: 0 } } }),
    );
    m.userData.layer = l;
    m.renderOrder = 1;
    rig.add(m);
    return m;
  });
  const heights = (after: number) => layers.map((l) => (l.gb - ("clear" in l ? l.clear : 0) * after) / TOTAL * H);

  // Glitter on the clearable layers, and freed sand rising as light.
  const G = 900;
  const gp = new Float32Array(G * 3), gc = new Float32Array(G * 3), gs = new Float32Array(G), gk = new Float32Array(G);
  const glitter: { li: number; a: number; rr: number; f: number; rise: number; drift: number }[] = [];
  const clearIdx = layers.map((l, i) => ("clear" in l ? i : -1)).filter((i) => i >= 0);
  for (let i = 0; i < G; i++) {
    const li = clearIdx[i % clearIdx.length];
    glitter.push({ li, a: Math.random() * Math.PI * 2, rr: Math.sqrt(Math.random()) * (RIN - 0.04), f: Math.random(), rise: 0.6 + Math.random() * 1.8, drift: (Math.random() - 0.5) * 0.8 });
    const c = new Color(layers[li].color).lerp(new Color("#fff"), 0.5);
    gc.set([c.r, c.g, c.b], i * 3);
    gs[i] = 20 + Math.random() * 26;
    gk[i] = Math.random() + 0.01;
  }
  const gGeo = new BufferGeometry();
  gGeo.setAttribute("position", new BufferAttribute(gp, 3));
  gGeo.setAttribute("aColor", new BufferAttribute(gc, 3));
  gGeo.setAttribute("aSize", new BufferAttribute(gs, 1));
  gGeo.setAttribute("aSpark", new BufferAttribute(gk, 1));
  const gMat = pointsMaterial(1);
  const glit = new Points(gGeo, gMat);
  glit.renderOrder = 3;
  rig.add(glit);

  // ---------------------------------------------------------------- state
  let target = 0; // 0 = today, 1 = after clearing
  let after = 0;
  let hover = -1;
  let pinned = -1;
  const hot = layers.map(() => 0);
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  let W = 0, Hc = 0;

  const resize = () => {
    const b = canvas.getBoundingClientRect();
    W = b.width; Hc = b.height;
    renderer.setSize(W, Hc, false);
    camera.aspect = W / Hc;
    camera.updateProjectionMatrix();
    gMat.uniforms.uPx.value = (Math.min(devicePixelRatio, innerWidth < 700 ? 1.5 : 2) * Hc) / 900;
  };
  resize();
  new ResizeObserver(resize).observe(canvas);

  const ray = new Raycaster();
  const ndc = new Vector2();
  canvas.addEventListener("pointermove", (e) => {
    const b = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    ptr.tx = ndc.x; ptr.ty = ndc.y;
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(meshes)[0];
    hover = hit ? meshes.indexOf(hit.object as (typeof meshes)[number]) : -1;
    canvas.style.cursor = hover >= 0 ? "pointer" : "";
    if (hover >= 0) place(hover, e.clientX - b.left, e.clientY - b.top);
    kick();
  });
  canvas.addEventListener("pointerleave", () => { hover = -1; ptr.tx = 0; ptr.ty = 0; kick(); });
  canvas.addEventListener("click", () => { pinned = hover === pinned ? -1 : hover; sync(); kick(); });
  // Legend buttons run top to bottom; layers (and meshes) bottom to top.
  const idx = (b: HTMLButtonElement) => layers.findIndex((l) => l.id === b.dataset.layer);
  legend.forEach((b) => {
    const i = idx(b);
    b.addEventListener("pointerenter", () => { hover = i; anchor(i); kick(); });
    b.addEventListener("pointerleave", () => { hover = -1; kick(); });
    b.addEventListener("focus", () => { hover = i; anchor(i); kick(); });
    b.addEventListener("blur", () => { hover = -1; kick(); });
    b.addEventListener("click", () => { pinned = pinned === i ? -1 : i; sync(); kick(); });
  });
  states.forEach((b) => b.addEventListener("click", () => {
    target = b.dataset.state === "after" ? 1 : 0;
    states.forEach((s) => s.setAttribute("aria-pressed", String(s === b)));
    kick();
  }));
  const sync = () => legend.forEach((b) => b.setAttribute("aria-pressed", String(pinned === idx(b))));

  const tmp = new Vector3();
  /** Put the tooltip next to a layer's middle (for the legend and keyboard). */
  function anchor(i: number) {
    const m = meshes[i];
    tmp.set(RIN * 0.95, 0, 0).applyMatrix4(m.matrixWorld).project(camera);
    place(i, (tmp.x * 0.5 + 0.5) * W, (-tmp.y * 0.5 + 0.5) * Hc);
  }
  let tipAt = { i: -1, x: 0, y: 0, after: 0 };
  function place(i: number, x: number, y: number) {
    tipAt = { i, x, y, after };
    const l = layers[i];
    const c = "clear" in l ? l.clear : 0;
    const now = l.gb - c * after;
    tip.innerHTML = `<b><i style="--c:${l.color}"></i>${l.label}</b><span class="v">${fmt(now)} GB</span><span class="d">${l.blurb}</span>${
      c ? `<span class="tag safe">${fmt(c * (1 - after))} GB safe to clear</span>` : l.id === "system" || l.id === "media" ? `<span class="tag never">Not something Clean Free clears</span>` : ""
    }`;
    tip.style.transform = `translate(${Math.min(x + 18, W - 260)}px, ${y - 20}px)`;
  }

  // ---------------------------------------------------------------- frame
  let idle = 0;
  const kick = () => { idle = 0; };
  const frame = (t: number, dt: number) => {
    const still = reduced.matches;
    after = still ? target : after + (target - after) * Math.min(1, dt * 2.2);
    if (Math.abs(after - target) < 0.001) after = target;
    const e = easeInOut(after);
    ptr.x = lerp(ptr.x, ptr.tx, still ? 1 : 0.06);
    ptr.y = lerp(ptr.y, ptr.ty, still ? 1 : 0.06);
    rig.rotation.y = (still ? 0.5 : t * 0.12) + ptr.x * 0.35;
    rig.rotation.x = -ptr.y * 0.08;

    const hs = heights(e);
    let y = FLOOR;
    const tops: number[] = [];
    meshes.forEach((m, i) => {
      const h = Math.max(0.004, hs[i]);
      m.scale.set(1, h, 1);
      m.position.y = y + h / 2;
      tops.push(y + h);
      y += h;
      const focus = pinned >= 0 ? pinned : hover;
      hot[i] = lerp(hot[i], focus === i ? 1 : 0, still ? 1 : 0.15);
      const u = (m.material as ShaderMaterial).uniforms;
      u.uHot.value = hot[i];
      u.uDim.value = focus >= 0 && focus !== i ? 0.55 : 1;
      const s = 1 + hot[i] * 0.035;
      m.scale.x = m.scale.z = s;
    });
    tip.classList.toggle("on", hover >= 0 || pinned >= 0);
    if (pinned >= 0 && hover < 0) anchor(pinned);
    else if (tipAt.i >= 0 && after !== tipAt.after) place(tipAt.i, tipAt.x, tipAt.y); // keep the numbers live

    // Glitter sits in the top of its layer; freed glitter rises out.
    for (let i = 0; i < G; i++) {
      const g = glitter[i];
      const l = layers[g.li];
      const share = ("clear" in l ? l.clear : 0) / l.gb;
      const top = tops[g.li];
      const bottom = g.li ? tops[g.li - 1] : FLOOR;
      const freed = g.f < share; // this grain belongs to the clearable part
      const a = g.a + (still ? 0 : t * 0.05);
      let gx = Math.cos(a) * g.rr, gz = Math.sin(a) * g.rr;
      let gy = lerp(bottom, top, 0.55 + 0.45 * ((g.f * 7.31) % 1));
      if (freed && e > 0) {
        const k = clamp(e * 1.4 - g.f * 0.4);
        gy = lerp(gy, BRIM + 0.5 + g.rise, k);
        gx += g.drift * k;
        gs[i] = (20 + (g.f * 26)) * (1 - k);
      } else gs[i] = freed ? 20 + g.f * 26 : 0; // only the clearable part glitters
      gp[i * 3] = gx; gp[i * 3 + 1] = gy; gp[i * 3 + 2] = gz;
    }
    gGeo.attributes.position.needsUpdate = true;
    gGeo.attributes.aSize.needsUpdate = true;
    gMat.uniforms.uTime.value = t;
    for (const m of [jarFront, jarBack]) (m.material as ShaderMaterial).uniforms.uTime.value = t;

    const freeNow = TOTAL - layers.reduce((n, l) => n + l.gb, 0) + layers.reduce((n, l) => n + ("clear" in l ? l.clear : 0), 0) * e;
    freeEl.textContent = `${fmt(freeNow)} GB`;
    renderer.render(scene, camera);
    idle += dt;
  };
  if (reduced.matches) {
    const once = () => frame(0, 1);
    once();
    new ResizeObserver(once).observe(canvas);
    [...legend, ...states].forEach((b) => b.addEventListener("click", () => requestAnimationFrame(once)));
    legend.forEach((b) => ["focus", "pointerenter", "pointerleave", "blur"].forEach((ev) => b.addEventListener(ev, () => requestAnimationFrame(once))));
    canvas.addEventListener("pointermove", () => requestAnimationFrame(once));
  }
  whileVisible(canvas, (t, dt) => {
    if (!reduced.matches) frame(t, dt);
  });
}
