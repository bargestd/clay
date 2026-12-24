// The yards' pots and the gardens' ridges (Kobina, 14 Dec 2026: "potted plants on porches, steps and walls (cement and
// plastic pots, cut jerrycans, old tyres as planters) ... backyard gardens: beds or ridges"). What stands where is dealt
// in the building detail job (src/gen/yardPlants.ts, wasm/accra-gen yardplants.rs), which hands each chunk its records
// ready to draw: sorted by model, a colour and a matrix each (pack_props). The plants in the pots and on the ridges are
// the vegetation's own records (their foot at the pot's soil, the ridge's top), so they are drawn, faded and shadowed as
// every plant is; this draws only the pots, their soil and the ridges.
//
// One of each: the models are made once with the props kit (src/render/kit/build.ts: three.js lathes, a torus, boxes)
// in the kit's own material and texture array (src/render/kit/material.ts, public/textures/props_*.ktx2: the CC0
// concrete, plastic and rubber scans), so they add no texture and no program of their own. The pots wear their paint or
// plastic in the instance's colour. The soil in a pot and the ridges are the soil material: the roads' laterite scan
// (the road arrays, already loaded) read at the world's x and z through the anti-tiling sampler (src/render/antiTile.ts),
// its grain on a dark worked soil, so no two pieces of a ridge show the same patch. A ridge carries its own furrow floor
// to halfway to the next ridge, so a garden's bed is the soil throughout and the yard's own ground (laterite, a lawn)
// shows only round it (Kobina removed the compound ground's garden soil on 16 Dec 2026).
//
// Cost (perf-gate): MODELS draws at most and the pots' shadow casters; triangles a pot 120 to 250, a ridge piece 40;
// the soil's pixels two or three fetches (the sampler's cells) where the pixel is a ridge's or a pot's soil.
// Only the records within Quality.yardPots m of the camera are copied in, when the chunks change or the camera has moved
// REFRESH m (a copy of 16 floats a pot: the matrices are made in the worker); nothing a frame otherwise. No download.
// Quality.yardPots 0 (Low, Medium): none of this is made and no record arrives.
import * as THREE from 'three';
import { Kit, L, at } from './kit/build';
import { kitMaterial, kitTextures } from './kit/material';
import type { SharedUniforms } from './materials';
import { memory } from '../stream/memory';
import { viewCull } from './viewCull';
import { ANTI_TILE_GLSL, AT_CELL } from './antiTile';
import type { RoadUniforms } from './roadMaterial';
import { warmPrograms } from './warm';

/** floats a packed record (wasm yardplants.rs pack_props): model, linear r, g, b, a 4x4 matrix */
const REC = 20;
const REFRESH = 8;
/** pots 0..3 (cement, plastic, cut jerrycan, tyre), their soil 4..7, ridge pieces 8..9, the pots' far forms 10..13
 *  (6 sides, the soil in them: past NEAR times the range) */
const POTS = 4, RIDGES = 2, FAR0 = POTS * 2 + RIDGES, MODELS = FAR0 + POTS;
/** the pots' full models within this share of the range (Quality.yardPots), their far forms beyond */
const NEAR = 0.15;
/** a pot's reach for the view test (m) */
const REACH = 0.6;

/** the soil in a pot and on a ridge (the soil material takes its colour itself; this only for the far pots) */
const SOIL = 0x4a3324;
/** a ridge's mound (wasm yardplants.rs: its crops stand 0.2 m over the soil, the mound sunk 0.03): its crest's height
 *  over its foot, its half width at the soil, the steps across */
const RIDGE_H = 0.235, RIDGE_HALF = 0.42, RIDGE_SEG = 10;
/** a ridge's furrow floor: its half width (past half the ridges' spacing, wasm yardplants.rs RIDGE_STEP 0.95, so two
 *  ridges' floors overlap) and its height over the ridge's foot (the foot is RIDGE_SINK, 3 cm, under the ground) */
const FURROW_HALF = 0.52, FURROW_Y = 0.04;
/** a ridge's normals bent up towards its foot (the lowest FOOT_UP of its height and the lip under the soil face the
 *  sky as the ground does), so its foot shades as the soil round it and no dark rim reads as a trench */
const FOOT_UP = 0.4;
function footUp(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = g.getAttribute('position'), nrm = g.getAttribute('normal');
  const n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp(1 - pos.getY(i) / (FOOT_UP * RIDGE_H), 0, 1);
    n.fromBufferAttribute(nrm, i).lerp(up, t * t * (3 - 2 * t)).normalize();
    nrm.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}
/** the roads' scan the soil reads (roadMaterial.ts ROAD_LAYERS: laterite_rough) and its tile (m) */
const SOIL_LAYER = 9, SOIL_TILE = 2.2;
/** the worked soil's colour (linear) */
const SOIL_LIN = [0.16, 0.10, 0.07];

/** the soil: the laterite scan's grain (its brightness over its mean, anti-tiled at the world's x, z) on the gardens'
 *  dark worked soil; flat (with a world noise) until the road scans arrive or on Low */
function soilMaterial(road: RoadUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uAlbedo: road.uAlbedo, uTex: road.uTex });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSW;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vSW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vSW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2DArray uAlbedo;
        uniform float uTex;
        varying vec3 vSW;
        ${ANTI_TILE_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec2 w = vec2(vSW.x, -vSW.z);
          vec3 soil = vec3(${SOIL_LIN.map((v) => v.toFixed(3)).join(', ')});
          if (uTex > 0.5) {
            vec2 uv = w / ${SOIL_TILE.toFixed(2)}, dx = dFdx(uv), dy = dFdy(uv);
            AtS at = atAt(atHex(uv * ${(1 / AT_CELL).toFixed(4)}), uv, vec2(0.0), true);
            vec3 a;
            AT_ALB(a, at, uAlbedo, ${SOIL_LAYER}.0, dx, dy);
            vec3 mean = textureLod(uAlbedo, vec3(0.5, 0.5, ${SOIL_LAYER}.0), 16.0).rgb;
            float g = dot(a, vec3(0.3, 0.55, 0.15)) / max(0.02, dot(mean, vec3(0.3, 0.55, 0.15)));
            diffuseColor.rgb = soil * clamp(g, 0.35, 1.9);
          } else diffuseColor.rgb = soil;
        }`);
  };
  return m;
}

function potModels(): THREE.BufferGeometry[] {
  const geo: THREE.BufferGeometry[] = [];
  const conc = { layer: L.concrete, paint: 0 }, plastic = { layer: L.plastic, paint: 1 }, rubber = { layer: L.rubber, paint: 0.85 };
  // cement: cast in a mould, flaring to a thick rim (0.54 m across, 0.42 tall)
  geo.push(new Kit().lathe(0, 0, 0, [[0.001, 0.0], [0.15, 0.0], [0.16, 0.02], [0.24, 0.36], [0.27, 0.37], [0.275, 0.42], [0.25, 0.425], [0.235, 0.39]], 16, conc).done().single!);
  // plastic: thin wall, a rolled rim (0.41 across, 0.34 tall)
  geo.push(new Kit().lathe(0, 0, 0, [[0.001, 0.0], [0.13, 0.0], [0.14, 0.012], [0.19, 0.3], [0.205, 0.31], [0.207, 0.34], [0.196, 0.342], [0.187, 0.31]], 16, plastic).done().single!);
  // a jerrycan cut open along its side, lying flat (0.34 x 0.24, its cut 0.3 high)
  {
    const k = new Kit(), w = 0.34, d = 0.24, h = 0.3, t = 0.012;
    k.box(0, 0, 0, w, t, d, plastic);
    k.box(0, 0, -d / 2 + t / 2, w, h, t, plastic).box(0, 0, d / 2 - t / 2, w, h, t, plastic);
    k.box(-w / 2 + t / 2, 0, 0, t, h, d, plastic).box(w / 2 - t / 2, 0, 0, t, h, d, plastic);
    // (its handle, left on the end)
    k.add(new THREE.TorusGeometry(0.045, 0.012, 6, 10, Math.PI), at(w / 2 + 0.02, h * 0.75, 0, 0, Math.PI / 2, -Math.PI / 2), plastic);
    geo.push(k.done().single!);
  }
  // an old tyre lying flat, filled with soil (0.72 across, 0.2 tall)
  geo.push(new Kit().add(new THREE.TorusGeometry(0.26, 0.1, 10, 22), at(0, 0.1, 0, Math.PI / 2), rubber, { su: 1.6, sv: 0.6 }).done().single!);
  // the soil in each, just under its rim (the soil material: the surface only places it)
  const soil = { layer: L.concrete, paint: 0, tint: SOIL };
  geo.push(new Kit().cyl(0, 0.355, 0, 0.24, 0.24, 0.02, 14, soil).done().single!);
  geo.push(new Kit().cyl(0, 0.28, 0, 0.18, 0.185, 0.02, 14, soil).done().single!);
  geo.push(new Kit().box(0, 0.24, 0, 0.31, 0.02, 0.21, soil).done().single!);
  geo.push(new Kit().lathe(0, 0, 0, [[0.001, 0.19], [0.17, 0.17], [0.22, 0.12]], 14, soil).done().single!);
  // a ridge: a mound of RIDGE_H over its foot, RIDGE_HALF either side of its crest (a cosine squared across), its lip
  // sunk under the soil (wasm yardplants.rs RIDGE_SINK). Two models: a piece 1.2 m long (no ends: the pieces overlap,
  // one profile, so no seam shows) and the rounded end (a half dome towards +z)
  // (across: the lip under the ground, the furrow's floor a little over it out past halfway to the next ridge (two
  // ridges' floors overlap: the same soil at the same world place, so no seam), the mound rising from the floor)
  const prof: [number, number][] = [[-FURROW_HALF - 0.05, -0.03], [-FURROW_HALF, FURROW_Y]];
  for (let i = 0; i <= RIDGE_SEG; i++) {
    const x = -RIDGE_HALF + (2 * RIDGE_HALF * i) / RIDGE_SEG;
    prof.push([x, FURROW_Y + (RIDGE_H - FURROW_Y) * Math.cos((Math.PI / 2) * (x / RIDGE_HALF)) ** 2]);
  }
  prof.push([FURROW_HALF, FURROW_Y], [FURROW_HALF + 0.05, -0.03]);
  {
    const pos: number[] = [], idx: number[] = [];
    for (const [x, y] of prof) pos.push(x, y, -0.6, x, y, 0.6);
    for (let i = 0; i + 1 < prof.length; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, b, c, c, b, d); }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setIndex(idx);
    g.computeVertexNormals();
    geo.push(new Kit().add(footUp(g), new THREE.Matrix4(), { layer: L.concrete, paint: 0 }).done().single!);
  }
  {
    // (the half profile, from the lip in to the crest: a lathe's faces look out)
    const half = prof.filter(([x]) => x >= 0).reverse().map(([x, y]) => new THREE.Vector2(Math.max(1e-4, x), y));
    geo.push(new Kit().add(footUp(new THREE.LatheGeometry(half, 10, -Math.PI / 2, Math.PI)), new THREE.Matrix4(), { layer: L.concrete, paint: 0 }).done().single!);
  }
  // the far forms: six sides, the soil in the same mesh (it takes the pot's colour: past NEAR, too small to tell)
  geo.push(new Kit().cyl(0, 0, 0, 0.16, 0.27, 0.42, 6, conc, false).cyl(0, 0.36, 0, 0.25, 0.25, 0.01, 6, soil).done().single!);
  geo.push(new Kit().cyl(0, 0, 0, 0.14, 0.205, 0.34, 6, plastic, false).cyl(0, 0.29, 0, 0.19, 0.19, 0.01, 6, soil).done().single!);
  geo.push(new Kit().box(0, 0, 0, 0.34, 0.3, 0.24, plastic).box(0, 0.3, 0, 0.32, 0.005, 0.22, soil).done().single!);
  geo.push(new Kit().cyl(0, 0, 0, 0.36, 0.36, 0.2, 8, rubber, false).cyl(0, 0.18, 0, 0.2, 0.2, 0.01, 8, soil).done().single!);
  return geo;
}

export class YardPots {
  private readonly meshes: THREE.InstancedMesh[] = [];
  /** the chunks' records (public for the look drivers: tools/looks/yardplants.mjs) */
  readonly chunks = new Map<number, Float32Array>();
  private dirty = false;
  private readonly at = new THREE.Vector3(1e9, 0, 1e9);
  private viewV = -1;
  private bytes = 0;
  private readonly counts = new Int32Array(MODELS);
  private shown = true;
  private warmed: (() => boolean) | null;

  constructor(private readonly scene: THREE.Scene, shared: SharedUniforms, renderer: THREE.WebGLRenderer, kitTex: number,
    road: RoadUniforms, private range: number) {
    void kitTextures(renderer, kitTex);
    const mat = kitMaterial(shared, THREE.FrontSide), soil = soilMaterial(road);
    const isSoil = (i: number) => (i >= POTS && i < FAR0);
    potModels().forEach((g, i) => {
      g.computeBoundingSphere();
      this.meshes.push(this.make(i, g, isSoil(i) ? soil : mat, 16));
    });
    // (both programs, instanced, used while the city loads: one of no size each with the real meshes' geometry)
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.warmed = warmPrograms(scene, [0, POTS].map((k) => {
      const w = new THREE.InstancedMesh(this.meshes[k].geometry, this.meshes[k].material, 1);
      if (k === 0) w.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3);
      w.setMatrixAt(0, zero);
      w.name = 'props';
      return w;
    }), true);
  }

  /** model k's instanced mesh for `cap` instances, in the scene */
  private make(k: number, g: THREE.BufferGeometry, mat: THREE.Material, cap: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(g, mat, cap);
    // (the soil takes no colour: it is its own; an instance colour would multiply it)
    if (k < POTS || k >= FAR0) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    m.count = 0;
    m.frustumCulled = false;
    // (the pots cast; their soil and the ridges do not, being low)
    m.castShadow = k < POTS || k >= FAR0;
    m.receiveShadow = true;
    m.visible = false;
    m.name = 'props';
    this.scene.add(m);
    return m;
  }

  /** a building detail chunk's records (null: it went) */
  set(key: number, recs: Float32Array | null | undefined): void {
    if (recs && recs.length) this.chunks.set(key, recs);
    else if (!this.chunks.delete(key)) return;
    this.dirty = true;
  }

  /** once a frame: refill when the chunks changed, the view changed or the camera moved REFRESH m */
  update(camera: THREE.Camera): void {
    if (this.warmed?.()) this.warmed = null;
    const p = camera.position;
    if (!this.dirty && this.viewV === viewCull.version && (p.x - this.at.x) ** 2 + (p.z - this.at.z) ** 2 < REFRESH * REFRESH) return;
    this.dirty = false;
    this.viewV = viewCull.version;
    this.at.copy(p);
    this.fill(p);
  }

  private fill(p: THREE.Vector3): void {
    const r2 = (this.range + REFRESH) ** 2, n2 = (this.range * NEAR) ** 2;
    const counts = this.counts.fill(0);
    // (count, then grow what is short)
    for (const a of this.chunks.values()) {
      for (let o = 0; o < a.length; o += REC) {
        const dx = a[o + 16] - p.x, dz = a[o + 18] - p.z, d2 = dx * dx + dz * dz;
        if (d2 > r2) continue;
        const m = a[o];
        if (m >= POTS) counts[POTS * 2 + (Math.round((m - POTS) * 8) & (RIDGES - 1))]++;
        else if (d2 > n2) counts[FAR0 + (m | 0)]++;
        else { counts[m | 0]++; counts[(m | 0) + POTS]++; }
      }
    }
    let bytes = 0;
    for (let k = 0; k < MODELS; k++) {
      let mesh = this.meshes[k];
      if (counts[k] > mesh.instanceMatrix.count) {
        // (a new mesh, the old one's buffers let go: as the props do, src/render/props.ts)
        this.scene.remove(mesh);
        mesh.dispose();
        mesh = this.meshes[k] = this.make(k, mesh.geometry, mesh.material as THREE.Material, Math.ceil(counts[k] * 1.5));
      }
      mesh.count = 0;
      bytes += mesh.instanceMatrix.array.byteLength + (mesh.instanceColor?.array.byteLength ?? 0);
    }
    for (const a of this.chunks.values()) {
      for (let o = 0; o < a.length; o += REC) {
        const x = a[o + 16], y = a[o + 17], z = a[o + 18];
        const dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz;
        if (d2 > r2 || !viewCull.keeps(x, y + 0.3, z, REACH)) continue;
        const m = a[o];
        if (m >= POTS) this.put(this.meshes[POTS * 2 + (Math.round((m - POTS) * 8) & (RIDGES - 1))], a, o);
        else if (d2 > n2) this.put(this.meshes[FAR0 + (m | 0)], a, o);
        else { this.put(this.meshes[m | 0], a, o); this.put(this.meshes[(m | 0) + POTS], a, o); }
      }
    }
    for (const m of this.meshes) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.visible = this.shown && m.count > 0;
    }
    if (bytes !== this.bytes) { memory.remove('yardPots', this.bytes); memory.add('yardPots', bytes); this.bytes = bytes; }
  }

  private put(mesh: THREE.InstancedMesh, a: Float32Array, o: number): void {
    const i = mesh.count++;
    (mesh.instanceMatrix.array as Float32Array).set(a.subarray(o + 4, o + 20), i * 16);
    if (mesh.instanceColor) (mesh.instanceColor.array as Float32Array).set(a.subarray(o + 1, o + 4), i * 3);
  }

  /** shown or hidden (the cost bench, tools/looks/yardplantsprof.mjs) */
  show(on: boolean): void {
    this.shown = on;
    for (const m of this.meshes) m.visible = on && m.count > 0;
  }

  /** the range (Quality.yardPots), live */
  setRange(m: number): void { this.range = m; this.dirty = true; }

  dispose(): void {
    for (const m of this.meshes) { this.scene.remove(m); m.geometry.dispose(); m.dispose(); }
    for (const m of new Set(this.meshes.map((x) => x.material as THREE.Material))) m.dispose();
    memory.remove('yardPots', this.bytes);
  }
}

/** where the building detail layer hands the chunks' records (src/stream/layers.ts): held until the pots exist */
let sink: YardPots | null = null;
const early = new Map<number, Float32Array | null>();
export const yardPropsSink = {
  set(key: number, recs: Float32Array | null | undefined): void {
    if (sink) sink.set(key, recs);
    else if (recs?.length) early.set(key, recs);
    else early.delete(key);
  },
  attach(p: YardPots | null): void {
    sink = p;
    if (p) { for (const [k, r] of early) p.set(k, r); early.clear(); }
  },
};
