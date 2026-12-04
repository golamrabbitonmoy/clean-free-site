// Shared shaders: the soap-bubble glass (additive reflections and thin-film
// colour, no transmission pass) and soft glowing points.
import { AdditiveBlending, BackSide, Color, FrontSide, ShaderMaterial } from "three";

export const BUBBLE_VS = /* glsl */ `
  varying vec3 vN; varying vec3 vV; varying vec3 vP;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vP = position;
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

export const BUBBLE_FS = /* glsl */ `
  uniform float uTime; uniform float uGain; uniform vec3 uTint; uniform float uSide;
  varying vec3 vN; varying vec3 vV; varying vec3 vP;
  // Thin-film colour: a cosine palette over film thickness.
  vec3 film(float t) { return 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + t)); }
  float softbox(vec3 r, vec3 d, float w) { return smoothstep(1.0 - w, 1.0, dot(r, normalize(d))); }
  void main() {
    vec3 N = normalize(vN) * uSide;
    vec3 V = normalize(vV);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fres = pow(1.0 - ndv, 3.0);
    // Film thickness swirls slowly, like a real bubble draining.
    float swirl = sin(vP.y * 3.1 + uTime * 0.35) * 0.18 + sin((vP.x + vP.z) * 2.3 - uTime * 0.22) * 0.14;
    vec3 col = mix(film(0.9 * (1.0 - ndv) + swirl + vP.y * 0.25), vec3(1.0), 0.22);
    vec3 R = reflect(-V, N);
    // Two studio lights reflected on the surface, and a faint window.
    float s1 = softbox(R, vec3(-0.5, 0.62, 0.6), 0.012) * 0.9;
    float s2 = softbox(R, vec3(0.65, 0.3, 0.7), 0.004) * 0.6;
    // A thin curved window reflection along the top.
    float s3 = smoothstep(0.0, 0.015, R.y - 0.72) * smoothstep(0.03, 0.0, R.y - 0.80) * smoothstep(0.5, 0.3, abs(R.x + 0.1)) * 0.22;
    // Highlights belong on the near surface; on the far wall they read as stray dots.
    float spec = (s1 + s2 + s3) * (uSide > 0.0 ? 1.0 : 0.18);
    vec3 c = col * (0.02 + fres * 0.8) + uTint * fres * 0.25 + vec3(1.0) * spec;
    gl_FragColor = vec4(c * uGain, 1.0);
  }`;

const POINT_VS = /* glsl */ `
  attribute vec3 aColor; attribute float aSize; attribute float aSpark;
  uniform float uTime; uniform float uPx; uniform float uCrisp;
  varying vec3 vC; varying float vA; varying float vPx; varying float vDepth;
  void main() {
    vC = aColor;
    float tw = aSpark > 0.0 ? 0.55 + 0.45 * sin(uTime * (2.0 + aSpark * 3.0) + aSpark * 40.0) : 1.0;
    vA = tw;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    // Soft points swell when they twinkle; crisp ones only get brighter.
    gl_PointSize = aSize * uPx * (1.0 + (aSpark > 0.0 ? tw * 0.8 * (1.0 - uCrisp) : 0.0)) / -mv.z;
    vPx = gl_PointSize;
    // Crisp points: grains at the back of the bubble fall into shadow, so the
    // front layer reads clearly.
    vDepth = mix(1.0, clamp(1.55 - (-mv.z - 7.0) * 0.3, 0.3, 1.0), uCrisp);
    gl_Position = projectionMatrix * mv;
  }`;

const POINT_FS = /* glsl */ `
  uniform float uOpacity; uniform float uCrisp;
  varying vec3 vC; varying float vA; varying float vPx; varying float vDepth;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d);
    float soft = smoothstep(0.5, 0.0, r);
    soft *= soft;
    // Crisp: a solid grain with a one-pixel anti-aliased edge and a faint halo.
    float px = 1.0 / max(vPx, 1.0);
    float core = 1.0 - smoothstep(0.36 - px, 0.36 + px, r);
    float halo = pow(smoothstep(0.5, 0.0, r), 3.0) * 0.16;
    float a = mix(soft, core + halo, uCrisp);
    if (a < 0.004) discard;
    gl_FragColor = vec4(vC * a * vA * vDepth * uOpacity, 1.0);
  }`

export function bubbleMaterial(side: typeof FrontSide | typeof BackSide, gain: number, tint: Color) {
  return new ShaderMaterial({
    vertexShader: BUBBLE_VS,
    fragmentShader: BUBBLE_FS,
    uniforms: { uTime: { value: 0 }, uGain: { value: gain }, uTint: { value: tint }, uSide: { value: side === BackSide ? -1 : 1 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side,
  });
}

export function pointsMaterial(opacity = 1, crisp = 0) {
  return new ShaderMaterial({
    vertexShader: POINT_VS,
    fragmentShader: POINT_FS,
    uniforms: { uTime: { value: 0 }, uPx: { value: 300 }, uOpacity: { value: opacity }, uCrisp: { value: crisp } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
}

