// Whole racks (Kobina, 28 Dec 2026: "for whole racks of products we can make octahedral imposters ... a room full of say 10 racks with 1000 items each will not
// render 10000 items but 10 items"). A supermarket's racks are copies of some fifty designs (wasm/accra-mall racks.rs). Near the eye one is drawn as it is
// made; past that it is a box of eight triangles that looks into pictures of its design, all of them in one draw.
// The pictures are the trees' (src/render/treeImpostor.ts): the thing taken from all the ways it can be seen, with its colour, its depth, the way it faces and
// what shines, and the eye's ray followed to what the picture says is there, so it moves, is lit and hides things as the rack itself would. A rack is only ever seen from before it and from a standing eye, so the
// views are not spread over the whole half of the sky: nine side by side from 80 degrees left to 80 right, each several times as sharp as the same memory would give there.
// Cost: eight triangles a rack; six to twenty reads a pixel, by how far the ray goes across the picture (twice where one view passes into the next). Worked out again when the eye moves 0.4 m or turns.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { loadKtx2 } from '../render/ktx2';
import type { Mall as Core } from '../wasm/mall/accra_mall.js';
import { Mall as Kernel } from '../wasm/mall/accra_mall.js';
import { geometry } from './fitout';
import type { Goods } from './goods';

/** the ways a rack's pictures are taken from (degrees round it from its front), and how far down they look by its kind (racks.rs AISLE on): from where a
 *  standing eye sees it, so into a freezer */
export const VIEWS = [-80, -64, -46, -24, 0, 24, 46, 64, 80], TILTS = [7, 17, 3, 4];
/** a picture's pixels: across, up (the depth's half that) */
export const CELL: [number, number] = [192, 416];
export type RacksQuality = readonly [near: number, high: number];

const rad = Math.PI / 180;
export const tiltOf = (key: number): number => TILTS[key >> 16] * rad;
/** the view's own axes for an angle's cosine and sine: right, up and towards who looks; half the box's reach along each. The capture (tools/mall/racks.page.ts) is the same */
export const viewAxes = (deg: number, tilt: number): { r: THREE.Vector3; u: THREE.Vector3; e: THREE.Vector3 } => { const c = Math.cos(deg * rad), s = Math.sin(deg * rad), ct = Math.cos(tilt), st = Math.sin(tilt); return { r: new THREE.Vector3(-c, 0, -s), u: new THREE.Vector3(-s * st, ct, c * st), e: new THREE.Vector3(s * ct, st, -c * ct) }; };
export const reach = (a: THREE.Vector3, size: [number, number, number]): number => (Math.abs(a.x) * size[0] + Math.abs(a.y) * size[2] + Math.abs(a.z) * size[1]) / 2;

/** its shaders, for so many views and pictures so large: the racks' own, or another thing's taken the same way (the station's vending machine, src/rail/vend.ts) */
function shaders(views: number[], cell: [number, number]): { VERT: string; VERT_AT: string; FRAG: string } {
const N = views.length, H = (N - 1) / 2, list = (v: number[]): string => v.map((q) => q.toFixed(1)).join(', ');
const VERT = /* glsl */ `
attribute float aDesign; uniform highp sampler2D uSizes; const float kViews[${H + 1}] = float[${H + 1}](${list(views.slice(H))});
varying vec3 kAt; flat varying vec3 kEye; flat varying vec4 kWay; flat varying vec4 kWhich; flat varying vec3 kSize; flat varying vec2 kTurn; flat varying vec2 kTilt;`;
const VERT_AT = /* glsl */ `
  int kD = int(aDesign + 0.5); vec4 kS = texelFetch(uSizes, ivec2(kD, 0), 0); kSize = kS.xyz; kTilt = texelFetch(uSizes, ivec2(kD, 1), 0).xy; kTurn = (modelMatrix * instanceMatrix)[0].xz;
  vec3 transformed = vec3(position.x * kS.x, position.y * kS.z, -position.z * kS.y); kAt = transformed;
  { vec3 q = (inverse(modelMatrix * instanceMatrix) * vec4(cameraPosition, 1.0)).xyz; kEye = q;
    // (the two views either side of the way it is seen from: which, and how far from the first to the second)
    float a = degrees(atan(q.x, -(q.z + kS.y * 0.5))), b = min(abs(a), kViews[${H}]), s = a < 0.0 ? -1.0 : 1.0; int v = 0; for (int i = 1; i < ${H}; i++) if (b > kViews[i]) v = i;
    // (near, one view passes into the next; far off, where the change is less than a pixel or two, only just: each pixel looks into one)
    float kSoft = mix(0.14, 0.02, smoothstep(6.0, 14.0, length(q)));
    vec2 g = radians(vec2(kViews[v], kViews[v + 1])) * s; kWay = vec4(cos(g.x), sin(g.x), cos(g.y), sin(g.y));
    kWhich = vec4(${H}.0 + s * float(v), ${H}.0 + s * float(v + 1), smoothstep(0.5 - kSoft, 0.5 + kSoft, (b - kViews[v]) / (kViews[v + 1] - kViews[v])), kS.w); }`;
const FRAG = /* glsl */ `
#ifdef GL_EXT_conservative_depth
  #ifdef USE_REVERSED_DEPTH_BUFFER
    layout(depth_less) out highp float gl_FragDepth;
  #else
    layout(depth_greater) out highp float gl_FragDepth;
  #endif
#endif
uniform highp sampler2DArray uRack; uniform highp sampler2DArray uRackIn; uniform mat4 projectionMatrix;
varying vec3 kAt; flat varying vec3 kEye; flat varying vec4 kWay; flat varying vec4 kWhich; flat varying vec3 kSize; flat varying vec2 kTurn; flat varying vec2 kTilt;
struct Seen { vec3 c, n; float s; float t, off; };
// one view: the eye's ray followed through the box until it is under what the picture says is there. off: how far from it at the end (over 9: nothing there)
Seen rack(vec2 w, float cell, vec3 way, vec3 dx, vec3 dy) {
  vec3 r = vec3(-w.x, 0.0, -w.y), u = vec3(-w.y * kTilt.y, kTilt.x, w.x * kTilt.y), e = vec3(w.y * kTilt.x, kTilt.y, -w.x * kTilt.x), h = vec3(kSize.x, kSize.z, kSize.y) * 0.5, o = kAt - vec3(0.0, h.y, -h.z);
  vec2 k = 0.5 / vec2(dot(abs(r), h), dot(abs(u), h)), one = vec2(1.0 / ${N}.0, 1.0), px = vec2(${cell[0]}.0, ${cell[1]}.0); float deep = dot(abs(e), h), s0 = dot(o, e), sd = min(dot(way, e), -0.02);
  vec2 gx = vec2(dot(dx, r), dot(dx, u)) * k, gy = vec2(dot(dy, r), dot(dy, u)) * k, ax = gx * px, ay = gy * px; float lod = max(0.0, 0.5 * log2(max(dot(ax, ax), dot(ay, ay)))), low = floor(max(0.0, lod - 0.6)); vec2 grid = vec2(textureSize(uRackIn, int(low)).xy);
  // (never nearer its cell's edge than half a pixel of the level read, or the next view would show in it)
  vec2 in_ = min(vec2(0.45), exp2(lod) * 1.1 / px), at = vec2(cell, 0.0), p0 = vec2(dot(o, r), dot(o, u)) * k + 0.5, pd = vec2(dot(way, r), dot(way, u)) * k;
  // (out of the box again: as far as there is anything to meet)
  vec3 far = (sign(way) * h - o) / (way + (step(0.0, way) * 2.0 - 1.0) * 1e-5); float last = max(0.0, min(far.x, min(far.y, far.z))), n = clamp(ceil(length(pd * last * px) / (6.0 * exp2(lod))), 2.0, 14.0), t = 0.0, was = 0.0, gap = 0.0; vec4 d; bool met = false;
  // (a texel's own depth, not a mean of two: between a jar and the board behind it there is nothing)
  #define LOOK(T) textureLod(uRackIn, vec3((floor((at + clamp(p0 + pd * (T), in_, 1.0 - in_)) * one * grid) + 0.5) / grid, kWhich.w), low)
  #define UNDER(T) (s0 + sd * (T) - deep * (1.0 - 2.0 * d.r))
  // (a thing is as thick as THICK: a ray that is further under than that has gone by behind it, and is followed on; if it meets nothing
  // after that either, it is in the row behind that thing, which no view sees: more of the same)
  bool under = false; float first = -1.0; const float THICK = 0.035;
  for (int i9 = 0; i9 < 15; i9++) {
    float i = float(i9); if (i > n) break;
    t = last * i / n; d = LOOK(t); gap = d.a < 0.1 ? 1.0 : UNDER(t);
    if (gap > 0.004) under = false;
    else if (under) { if (gap > -THICK) { met = true; break; } }
    else {
      float hi = t, g1 = gap;
      for (int k = 0; k < 4; k++) { if (hi <= was || (lod > 1.0 && k > 1)) break; float m = (was + hi) * 0.5; d = LOOK(m); float g = d.a < 0.1 ? 1.0 : UNDER(m); if (g <= 0.004) { hi = m; g1 = g; } else was = m; }
      if (g1 > -THICK) { t = hi; gap = g1; met = true; break; }
      under = true; if (first < 0.0 && g1 > -0.2) first = hi;
    }
    was = t;
  }
  Seen q; q.off = 99.0; if (!met) { if (first < 0.0) return q; t = first; d = LOOK(t); if (d.a < 0.1) return q; gap = 0.15; }
  vec2 c = clamp(p0 + pd * t, in_, 1.0 - in_); vec3 uv = vec3((at + c) * one, kWhich.w); d = LOOK(t);
  // (on one surface, between its texels: smooth)
  { vec4 m = textureLod(uRackIn, uv, low); float to = (deep * (1.0 - 2.0 * m.r) - s0) / sd; if (abs(m.r - d.r) * deep < 0.012 && abs(to - t) < 0.05) { t = max(0.0, to); d.gb = m.gb; } }
  vec4 col = textureGrad(uRack, uv, gx * one, gy * one); if (col.a < 0.5) return q; q.c = col.rgb; q.s = d.a; q.n = vec3(d.gb * 2.0 - 1.0, 0.0); q.n.z = -sqrt(max(0.0, 1.0 - dot(q.n, q.n))); q.t = t; q.off = abs(gap);
  return q;
}`;
return { VERT, VERT_AT, FRAG };
}
const SURF = /* glsl */ `
  vec3 kDx = dFdx(kAt), kDy = dFdy(kAt), kGo = normalize(kAt - kEye); Seen kS;
  { float w = kWhich.z; Seen a, b; a.off = b.off = 99.0; if (w < 1.0) a = rack(kWay.xy, kWhich.x, kGo, kDx, kDy); if (w > 0.0) b = rack(kWay.zw, kWhich.y, kGo, kDx, kDy);
    if (min(a.off, b.off) > 9.0) discard;
    // (one that ended on the side of something its view does not see gives way to the other)
    float ga = a.off > 9.0 ? 0.0 : (1.0 - w + 1e-3) / (1.0 + pow(a.off * 45.0, 4.0)), gb = b.off > 9.0 ? 0.0 : (w + 1e-3) / (1.0 + pow(b.off * 45.0, 4.0)); w = gb / (ga + gb);
    // (both good and not the same thing: the nearer one, which the other view does not see)
    if (max(a.off, b.off) < 0.05 && abs(a.t - b.t) > 0.03) w = a.t < b.t ? 0.0 : 1.0;
    if (a.off > 9.0 || w > 0.995) kS = b; else kS = a; if (a.off < 9.0 && b.off < 9.0 && w > 0.005 && w < 0.995) { kS.c = mix(a.c, b.c, w); kS.n = mix(a.n, b.n, w); kS.s = w > 0.5 ? b.s : a.s; kS.t = w > 0.5 ? b.t : a.t; } }
  diffuseColor.rgb = kS.c;
  { float z = -vViewPosition.z * (1.0 + kS.t / length(kAt - kEye)), f = (projectionMatrix[2][2] * z + projectionMatrix[3][2]) / -z;
  #ifdef USE_REVERSED_DEPTH_BUFFER
    gl_FragDepth = f;
  #else
    gl_FragDepth = f * 0.5 + 0.5;
  #endif
  }`;
const TURN = /* glsl */ `
  { vec3 n = normalize(kS.n); normal = normalize((viewMatrix * vec4(kTurn.x * n.x - kTurn.y * n.z, n.y, kTurn.y * n.x + kTurn.x * n.z, 0.0)).xyz); nonPerturbedNormal = normal; }`;

/** a box seen from before it: its front, its sides, its top; one metre each way, its foot's back edge at nothing */
export function rackBox(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), v: number[] = [], ix: number[] = [], n: number[] = [];
  for (const q of [[[0.5, 0, 1], [-0.5, 0, 1], [-0.5, 1, 1], [0.5, 1, 1]], [[0.5, 0, 0], [0.5, 0, 1], [0.5, 1, 1], [0.5, 1, 0]], [[-0.5, 0, 1], [-0.5, 0, 0], [-0.5, 1, 0], [-0.5, 1, 1]], [[0.5, 1, 1], [-0.5, 1, 1], [-0.5, 1, 0], [0.5, 1, 0]]]) { const b = v.length / 3; for (const p of q) { v.push(...p); n.push(0, 0, -1); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix);
  return g;
}
const wide = (m: THREE.InstancedMesh, most: number): void => { m.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(most * 16), 16); m.instanceColor = new THREE.InstancedBufferAttribute(new Uint8Array(most * 4), 4, true); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.count = 0; m.visible = false; memory.add('mall racks', most * 68); };
const send = (m: THREE.InstancedMesh, at: Float32Array, looks: Uint8Array): void => {
  const n = Math.min(at.length / 16, m.instanceMatrix.count), c = m.instanceColor!; m.count = n; m.visible = n > 0; if (!n) return;
  m.instanceMatrix.array.set(n * 16 < at.length ? at.subarray(0, n * 16) : at); m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true;
  c.array.set(n * 4 < looks.length ? looks.subarray(0, n * 4) : looks); c.clearUpdateRanges(); c.addUpdateRange(0, n * 4); c.needsUpdate = true;
};
export interface RackArt { colour: THREE.Texture; inside: THREE.Texture }
/** Lets the GPU leave out what is behind something nearer although the racks' pixels say their own depth (they are never nearer than their box): 28 Dec 2026, without it
 *  a shop's far racks were all worked out through one another. The line has to stand first in the shader, before what three.js writes there, so it is put in on the way to the GPU */
const EARLY = new WeakSet<WebGL2RenderingContext>();
export function early(gl: WebGL2RenderingContext): void {
  if (EARLY.has(gl)) return;
  EARLY.add(gl);
  if (!gl.getExtension('EXT_conservative_depth')) return;
  const send = gl.shaderSource.bind(gl);
  gl.shaderSource = (s, t) => send(s, t.includes('sampler2DArray uRackIn;') ? t.replace('#version 300 es', '#version 300 es\n#extension GL_EXT_conservative_depth : enable') : t);
}
export async function loadRacks(renderer: THREE.WebGLRenderer, high: number): Promise<RackArt | null> {
  if (!high) return null;
  early(renderer.getContext() as WebGL2RenderingContext);
  const n = high > CELL[1] / 2 ? '' : '_small', r = await loadKtx2(renderer, [`${import.meta.env.BASE_URL}textures/mall_racks${n}.ktx2`, `${import.meta.env.BASE_URL}textures/mall_racks_in${n}.ktx2`], { aniso: 4, color: [true, false] });
  memory.add('mall racks', r.gpuBytes);
  return { colour: r.textures[0], inside: r.textures[1] };
}

/** what draws such pictures on `rackBox`es, instanced, each with its `aDesign`. `sizes`: a column a design: width, depth, height, its layer; its tilt's cosine and sine */
export function rackMaterial(sizes: THREE.Texture, art: RackArt, views = VIEWS, cell = CELL): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 });
  const { VERT, VERT_AT, FRAG } = shaders(views, cell);
  mat.onBeforeCompile = (q) => {
    Object.assign(q.uniforms, { uSizes: { value: sizes }, uRack: { value: art.colour }, uRackIn: { value: art.inside } });
    q.vertexShader = q.vertexShader.replace('#include <common>', `#include <common>${VERT}`).replace('#include <begin_vertex>', VERT_AT).replace('#include <color_vertex>', '');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>${FRAG}`).replace('#include <color_fragment>', SURF).replace('#include <normal_fragment_maps>', TURN).replace('#include <roughnessmap_fragment>', 'float kM = step(0.6, kS.s), roughnessFactor = clamp((kS.s - 0.2 - 0.4 * kM) * 2.5, 0.08, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kM * 0.35;');
  };
  mat.customProgramCacheKey = () => `mall-racks${views === VIEWS ? '' : `-${views.length}-${cell.join('x')}`}`;
  return mat;
}

export class Racks {
  readonly group = new THREE.Group();
  /** racks in the mall; near and as pictures now */
  readonly all: number; near = 0; far = 0;
  private readonly frames: THREE.InstancedMesh[] = [];
  private readonly rows: THREE.InstancedMesh[] = [];
  private readonly boxes: THREE.InstancedMesh | null = null;
  private readonly at = new THREE.Vector4(1e9, 0, 0, 0); private readonly way = new THREE.Vector3(); private readonly go = new THREE.Vector3();
  /** a page's own say: metres within which a rack is itself (null: the preset's) */
  within: number | null = null;
  /** `rows`: the near rows' meshes (stock.rs ROW on) */
  constructor(private readonly core: Core, solid: THREE.Material, goods: Goods, rows: THREE.BufferGeometry[], art: RackArt | null, private readonly reach_: number) {
    this.group.name = 'mall racks'; this.all = core.rack_count();
    if (!this.all) return;
    if (!art) this.reach_ = 40;
    const list = core.rack_designs(), n = list.length / 4, most = core.rack_most(this.reach_), keys = Kernel.rack_keys();
    // (one mesh a kind: every design of it stands in the same)
    for (let k = 0; k < 4; k++) { const i = list.findIndex((q, j) => j % 4 === 0 && q >> 16 === k) / 4; if (i < 0) continue; const p = core.rack_frame(i), m = new THREE.InstancedMesh(geometry(p.positions(), p.normals(), p.colours(), p.index()), solid, 0); p.free(); m.name = 'mall rack'; m.userData.kind = k; wide(m, this.all); this.frames.push(m); this.group.add(m); }
    rows.forEach((g, k) => { const m = new THREE.InstancedMesh(g, goods.rows, 0); m.name = 'mall rack goods'; wide(m, Math.max(1, most[1 + k])); this.rows.push(m); this.group.add(m); });
    if (art) {
      const s = new Float32Array(n * 8); for (let i = 0; i < n; i++) { s.set([list[i * 4 + 1], list[i * 4 + 2], list[i * 4 + 3], keys.indexOf(list[i * 4])], i * 4); s.set([Math.cos(tiltOf(list[i * 4])), Math.sin(tiltOf(list[i * 4]))], (n + i) * 4); }
      const sizes = new THREE.DataTexture(s, n, 2, THREE.RGBAFormat, THREE.FloatType); sizes.needsUpdate = true;
      const mat = rackMaterial(sizes, art);
      const m = new THREE.InstancedMesh(rackBox(), mat, 0); m.name = 'mall racks far'; wide(m, this.all); const d = new THREE.InstancedBufferAttribute(new Float32Array(this.all), 1); d.setUsage(THREE.DynamicDrawUsage); m.geometry.setAttribute('aDesign', d); this.boxes = m; this.group.add(m);
    }
  }
  /** every rack's stand, where it is and its shop's colour: for the light's bake */
  stands(): { g: THREE.BufferGeometry; m: Float32Array; own: Float32Array }[] {
    const kinds = this.all ? Array.from(this.core.rack_designs()).filter((_, j) => j % 4 === 0).map((k) => k >> 16) : [];
    return Array.from({ length: this.all }, (_, i) => { const r = this.core.rack_place(i); return { g: this.frames.find((m) => m.userData.kind === kinds[r[0]])!.geometry, m: r.subarray(1, 17), own: r.subarray(17, 20) }; });
  }
  private pick(east: number, north: number, level: number, dx: number, dy: number, cos: number, near: number): boolean {
    const { core } = this; if (!core.racks_pick(east, north, level, dx, dy, cos, near)) return false;
    this.near = core.rack_near(); for (const m of this.frames) send(m, core.rack_places(m.userData.kind), core.rack_colours(m.userData.kind));
    this.rows.forEach((m, k) => { send(m, core.rack_rows(k), core.rack_rows_looks(k)); });
    if (this.boxes) { const c = core.rack_colours(-1), d = this.boxes.geometry.getAttribute('aDesign') as THREE.InstancedBufferAttribute, n = c.length / 4; send(this.boxes, core.rack_places(-1), c); for (let i = 0; i < n; i++) d.array[i] = c[i * 4 + 3]; d.clearUpdateRanges(); d.addUpdateRange(0, n); d.needsUpdate = true; this.far = n; }
    return true;
  }
  /** all of them as pictures, seen from anywhere: for the shop fronts' own pictures. The next frame puts it right */
  asPictures(east: number, north: number, level: number): void { if (this.all) { this.pick(east, north, level, 1, 0, -1, -1); this.at.x = 1e9; } }
  /** each frame: nothing until the eye has moved 0.4 m or turned 8 degrees, or `fresh`, a shop changed level. True when a rack changed */
  frame(camera: THREE.PerspectiveCamera, fresh: boolean): boolean {
    if (!this.all) return false;
    const p = camera.position; camera.getWorldDirection(this.go);
    if (!fresh && Math.hypot(p.x - this.at.x, p.y - this.at.y, p.z - this.at.z) < 0.4 && this.go.dot(this.way) > 0.99 && this.at.w === camera.aspect) return false;
    this.at.set(p.x, p.y, p.z, camera.aspect); this.way.copy(this.go);
    const flat = Math.hypot(this.go.x, this.go.z), half = Math.atan(Math.tan((camera.fov * rad) / 2) * camera.aspect) + 0.25;
    return this.pick(p.x, -p.z, p.y - 1.6, this.go.x / (flat || 1), -this.go.z / (flat || 1), flat < 0.77 || half > 3 ? -1 : Math.cos(half), this.within ?? this.reach_);
  }
}
