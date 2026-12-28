// The high-voltage grid (Kobina, 27 Dec 2026: "power grid lattice pylon ones and substations"): lattice towers in the shapes
// that stand in Accra, their insulator strings and wires, and substation yards. Made and chosen in Rust (wasm/accra-grid);
// here only what the browser must do: the buffers, the materials, the draws. docs/research/power-grid, playground/grid.html.
//
// What keeps it light:
//  - near (Quality.grid m), a kind's true steel angles, plates and discs, instanced: 6,000 to 13,000 triangles a tower; past the
//    first tenth of it in a lighter cut, half the sides, half the sheds, no edges under a pixel;
//  - past it every member is a strip turned to the camera, each pixel as covered as the member covers it (worked out, as the
//    telecom masts' rods are: src/render/masts.ts), so a lattice neither shimmers nor breaks up;
//  - far, a few fat strips for a whole tower, as dense as its steel; no pictures;
//  - every strip of every level lives in one table (a float texture), and an instance is 24 of them at most, of its thing's run:
//    all of the city's lattice, near or far, is two draws in the view and two in a shadow cascade, and no strip is drawn empty;
//  - what is near casts its middle level's shadow, from lists the view never draws (mainCull.castOnly);
//  - a wire is an instance of 48 bytes, bent in the shader: two draws, near and far. Two wires a phase are drawn as one where
//    they are closer than a pixel.
// The lists are chosen again on a refresh (the camera moved 8 m, a new view, an edit), never a frame otherwise.
//
// Cost (perf-gate): four programs and two shadow programs. Quality.grid 0: the towers' strips and wires without the near
// models. Quality.gridFar 0: none of it.
import * as THREE from 'three';
import init, { Grid, quads } from '../../wasm/grid/accra_grid.js';
import { loadKtx2 } from '../ktx2';
import type { SharedUniforms } from '../materials';
import { MAST_BYTES, solidGeometry, solidMaterial, thinMaterial, type MastForm } from '../masts';
import { memory } from '../../stream/memory';
import { warmPrograms } from '../warm';
import { mainCull } from '../mainCull';
import { viewCull } from '../viewCull';
import type { Quality } from '../../core/quality';

const TEX_ROOT = `${import.meta.env.BASE_URL}textures/`;
/** wasm/accra-grid INST, WIRE, TEXELS, PIECE, LISTS */
const INST = 24, WIRE = 12, TEXELS = 3, PIECE = 24, LISTS = 5;
const REFRESH = 8;
/** what each solid list does: 0 seen and casts, 1 seen alone, 2 casts alone, 3 seen alone and whole; the mesh it is of */
const LEVEL = [3, 3, 1, 0, 2], FORM = [0, 1, 1, 2, 2];
/** the strip table's texels across: whole strips to a row */
const TW = 1023;
/** segments of a wire's curve, near and far */
const SEGS = [28, 8];

/** mesh.rs mat, in order: colour (linear), metal; roughness, the scan (src/render/masts.ts: 0 chipped paint, 1 galvanised, 2
 *  plastic, 3 concrete, 4 cloth, 5 and 6 the cabinet's faces) */
export const MATS: [number, number, number, number, number, number][] = [
  [0.185, 0.194, 0.196, 0.4, 0.68, 1],    // galvanised steel, dulled by the harmattan's dust and the rain
  [0.50, 0.51, 0.52, 0.85, 0.42, 2],       // aluminium
  [0.088, 0.031, 0.018, 0.0, 0.22, 2],      // brown glazed porcelain
  [0.19, 0.33, 0.27, 0.0, 0.12, 2],        // toughened glass
  [0.30, 0.32, 0.308, 0.0, 0.55, 0],        // grey enamel paint
  [0.018, 0.018, 0.02, 0.0, 0.6, 2],       // a cable's black sheath
  [0.36, 0.345, 0.315, 0.0, 0.92, 3],      // concrete
  [0.035, 0.12, 0.30, 0.0, 0.5, 2],        // blue duct
  [0.24, 0.25, 0.26, 0.0, 0.55, 2],        // grey duct
  [0.30, 0.31, 0.32, 0.0, 0.5, 6],         // a cabinet's side
  [0.5, 0.5, 0.5, 0.0, 0.5, 5],            // a door, its plates
  [0.42, 0.17, 0.075, 0.9, 0.38, 2],       // copper
  [0.045, 0.05, 0.05, 0.0, 0.35, 2],       // dark glass, gauges
  [0.17, 0.172, 0.175, 0.6, 0.55, 2],      // weathered stranded wire
  [0.55, 0.53, 0.47, 0.0, 0.5, 0],         // cream enamel: a small transformer's oil drum
  [0.115, 0.082, 0.056, 0.0, 0.85, 3],     // a tarred wooden pole
  [0.24, 0.245, 0.25, 0.0, 0.45, 2],       // grey silicone sheds
  [0.8, 0.8, 0.78, 0.0, 0.25, 2],          // a floodlight's glass
  [0.52, 0.385, 0.245, 0.0, 0.9, 2.25],      // render, painted cream and dusty (a quarter over: masts.ts)
  [0.235, 0.066, 0.047, 0.0, 0.82, 0],      // red roof sheet
  [0.03, 0.034, 0.036, 0.0, 0.25, 2],      // a window's dark
  [0.12, 0.066, 0.04, 0.0, 0.5, 0],        // brown enamel: a steel door
];

/** how near, middle and far share a thing, the same in every program */
const LEVELS = /* glsl */ `
  ${MAST_BYTES}
  uniform vec4 uEnds;      // the near end, the towers' middle end (m), a pixel's angle, the shadow map's texels across
  uniform vec2 uReach;     // the towers' far end, the wires' (and what hangs on them)
  float gridDist(vec3 o, float h) { return length(cameraPosition - vec3(o.x, clamp(cameraPosition.y, o.y, o.y + h), o.z)); }
  float gridNear(float d, float k) { float n = uEnds.x * k; return n < 0.5 ? 0.0 : 1.0 - smoothstep(0.85 * n, n, d); }
  float gridGone(float d, float e) { return 1.0 - smoothstep(0.85 * e, e, d); }
`;
const INST_PARS = /* glsl */ `
  attribute vec4 aO1;      // paint, its colour, age, its own number
  attribute vec4 aO2;      // solid: level, mesh unit, share of the near reach, height; thin: level + reach / 2, the run's first strip, its strips, height
`;
const SOLID: MastForm = { key: 'grid-solid', mats: MATS.length, pars: `${INST_PARS}${LEVELS}`, begin: /* glsl */ `
  vec3 transformed = position;
  {
    int mm = int(mastBytes(aW.y).x);
    float q = aO2.y;
    vPW = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
    vOP = position * q; vON = objectNormal; vUvM = mastBytes(aW.x) / 255.0;
    vec3 vv = cameraPosition - vPW;
    vOV = vec3(dot(vv, instanceMatrix[0].xyz), dot(vv, instanceMatrix[1].xyz), dot(vv, instanceMatrix[2].xyz)) / q;
    vTurn = vec3(instanceMatrix[0].x / q, instanceMatrix[0].z / q, 1.0);
    vMC = uMatC[mm]; vMR = vec4(uMatR[mm], (mfl & 1) != 0 ? 1.0 : 0.0, aO2.w);
    vOwn = vec4(mastRgb(aO1.y), aO1.x);
    float d = gridDist(instanceMatrix[3].xyz, aO2.w), n = gridNear(d, aO2.z);
    bool near = aO2.x > 0.5;
    vLv = vec4(near ? 1.0 - n : n, near ? 1.0 : gridGone(d, uEnds.y * (abs(aO2.z - 0.6) < 0.05 ? 0.3 : 1.0)), aO1.z, aO1.w);
    if (near ? n <= 0.0 : n >= 1.0 || vLv.y <= 0.0) transformed = vec3(0.0);
    if (near) vLv.x = -1.0 - vLv.x;
  }` };
/** a strip out of the table: its ends, half widths, how much of it is steel, material and flags */
const TABLE = /* glsl */ `
  uniform highp sampler2D uTable;
  bool gridStrip(out vec3 a, out vec3 b, out vec2 r, out float dens, out int mat, out int fl) {
    int i = int(position.z + 0.5);
    if (i >= int(aO2.z + 0.5)) return false;
    int t = (int(aO2.y + 0.5) + i) * ${TEXELS};
    ivec2 p = ivec2(t % ${TW}, t / ${TW});
    vec4 A = texelFetch(uTable, p, 0), B = texelFetch(uTable, p + ivec2(1, 0), 0), C = texelFetch(uTable, p + ivec2(2, 0), 0);
    a = A.xyz; b = B.xyz; r = vec2(A.w, B.w); dens = C.x; mat = int(C.y + 0.5); fl = int(C.z + 0.5);
    return true;
  }
`;
/** what a strip's and a wire's corner share: turned to the camera, never thinner than a pixel can show */
const RIBBON = /* glsl */ `
  void gridRibbon(vec3 wp, vec3 A, float r, float sd, out vec3 at, out vec3 st, out vec3 S, out vec3 F) {
    vec3 to = cameraPosition - wp; float D = length(to), px = uEnds.z * D;
    S = cross(A, to / D); float sl = length(S); S = sl > 1e-3 ? S / sl : normalize(cross(A, vec3(0.3, 0.9, 0.1)));
    F = normalize(cross(S, A)); if (dot(F, to) < 0.0) F = -F;
    float hw = r + 0.5 * px;
    st = vec3(sd * hw, r, px);
    at = wp + S * sd * hw + F * min(r, 0.2);
  }
`;
const THIN: MastForm = { key: 'grid-thin', mats: MATS.length, pars: `${INST_PARS}${LEVELS}${TABLE}${RIBBON}`, begin: /* glsl */ `
  vec3 transformed = vec3(0.0);
  {
    vec3 a, b; vec2 rr; float dens; int mm, mfl;
    vSt = vec3(0.0); vY = 0.0; vPW = vec3(0.0); vHazeW = vec3(0.0); vSide = vec3(1.0, 0.0, 0.0); vFace = vec3(0.0, 0.0, 1.0); vMC = vec4(0.0); vMR = vec4(0.0); vOwn = vec4(0.0); vLv = vec3(0.0);
    if (gridStrip(a, b, rr, dens, mm, mfl)) {
      float lv = floor(aO2.x + 0.001), reach = fract(aO2.x) * 2.0;
      if (reach < 0.01) { reach = 1.0; }
      vec3 o = instanceMatrix[3].xyz;
      float d = gridDist(o, aO2.w), n = gridNear(d, reach);
      bool tower = reach > 0.95 || abs(reach - 0.6) < 0.05;
      float mid = gridGone(d, tower ? uEnds.y : uReach.y);
      float show = lv < 0.5 ? (1.0 - n) * mid : lv < 1.5 ? n : (1.0 - mid) * gridGone(d, uReach.x);
      if (show > 0.0) {
        vec3 wa = (instanceMatrix * vec4(a, 1.0)).xyz, wb = (instanceMatrix * vec4(b, 1.0)).xyz, at, S, F;
        gridRibbon(position.x > 0.5 ? wb : wa, normalize(wb - wa), position.x > 0.5 ? rr.y : rr.x, position.y, at, vSt, S, F);
        transformed = transpose(mat3(instanceMatrix)) * (at - o);
        vPW = at; vHazeW = at; vY = mix(a.y, b.y, position.x);
        vSide = (viewMatrix * vec4(S, 0.0)).xyz; vFace = (viewMatrix * vec4(F, 0.0)).xyz;
        vMC = uMatC[mm]; vMR = vec4(uMatR[mm], (mfl & 1) != 0 ? 1.0 : 0.0, aO2.w);
        vOwn = vec4(mastRgb(aO1.y), aO1.x);
        vLv = vec3(show * dens, aO1.z, aO1.w);
      }
    }
  }` };
const WIRES: MastForm = { key: 'grid-wire', mats: MATS.length, pars: /* glsl */ `
  attribute vec4 aA;       // from, the sag
  attribute vec4 aB;       // to, half width
  attribute vec4 aC;       // material, age, length
  ${LEVELS}${RIBBON}`, begin: /* glsl */ `
  vec3 transformed;
  {
    float t = position.x; vec3 ab = aB.xyz - aA.xyz;
    vec3 wp = aA.xyz + ab * t - vec3(0.0, 4.0 * aA.w * t * (1.0 - t), 0.0), S, F;
    gridRibbon(wp, normalize(ab - vec3(0.0, 4.0 * aA.w * (1.0 - 2.0 * t), 0.0)), aB.w, position.y, transformed, vSt, S, F);
    vPW = transformed; vHazeW = transformed; vY = 0.0;
    vSide = (viewMatrix * vec4(S, 0.0)).xyz; vFace = (viewMatrix * vec4(F, 0.0)).xyz;
    int mm = int(aC.x + 0.5);
    vMC = uMatC[mm]; vMR = vec4(uMatR[mm], 0.0, 1.0); vOwn = vec4(0.0);
    vLv = vec3(gridGone(length(cameraPosition - wp), uReach.y), aC.y, 0.0);
  }` };

/** the shadow pass: only the middle level casts, its strips turned to the sun, a texel kept as often as the steel covers it */
function depthMaterial(u: object, thin: boolean): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${INST_PARS}${LEVELS}${thin ? `${TABLE}\nvarying float vCov;` : ''}`)
      .replace('#include <begin_vertex>', thin ? /* glsl */ `
        vec3 transformed = vec3(0.0); vCov = 0.0;
        vec3 a, b; vec2 rr; float dens; int mm, mfl;
        if (aO2.x < 0.999 && gridStrip(a, b, rr, dens, mm, mfl)) {
          vec3 A = mat3(instanceMatrix) * normalize(b - a), F = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
          vec3 S = cross(A, F); float sl = length(S); S = sl > 1e-3 ? S / sl : vec3(0.0);
          float r = position.x > 0.5 ? rr.y : rr.x, tx = 2.0 / (projectionMatrix[0][0] * uEnds.w), hw = max(r, 0.5 * tx);
          vCov = r / hw;
          transformed = (position.x > 0.5 ? b : a) + transpose(mat3(instanceMatrix)) * (S * position.y * hw);
        }` : 'vec3 transformed = position;');
    if (thin) sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCov;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= vCov) discard;`);
  };
  m.customProgramCacheKey = () => (thin ? 'grid-thin-depth' : 'grid-solid-depth');
  return m;
}

/** a list's instances: its own buffer, grown by half as needed, sent whole in one go (docs: ANGLE's part sends) */
interface List { mesh: THREE.Mesh | THREE.InstancedMesh; ib: THREE.InstancedInterleavedBuffer; cap: number }

export class PowerGrid {
  readonly group = new THREE.Group();
  /** steps with every change of the lines: physics and lights read again */
  version = 0;
  private kernel: Grid | null = null;
  private mem: WebAssembly.Memory | null = null;
  private pending: [Float32Array, Float32Array] | null = null;
  private pendingYards: Float32Array | null = null;
  private bodies: Promise<void> | null = null;
  private hasBodies = false;
  /** [near in full, near cut, near cut and giving way, middle, middle for its shadow alone, of each kind], [the middle level, its shadow alone, all else], [two wire lists] */
  private readonly solid: (List | null)[] = [];
  private readonly thin: (List | null)[] = [null, null, null];
  private readonly wire: (List | null)[] = [null, null];
  private readonly geoms: (THREE.BufferGeometry | null)[] = [];
  private stripGeom: THREE.BufferGeometry | null = null;
  private wireGeom: { attr: THREE.BufferAttribute; index: THREE.BufferAttribute }[] = [];
  private mats: THREE.Material[] = [];
  private depths: THREE.MeshDepthMaterial[] = [];
  private table: THREE.DataTexture | null = null;
  private tableVersion = -1;
  private readonly view = new Float32Array(33);
  private readonly size = new THREE.Vector2();
  private readonly last = new THREE.Vector3(Infinity, 0, 0);
  private dirty = false;
  private visible = true;
  private cullVersion = -1;
  private warmed: (() => boolean) | null = null;
  private readonly u = {
    uEnds: { value: new THREE.Vector4() }, uReach: { value: new THREE.Vector2() }, uTable: { value: null as THREE.Texture | null }, uRelief: { value: 0 },
    uMatC: { value: MATS.map((m) => new THREE.Vector4(m[0], m[1], m[2], m[3])) }, uMatR: { value: MATS.map((m) => new THREE.Vector2(m[4], m[5])) },
  };

  constructor(scene: THREE.Object3D, private readonly shared: SharedUniforms, private readonly q: Quality) {
    this.group.name = 'grid';
    scene.add(this.group);
    this.u.uEnds.value.set(q.grid, q.gridMid, 0.001, Math.max(256, q.shadowRes));
    this.u.uReach.value.set(q.gridFar, q.gridWires);
    this.u.uRelief.value = q.mastRelief;
  }

  async load(renderer: THREE.WebGLRenderer): Promise<void> {
    if (!this.q.gridFar) return;
    const [out, det] = await Promise.all([init(), loadKtx2(renderer, [`${TEX_ROOT}mast_detail.ktx2`, `${TEX_ROOT}mast_normal.ktx2`], { color: [false, false], aniso: 4, repeat: true })]);
    this.mem = out.memory;
    memory.add('grid', det.gpuBytes);
    {
      const n = PIECE, p = new Float32Array(n * 12), g = new THREE.BufferGeometry();
      for (let i = 0; i < n; i++) p.set([0, -1, i, 0, 1, i, 1, 1, i, 1, -1, i], i * 12);
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setIndex(new THREE.BufferAttribute(quads(n), 1));
      this.stripGeom = g;
    }
    this.wireGeom = SEGS.map((n) => {
      const p = new Float32Array((n + 1) * 6), ix: number[] = [];
      for (let i = 0; i <= n; i++) { p.set([i / n, -1, 0, i / n, 1, 0], i * 6); if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); }
      return { attr: new THREE.BufferAttribute(p, 3), index: new THREE.BufferAttribute(new Uint16Array(ix), 1) };
    });
    this.mats = [solidMaterial(this.shared, this.u, det.textures[0], det.textures[1], SOLID), thinMaterial(this.shared, this.u, THIN), thinMaterial(this.shared, this.u, WIRES), solidMaterial(this.shared, this.u, det.textures[0], det.textures[1], { ...SOLID, key: 'grid-solid-whole', whole: true })];
    // (every side of these is wound to look out, so the ones turned away are never shaded: half a millisecond in the big yard)
    this.mats[0].side = this.mats[3].side = THREE.FrontSide;
    this.depths = [depthMaterial(this.u, false), depthMaterial(this.u, true)];
    this.kernel = new Grid();
    if (this.pendingYards) await this.setYards(this.pendingYards);
    if (this.pending) this.setLines(...this.pending);
    this.syncTable();
    // (one of each program, its shadow's too, while the city loads)
    const nothing = new THREE.BufferGeometry();
    nothing.setAttribute('position', new THREE.BufferAttribute(new Int16Array(9), 3));
    nothing.setAttribute('aW', new THREE.BufferAttribute(new Int16Array(9), 3));
    nothing.setIndex([0, 1, 2]);
    const warm = [this.make('solid', nothing, 1, 0), this.make('solid', nothing, 1, 3), this.make('thin', this.stripGeom, 1, 0), this.make('wire', null, 1, 1)];
    for (const w of warm) { w.mesh.visible = true; if (w.mesh instanceof THREE.InstancedMesh) w.mesh.count = 1; else (w.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = 1; }
    this.warmed = warmPrograms(this.group, warm.map((w) => w.mesh), true);
  }

  private make(what: 'solid' | 'thin' | 'wire', src: THREE.BufferGeometry | null, cap: number, level: number): List {
    const g = what === 'wire' ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const n = what === 'wire' ? WIRE : INST;
    const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
    let mesh: THREE.Mesh | THREE.InstancedMesh;
    if (what === 'wire') {
      const w = this.wireGeom[level];
      g.setAttribute('position', w.attr); g.setIndex(w.index);
      ['aA', 'aB', 'aC'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, 4, i * 4)));
      mesh = new THREE.Mesh(g, this.mats[2]);
    } else {
      for (const [k, a] of Object.entries(src!.attributes)) g.setAttribute(k, a);
      g.setIndex(src!.getIndex());
      g.setAttribute('aO1', new THREE.InterleavedBufferAttribute(ib, 4, 16));
      g.setAttribute('aO2', new THREE.InterleavedBufferAttribute(ib, 4, 20));
      const im = new THREE.InstancedMesh(g, this.mats[what === 'thin' ? 1 : level === 3 ? 3 : 0], 0);
      // (the matrix lives with the rest of the instance, one buffer a list; three only binds it)
      im.instanceMatrix = new THREE.InterleavedBufferAttribute(ib, 16, 0) as unknown as THREE.InstancedBufferAttribute;
      im.count = 0;
      mesh = im;
    }
    // (the middle level casts, with the street's props: src/render/lighting SMALL_CASTERS; its shadow is the near one's too)
    const casts = what !== 'wire' && level !== 1 && level !== 3;
    mesh.name = casts ? 'props' : 'detail_grid';
    mesh.castShadow = casts;
    if (casts) mesh.customDepthMaterial = this.depths[what === 'solid' ? 0 : 1];
    if (level === 2) mainCull.castOnly.add(mesh);
    mesh.visible = false; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    return { mesh, ib, cap };
  }
  private fill(lists: (List | null)[], i: number, what: 'solid' | 'thin' | 'wire', src: () => THREE.BufferGeometry | null, n: number, ptr: number, level: number): void {
    let l = lists[i];
    if (!n) { if (l) l.mesh.visible = false; return; }
    const w = what === 'wire' ? WIRE : INST;
    if (!l || n > l.cap) {
      if (l) { this.group.remove(l.mesh); mainCull.castOnly.delete(l.mesh); memory.remove('grid', l.cap * w * 4); (l.mesh as THREE.InstancedMesh).dispose?.(); if (what === 'wire') l.mesh.geometry.dispose(); }
      const cap = Math.max(8, Math.ceil(n * 1.5));
      l = lists[i] = this.make(what, src(), cap, level);
      memory.add('grid', cap * w * 4);
      this.group.add(l.mesh);
    }
    (l.ib.array as Float32Array).set(new Float32Array(this.mem!.buffer, ptr, n * w));
    l.ib.needsUpdate = true;
    if (l.mesh instanceof THREE.InstancedMesh) l.mesh.count = n; else (l.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    l.mesh.visible = this.visible;
  }

  /** every line, all of them each time: line.rs HEAD and NODE floats, each span's ground */
  setLines(recs: Float32Array, ground: Float32Array): void {
    this.pending = [recs, ground];
    if (!this.kernel) return;
    this.kernel.set_lines(recs, ground);
    this.version++;
    this.dirty = true;
  }
  /** every yard, all of them each time: yard.rs HEAD and EDIT floats, `big` when one has a transformer whose body is a file */
  setYards(recs: Float32Array, big = true): Promise<void> | void {
    this.pendingYards = recs;
    if (!this.kernel) return;
    if (big && !this.hasBodies) {
      this.bodies ??= fetch(`${import.meta.env.BASE_URL}grid/gear.bin`).then(async (r) => { if (!r.ok) { console.warn(`grid/gear.bin: ${r.status}; the big transformers are left out`); this.hasBodies = true; return; } this.kernel!.set_bodies(new Uint8Array(await r.arrayBuffer())); this.hasBodies = true; });
      return this.bodies.then(() => { if (this.pendingYards) this.put(this.pendingYards); });
    }
    this.put(recs);
  }
  private put(recs: Float32Array): void {
    const k = this.kernel!;
    k.set_yards(recs);
    // (each thing on the ground under it)
    if (this.ground && recs.length) { const t = k.things(), h = new Float32Array(t.length / 6); for (let i = 0; i < h.length; i++) h[i] = this.ground(t[i * 6], t[i * 6 + 1]); k.settle(h); }
    this.version++; this.dirty = true;
  }
  /** the ground's height (m) at a place (east, north), for what stands in a yard; none: each yard at one height */
  ground: ((x: number, y: number) => number) | null = null;
  /** the strips' table again, when a new kind of thing stands */
  private syncTable(): void {
    const k = this.kernel!;
    if (k.version() === this.tableVersion && this.table) return;
    this.tableVersion = k.version();
    const texels = Math.max(1, k.table_len() * TEXELS), h = Math.ceil(texels / TW), data = new Float32Array(TW * h * 4);
    data.set(new Float32Array(this.mem!.buffer, k.table_ptr(), k.table_len() * TEXELS * 4));
    if (this.table) { memory.remove('grid', this.table.image.data!.byteLength); this.table.dispose(); }
    this.table = new THREE.DataTexture(data, TW, h, THREE.RGBAFormat, THREE.FloatType);
    this.table.needsUpdate = true;
    memory.add('grid', data.byteLength);
    this.u.uTable.value = this.table;
  }
  /** a kind's mesh, near in full (0), near cut (1) or middle (2), made the first time one of it is there */
  private form(k: number, lv: number): THREE.BufferGeometry {
    const at = k * 3 + lv;
    let g = this.geoms[at];
    if (!g) {
      const w = this.kernel!, v = lv === 2 ? w.mid_verts(k) : lv ? w.cut_verts(k) : w.near_verts(k), ix = lv === 2 ? w.mid_index(k) : lv ? w.cut_index(k) : w.near_index(k), b = new Uint8Array(v.byteLength + ix.byteLength);
      b.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)); b.set(new Uint8Array(ix.buffer, ix.byteOffset, ix.byteLength), v.byteLength);
      g = this.geoms[at] = solidGeometry(b.buffer, 0, v.length / 6, ix.length);
      memory.add('grid', b.byteLength);
    }
    return g;
  }

  setShown(on: boolean): void { this.visible = on; this.dirty = true; if (!on) for (const l of [...this.solid, ...this.thin, ...this.wire]) if (l) l.mesh.visible = false; }

  /** once a frame: the camera; the lists only when due */
  update(camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer): void {
    if (this.warmed?.()) this.warmed = null;
    const k = this.kernel, p = camera.position;
    if (!k || !this.mem || !this.visible) return;
    renderer.getDrawingBufferSize(this.size);
    this.u.uEnds.value.z = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, this.size.y);
    if (!this.dirty && this.last.distanceToSquared(p) < REFRESH * REFRESH && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.last.copy(p);
    this.cullVersion = viewCull.version;
    viewCull.pack(this.view, 0);
    const e = this.u.uEnds.value, r = this.u.uReach.value;
    k.select(this.view, p.x, p.y, p.z, e.x, e.y, r.x, r.y, this.q.shadowCascades > 0);
    this.syncTable();
    for (let i = 0; i < k.kinds(); i++) {
      // (the nearest kinds before the ground and what they hide; three has one place, 0, for all of them)
      const order = -1 / (1 + k.nearest(i));
      for (let l = 0; l < LISTS; l++) { const o = i * LISTS + l; this.fill(this.solid, o, 'solid', () => this.form(i, FORM[l]), k.solid_count(o), k.solid_ptr(o), LEVEL[l]); const m = this.solid[o]?.mesh; if (m) m.renderOrder = order; }
    }
    for (let i = 0; i < 3; i++) this.fill(this.thin, i, 'thin', () => this.stripGeom, k.thin_count(i), k.thin_ptr(i), [0, 2, 1][i]);
    for (let i = 0; i < 2; i++) this.fill(this.wire, i, 'wire', () => null, k.wire_count(i), k.wire_ptr(i), i);
  }
  /** the reaches again (a slider of the playground's; Quality.grid, gridMid, gridFar, gridWires) */
  reach(near: number, mid: number, far: number, wires: number): void { this.u.uEnds.value.x = near; this.u.uEnds.value.y = mid; this.u.uReach.value.set(far, wires); this.dirty = true; }
  redo(): void { this.dirty = true; }

  /** the towers as laid (lib.rs towers, 12 floats each), each span's lowest clearance, what is solid, the red lamps */
  towers(): Float32Array { return this.kernel?.towers() ?? new Float32Array(0); }
  clearances(): Float32Array { return this.kernel?.clearances() ?? new Float32Array(0); }
  solids(): Float32Array { return this.kernel?.solids() ?? new Float32Array(0); }
  /** its lights, for src/render/lights LocalLights.set (records.ts): the yards' floodlights, the red lamps on tops */
  lights(): Float32Array { return this.kernel?.lights() ?? new Float32Array(0); }
  /** the yards' gantries lines are pulled to (6 floats: x, y, turn, node's kind, yard, column), what stands in them (x, y, turn,
   *  gear, part, yard), how far each reaches in its own frame (4) */
  gates(): Float32Array { return this.kernel?.gates() ?? new Float32Array(0); }
  things(): Float32Array { return this.kernel?.things() ?? new Float32Array(0); }
  rects(): Float32Array { return this.kernel?.rects() ?? new Float32Array(0); }
  floors(): Float32Array { return this.kernel?.floors() ?? new Float32Array(0); }
  /** what a ray meets first (lib.rs pick): how far, right on it, its line, its node (-1 a wire) */
  pick(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): Float32Array { return this.kernel?.pick(ox, oy, oz, dx, dy, dz) ?? new Float32Array(0); }
  /** what stands in a yard a ray meets first (lib.rs pick_yard): how far, its yard, its part */
  pickYard(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): Float32Array { return this.kernel?.pick_yard(ox, oy, oz, dx, dy, dz) ?? new Float32Array(0); }
  /** the box round a part of a yard, or all of it (-1): least and most, three's axes */
  yardBox(yard: number, part: number): Float32Array { return this.kernel?.yard_box(yard, part) ?? new Float32Array(0); }
  lamps(): Float32Array { return this.kernel?.lamps() ?? new Float32Array(0); }
  get stats(): { draws: number; tris: number; near: number; thin: number[]; wires: number[]; kinds: number } {
    let draws = 0, tris = 0, near = 0;
    for (const l of [...this.solid, ...this.thin, ...this.wire]) if (l?.mesh.visible && !mainCull.castOnly.has(l.mesh)) {
      const n = l.mesh instanceof THREE.InstancedMesh ? l.mesh.count : (l.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount;
      draws++; tris += (l.mesh.geometry.getIndex()!.count / 3) * n; if (this.solid.includes(l)) near += n;
    }
    const k = this.kernel;
    return { draws, tris, near, thin: [0, 1, 2].map((i) => k?.thin_count(i) ?? 0), wires: [0, 1].map((i) => k?.wire_count(i) ?? 0), kinds: k?.kinds() ?? 0 };
  }
}
