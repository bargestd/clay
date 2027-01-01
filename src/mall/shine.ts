// What the mall's glass, metal and polished floor show of it (accra-mall shine.rs): pictures all round from places along the walkways, each folded flat (octahedral) in a layer
// with how far off everything in it is, so that what is seen in a pane lies where it should from wherever one stands. Taken once by tools/mall/shine.mjs, never at run time.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import type { Mall as Core } from '../wasm/mall/accra_mall.js';

const MOST = 136, ACROSS = 216, DOWN = 234, X0 = -120, Y0 = -107;
/** the lift's shaft along the cinema block (cinema.rs LIFT: t, v from and to), and the metre of the map before its doors */
const LIFT = [-4.6, -2.3, -12.9, -10.6], BY = [Math.floor((-6 + 11.75) * Math.SQRT1_2 - X0), Math.floor((-6 - 11.75) * Math.SQRT1_2 - Y0)], f = (v: number): string => v.toFixed(3);
export interface Shine { uShineTex: { value: THREE.DataArrayTexture | null }; uShineMap: { value: THREE.DataTexture | null }; /** where each was taken, a texel each (a list of 136 sent again with nearly every material took 0.8 ms of High's frame in the hall) */ uShineAt: { value: THREE.DataTexture | null }; uShine: { value: number }; uShineTop: { value: number } }
export const noShine = (): Shine => ({ uShineTex: { value: null }, uShineMap: { value: null }, uShineAt: { value: null }, uShine: { value: 0 }, uShineTop: { value: 0 } });

export const SHINE_GLSL = /* glsl */ `
uniform highp sampler2DArray uShineTex; uniform highp sampler2D uShineMap; uniform highp sampler2D uShineAt; uniform float uShine, uShineTop;
vec3 shAt(int k) { return texelFetch(uShineAt, ivec2(k, 0), 0).xyz; }
vec2 shFold(vec3 d) { d /= abs(d.x) + abs(d.y) + abs(d.z); vec2 p = d.y >= 0.0 ? d.xz : (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0); return p * 0.5 + 0.5; }
vec4 shOne(int k, vec3 p, vec3 r, float lod) {
  vec3 o = p - shAt(k); float far = textureLod(uShineTex, vec3(shFold(r), float(k)), 1.0).a; far = exp2(far * 8.0 - 2.0);
  // (where the ray would meet what the picture shows that far off, seen from where the picture was taken)
  float b = dot(o, r), t = -b + sqrt(max(0.0, b * b + far * far - dot(o, o)));
  #if MALL_SHINE > 1
    far = exp2(textureLod(uShineTex, vec3(shFold(normalize(o + r * t)), float(k)), 1.0).a * 8.0 - 2.0); t = -b + sqrt(max(0.0, b * b + far * far - dot(o, o)));
  #endif
  vec3 c = textureLod(uShineTex, vec3(shFold(normalize(o + r * t)), float(k)), lod).rgb; c *= c; return vec4(8.0 * c / max(vec3(0.004), 1.0 - c), 1.0);
}
vec3 mallShine(vec3 p, vec3 n, vec3 r, float rough) {
  if (uShine <= 0.0) return vec3(0.0);
  vec3 q = p + n * vec3(0.7, 0.0, 0.7); ivec2 at = ivec2(floor(vec2(q.x - float(${X0}), -q.z - float(${Y0})))); if (at.x < 0 || at.y < 0 || at.x >= ${ACROSS} || at.y >= ${DOWN}) return vec3(0.0);
  // (in the lift's shaft: the places by its doors, on either floor)
  vec2 c = vec2(q.x - q.z, -q.z - q.x) * 0.70710678; bool lift = c.x > ${f(LIFT[0])} && c.x < ${f(LIFT[1])} && c.y > ${f(LIFT[2])} && c.y < ${f(LIFT[3])}; if (lift) at = ivec2(${BY[0]}, ${BY[1]});
  vec4 m = texelFetch(uShineMap, at, 0); ivec2 k = ivec2((p.y > 4.5 ? m.ba : m.rg) * 255.0 + 0.5); if (k.x > 200 || (k.y == 254 && rough > 0.1)) return vec3(0.0);
  // (the lift's cabin: no one place's picture, only the light from the six sides, each by how much one looks that way: no edge anywhere)
  if (lift) {
    vec3 w = r * r, s = vec3(r.x < 0.0 ? -1.0 : 1.0, r.y < 0.0 ? -1.0 : 1.0, r.z < 0.0 ? -1.0 : 1.0); float l = max(0.0, uShineTop - 1.0), g = float(k.x);
    vec3 e = w.x * textureLod(uShineTex, vec3(shFold(vec3(s.x, 0.0, 0.0)), g), l).rgb + w.y * textureLod(uShineTex, vec3(shFold(vec3(0.0, s.y, 0.0)), g), l).rgb + w.z * textureLod(uShineTex, vec3(shFold(vec3(0.0, 0.0, s.z)), g), l).rgb;
    e *= e; return uShine * 8.0 * e / max(vec3(0.004), 1.0 - e);
  }
  // (a mirror in a shop: how far off things are is taken broadly, so the room in it bends nowhere)
  if (k.y == 254) { vec3 o = p - shAt(k.x); float b = dot(o, r), far = exp2(textureLod(uShineTex, vec3(shFold(r), float(k.x)), 4.0).a * 8.0 - 2.0), t = -b + sqrt(max(0.0, b * b + max(0.0, far * far - dot(o, o)))); vec3 c = textureLod(uShineTex, vec3(shFold(normalize(o + r * t)), float(k.x)), 0.0).rgb; c *= c; return uShine * 8.0 * c / max(vec3(0.004), 1.0 - c); }
  float lod = rough * uShineTop; vec3 a = shOne(k.x, p, r, lod).rgb;
  #if MALL_SHINE > 1
    if (k.y != k.x && k.y < 200) { float da = distance(p.xz, shAt(k.x).xz), db = distance(p.xz, shAt(k.y).xz), w = clamp(0.5 + (db - da) * 0.4, 0.5, 1.0); if (w < 0.99) a = mix(shOne(k.y, p, r, lod).rgb, a, w); }
  #endif
  return a * uShine;
}
`;
/** the pictures' file (tools/mall/shine.mjs): how many, pixels a side, then RGBA a layer. `side`: Quality.mallShine's, the file's own or half of it */
export async function loadShine(core: Core, u: Shine, half: boolean): Promise<void> {
  const b = await fetch(`${import.meta.env.BASE_URL}data/v1/mall/shine.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  place(core, u);
  if (!b || b.byteLength < 8) return;
  const [n, side] = new Uint32Array(b, 0, 2), at = core.shine_places();
  if (n !== at.length / 3) { console.warn('mall shine: taken for other places, take them again (tools/mall/shine.mjs)'); return; }
  let px = new Uint8Array(b, 8), s = side;
  if (half) { s = side / 2; const h = new Uint8Array(n * s * s * 4); for (let l = 0; l < n; l++) for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) h.set(px.subarray((l * side * side + y * 2 * side + x * 2) * 4, (l * side * side + y * 2 * side + x * 2) * 4 + 4), (l * s * s + y * s + x) * 4); px = h; }
  const t = new THREE.DataArrayTexture(px, s, s, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  memory.add('mall shine', px.byteLength * 1.33);
  u.uShineTex.value = t; u.uShineTop.value = Math.log2(s) - 1.5; u.uShine.value = 1;
}
function place(core: Core, u: Shine): void {
  const at = core.shine_places(), m = new THREE.DataTexture(new Uint8Array(core.shine_map()), ACROSS, DOWN, THREE.RGBAFormat, THREE.UnsignedByteType);
  m.minFilter = m.magFilter = THREE.NearestFilter; m.needsUpdate = true; u.uShineMap.value = m;
  const w = new Float32Array(MOST * 4); for (let i = 0; i < at.length / 3; i++) w.set([at[i * 3], at[i * 3 + 2], -at[i * 3 + 1], 0], i * 4);
  const q = new THREE.DataTexture(w, MOST, 1, THREE.RGBAFormat, THREE.FloatType); q.needsUpdate = true; u.uShineAt.value = q;
}

/** for tools/mall/shine.mjs: the mall taken from every place, as the file has it. `draw` draws the scene lit for a camera into what is bound */
export function takeShine(renderer: THREE.WebGLRenderer, u: Shine, n: number, side: number, draw: (c: THREE.PerspectiveCamera, w: number, h: number) => void): Uint8Array {
  const S = side * 2, faces = new THREE.WebGLRenderTarget(S * 3, S * 2, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(S * 3, S * 2, THREE.FloatType) }), one = new THREE.WebGLRenderTarget(S, S, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(S, S, THREE.FloatType) }), at = new THREE.Vector2(), flat = new THREE.WebGLRenderTarget(side, side), cam = new THREE.PerspectiveCamera(90, 1, 0.05, 200);
  const LOOK: [number[], number[]][] = [[[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, 1, 0]], [[0, 0, -1], [0, 1, 0]]];
  const views = LOOK.map(() => new THREE.Matrix4()), out = new Uint8Array(8 + n * side * side * 4), was = u.uShine.value;
  new Uint32Array(out.buffer, 0, 2).set([n, side]); u.uShine.value = 0;
  const fold = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { col: { value: faces.texture }, dep: { value: faces.depthTexture }, vp: { value: views } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D col, dep; uniform mat4 vp[6];
      vec4 see(vec3 d) { vec3 a = abs(d); int f = a.x >= a.y && a.x >= a.z ? (d.x > 0.0 ? 0 : 1) : a.y >= a.z ? (d.y > 0.0 ? 2 : 3) : (d.z > 0.0 ? 4 : 5); vec4 c = vec4(0.0); for (int i = 0; i < 6; i++) if (i == f) c = vp[i] * vec4(d, 0.0);
        vec2 e = clamp(c.xy / c.w * 0.5 + 0.5, 0.004, 0.996); vec2 q = (vec2(f % 3, f / 3) + e) / vec2(3.0, 2.0); float z = texture2D(dep, q).r;
        #ifdef USE_REVERSED
          z = 1.0 - z;
        #endif
        float v = 0.05 * 200.0 / (200.0 - z * (200.0 - 0.05)), far = v * length(d) / max(a.x, max(a.y, a.z)); return vec4(min(texture2D(col, q).rgb, vec3(400.0)), far); }
      void main() { vec4 s = vec4(0.0); for (int j = 0; j < 9; j++) { vec2 p = (gl_FragCoord.xy + (vec2(j % 3, j / 3) - 1.0) / 3.0) / ${side.toFixed(1)} * 2.0 - 1.0; vec3 d = vec3(p.x, 1.0 - abs(p.x) - abs(p.y), p.y); if (d.y < 0.0) d.xz = (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0); s += see(normalize(d)); } s /= 9.0; gl_FragColor = vec4(sqrt(s.rgb / (s.rgb + 8.0)), clamp((log2(s.a) + 2.0) / 8.0, 0.0, 1.0)); }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fold), stage = new THREE.Scene(), eye = new THREE.Camera(), auto = renderer.autoClear; quad.frustumCulled = false; stage.add(quad); renderer.autoClear = false; renderer.initRenderTarget(faces);
  for (let i = 0; i < n; i++) {
    LOOK.forEach(([d, up], f) => {
      cam.position.fromArray(u.uShineAt.value!.image.data as Float32Array, i * 4); cam.up.fromArray(up); cam.lookAt(cam.position.x + d[0], cam.position.y + d[1], cam.position.z + d[2]); cam.updateMatrixWorld();
      renderer.setRenderTarget(one); renderer.clear(); draw(cam, S, S); at.set((f % 3) * S, Math.floor(f / 3) * S); renderer.copyTextureToTexture(one.texture, faces.texture, null, at); renderer.copyTextureToTexture(one.depthTexture!, faces.depthTexture!, null, at);
      views[f].multiplyMatrices(new THREE.PerspectiveCamera(90, 1, 0.05, 200).projectionMatrix, cam.matrixWorldInverse);
    });
    renderer.setRenderTarget(flat); renderer.render(stage, eye);
    renderer.readRenderTargetPixels(flat, 0, 0, side, side, out.subarray(8 + i * side * side * 4, 8 + (i + 1) * side * side * 4));
  }
  renderer.setRenderTarget(null); renderer.autoClear = auto; u.uShine.value = was; faces.dispose(); one.dispose(); flat.dispose();
  return out;
}
