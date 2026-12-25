// Boats that take on water, drawn (Quality.floodBodies; docs/research/sea-shore/05, 4.3): canoes with holes in them, a load, water
// already aboard or an engine gone. How each floats, fills, wallows or goes down is Rust's (wasm/accra-shore boats.rs), one call a
// frame for all of them; here is only the hand-over to what draws: her matrix in her batch (so her shadow, her flags and a click
// on her follow), her waterline, the table of holes her program cuts out of her sides (src/render/kit/material.ts KIT_HOLES), and
// for the few near ones the holes' broken edges, the water standing in her and what spouts in.
//
// A boat with nothing about her is not here at all: she costs what she always did, one compare a pixel. With none, nothing is
// loaded or made. Cost otherwise: a compare a frame a boat, the nearest `floodBodies` in full, for each of those one small draw of
// her holes' edges and one of her water (350 triangles), and a hull's pixels with a texel or five read.
// (TypeScript: GPU objects and hand-over; her motion, the edges, the sheet and the spray are made in Rust.)
import * as THREE from 'three';
import type { AssetPlace } from '../../data/worldEdits';
import { built, loadShore as load, memoryOf } from '../../shore/kernel';
import { HOLES_MOST, boatOf, holeOf, isBoat, type HullHoleRec } from '../../shore/boats';
import { memory } from '../../stream/memory';
import type { FlagRec } from '../flags/flags';
import { boatHoles, buoyLift, buoyOn } from '../kit/material';
import { CANOE_LENGTH, canoeSection } from '../kit/models';
import type { SharedUniforms } from '../materials';
import type { BoatBatch, PlacedAssets } from '../placedAssets';
import type { Floats } from '../water/floats';
import type { Splashes } from './splash';

const STATIONS = 29, LONG = 25, WIDE = 7, ROUND = 13, ON = 9, FLAT = (LONG - 1) * (WIDE - 1) * 6, TUBE = (ROUND - 1) * (ON - 1) * 6, MOST = LONG * WIDE + HOLES_MOST * ROUND * ON, WIDTH = 2 + HOLES_MOST * 3, SEEN = 160;

export interface FloodOptions {
  scene: THREE.Scene; assets: PlacedAssets; shared: SharedUniforms; most: number;
  floats: () => Floats | null; splashes: () => Splashes | null;
  /** the sea's level now over its mean (m) */
  tide: () => number;
  flags: { moved: (f: readonly FlagRec[]) => void } | null;
  foam: Promise<THREE.Texture>;
}
/** a boat that is here: whose, where in the batches, and what is made for her */
interface Aboard { id: string; b: BoatBatch; k: number; flags: FlagRec[]; rim: THREE.InstancedMesh | null; lean: Float32Array; row: number; m: THREE.Matrix4;
  /** as she was last drawn, the sea under her: of frame `on` */ as: THREE.Matrix4; on: number }

export class Floods {
  private k: built.Boats | null = null;
  private list: Aboard[] = [];
  private holes: HullHoleRec[] = [];
  private places = new Map<string, AssetPlace>();
  private readonly keys = new Map<string, number>();
  private readonly sheets: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  private sheetMat: THREE.MeshStandardMaterial | null = null;
  private readonly group = new THREE.Group();
  /** whose boats have something about them: another list, and the batches are made again */
  private about = '';
  /** the boats found next have long been where they end (the world being loaded) */
  private first = false;
  /** each batch's boats as they were put, for `im` holds them as they stand */
  private readonly base = new WeakMap<THREE.InstancedBufferAttribute, Float32Array>();
  private pose = 18;
  private stand = 21;
  private readonly tmp = new Float32Array(16);

  constructor(private readonly o: FloodOptions) {
    this.group.name = 'boats';
    this.group.matrixAutoUpdate = false;
    o.scene.add(this.group);
    o.assets.boatHook = {
      built: () => { for (const b of o.assets.boats) this.base.set(b.im, (b.im.array as Float32Array).slice()); this.gather(); },
      dragged: (id, m) => {
        const i = this.list.findIndex((a) => a.id === id);
        if (i < 0) return;
        this.tmp.set(m.elements);
        this.base.get(this.list[i].b.im)?.set(this.tmp, this.list[i].k * 16);
        this.k?.base(i, this.tmp);
      },
      rode: () => this.rode(),
      stands: (id) => this.list.find((a) => a.id === id)?.m ?? null,
    };
  }

  /** the boats' records and their holes as they are now. `loaded`: with the world, where a holed boat has long ended; one holed
   *  later fills before your eyes */
  async set(places: readonly AssetPlace[], holes: readonly HullHoleRec[], loaded = false): Promise<void> {
    this.places = new Map(places.filter((p) => isBoat(p.asset) && !p.hidden).map((p) => [p.id, p]));
    this.holes = holes.map(holeOf).filter((h) => !h.hidden && this.places.has(h.boat));
    const holed = new Set(this.holes.map((h) => h.boat)), about = [...this.places.values()].filter((p) => p.boat || holed.has(p.id)).map((p) => `${p.id}${holed.has(p.id) ? '*' : ''}`).sort().join();
    this.o.assets.holed = holed;
    if (!this.k && !about) return;
    await load();
    const [row, , , pose, stand, round, on] = built.Boats.sizes();
    if (row !== 16 + 1 + STATIONS * 3 + 8 || round !== ROUND || on !== ON) throw new Error('boats: the page and the kernel disagree');
    this.pose = pose; this.stand = stand;
    this.k ??= new built.Boats();
    if (loaded) this.first = !!about;
    if (about !== this.about) { this.about = about; this.o.assets.rebuild(); } else this.gather();
  }

  /** the boats with something about them found in the batches, and told to the kernel */
  private gather(): void {
    const k = this.k;
    if (!k) return;
    for (const a of this.list) this.drop(a);
    const holed = this.o.assets.holed, list: Aboard[] = [];
    for (const b of this.o.assets.boats) {
      if (!b.float) continue;
      b.ids.forEach((id, i) => {
        if (!this.places.get(id)?.boat && !holed.has(id)) return;
        this.dress(b);
        const flags = b.flags.slice(i * 3, i * 3 + 3);
        const m = new THREE.Matrix4().fromArray(this.base.get(b.im) ?? b.im.array, i * 16);
        // (her flags stand where she is put, all her moving in it)
        for (const f of flags) { f.float = undefined; f.frame = m; }
        list.push({ id, b, k: i, flags, rim: null, lean: new Float32Array([0, 0, 0, 1]), row: 0, m, as: new THREE.Matrix4(), on: -1 });
      });
    }
    this.list = list;
    const at = 17 + STATIONS * 3, size = at + 8, rows = new Float32Array(list.length * size), holes: number[] = [];
    list.forEach((a, i) => {
      const p = this.places.get(a.id)!, s = boatOf(p.boat), o = i * size, f = a.b.float!, afloat = Number.isFinite(f.rest[a.k]) && p.buoyant !== false;
      rows.set(a.m.elements, o);
      rows[o + 16] = CANOE_LENGTH;
      for (let j = 0; j < STATIONS; j++) {
        const t = j / (STATIONS - 1), [half, top] = canoeSection(t, 0);
        rows.set([half, canoeSection(t, Math.PI / 2)[1], top], o + 17 + j * 3);
      }
      let key = this.keys.get(a.id);
      if (key === undefined) this.keys.set(a.id, (key = this.keys.size + 1));
      const e = a.m.elements, sy = Math.hypot(e[4], e[5], e[6]);
      rows.set([key, s.load, s.age, s.engine ? 1 : 0, s.water, s.bail ? 1 : 0, afloat ? Math.max(0.05, f.hulls[a.k * 8 + 7]) : -1, afloat ? f.wl.array[a.k] * sy : 0], o + at);
      for (const h of this.holes.filter((x) => x.boat === a.id).slice(0, HOLES_MOST)) holes.push(i, h.along, (h.round * Math.PI) / 180, h.r, h.long, h.plug ? 0 : 1, h.seed);
    });
    k.set(rows, new Float32Array(holes), this.first);
    if (list.length) this.first = false;
    this.rode();
    this.cut();
    list.forEach((_, i) => this.rim(i));
    if (list.length && !this.sheets.length) void this.sheeting();
  }
  /** a batch's boats can lean and be cut: the attribute its program reads of them (material.ts LEAN_PARS) */
  private dress(b: BoatBatch): void {
    const n = b.ids.length;
    for (const m of b.meshes) {
      if (!m.userData.ownGeometry || m.geometry.getAttribute('aLean')) continue;
      const lean = (b.meshes.find((x) => x.geometry.getAttribute('aLean'))?.geometry.getAttribute('aLean') as THREE.InstancedBufferAttribute | undefined)
        ?? new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 === 3 ? 1 : 0)), 4);
      m.geometry.setAttribute('aLean', lean);
    }
  }
  private attr(b: BoatBatch, name: string): THREE.InstancedBufferAttribute | null {
    return (b.meshes.find((x) => x.geometry.getAttribute(name))?.geometry.getAttribute(name) as THREE.InstancedBufferAttribute | undefined) ?? null;
  }
  /** the table of holes (kernel `cuts`), each boat its row */
  private cut(): void {
    const n = this.list.length + 1, k = this.k!;
    let t = boatHoles.value;
    if (t.image.height < n) {
      memory.remove('shore', t.image.width * t.image.height * 16);
      t.dispose();
      const h = Math.max(8, 2 ** Math.ceil(Math.log2(n)));
      t = boatHoles.value = new THREE.DataTexture(new Float32Array(WIDTH * h * 4), WIDTH, h, THREE.RGBAFormat, THREE.FloatType);
      memory.add('shore', WIDTH * h * 16);
    }
    const d = t.image.data as Float32Array;
    d.fill(0);
    this.list.forEach((a, i) => {
      const c = k.cuts(i), at = this.attr(a.b, 'aLean');
      d.set(c, (i + 1) * WIDTH * 4);
      a.row = c[0] > 0 || c[1] > 0 ? i + 1 : 0;
      if (at) { const w = a.k * 4 + 3; at.array[w] = at.array[w] % 2 + 2 * a.row; at.needsUpdate = true; }
    });
    t.needsUpdate = true;
  }
  /** her holes' broken edges and the boards over the plugged ones, drawn by the boats' own program */
  private rim(i: number): void {
    const a = this.list[i], n = this.k!.rims(i);
    if (a.rim) { a.rim.removeFromParent(); a.rim.geometry.dispose(); a.rim.dispose(); a.rim = null; }
    if (!n) return;
    const at = this.k!.read(), by = this.k!.rim_bytes(), heap = memoryOf().buffer, g = new THREE.BufferGeometry();
    const f32 = (from: number, size: number) => new THREE.BufferAttribute(new Float32Array(heap, at + from * n * 4, n * size).slice(), size), u8 = (from: number, size: number, unit: boolean) => new THREE.BufferAttribute(new Uint8Array(heap, by + from * n, n * size).slice(), size, unit);
    g.setAttribute('position', f32(0, 3)); g.setAttribute('normal', f32(3, 3)); g.setAttribute('aKUv', f32(6, 2));
    g.setAttribute('color', u8(0, 3, true)); g.setAttribute('aKit', u8(3, 4, false));
    const f = a.b.float!, one = (x: ArrayLike<number>, size: number) => new THREE.InstancedBufferAttribute(Float32Array.from({ length: size }, (_, e) => x[a.k * size + e]), size);
    g.setAttribute('aBuoy', one(f.a.array, 4)); g.setAttribute('aBuoyV', one(f.v.array, 3)); g.setAttribute('aWL', one(f.wl.array, 1));
    g.setAttribute('aLean', new THREE.InstancedBufferAttribute(a.lean, 4));
    const m = (a.rim = new THREE.InstancedMesh(g, this.o.assets.kitFloat[1], 1));
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3);
    m.instanceMatrix.array.set(a.m.elements);
    m.name = 'props'; m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false;
    this.group.add(m);
  }
  private drop(a: Aboard): void { if (a.rim) { a.rim.removeFromParent(); a.rim.geometry.dispose(); a.rim.dispose(); a.rim = null; } }
  /** the sea's moving of them came from the place worker */
  private rode(): void {
    const v = this.ridden;
    this.list.forEach((a, i) => {
      const f = a.b.float!;
      for (let e = 0; e < 4; e++) v[e] = f.a.array[a.k * 4 + e];
      for (let e = 0; e < 3; e++) v[4 + e] = f.v.array[a.k * 3 + e];
      this.k!.ride(i, v);
      if (!a.rim) return;
      const g = a.rim.geometry, x = g.getAttribute('aBuoy') as THREE.BufferAttribute, y = g.getAttribute('aBuoyV') as THREE.BufferAttribute;
      x.array.set(v.subarray(0, 4)); y.array.set(v.subarray(4, 7)); x.needsUpdate = y.needsUpdate = true;
    });
  }
  private readonly ridden = new Float32Array(7);
  /** the last frame: which, its clock and the eye */
  private drawn = 0;
  private now = 0;
  private readonly from = { x: 0, y: 0, z: 0 };

  /** a frame at `t` (s, the page's clock), `dt` on; the eye at (x, z) */
  frame(dt: number, t: number, eye: { x: number; y: number; z: number }): void {
    const k = this.k;
    this.drawn++; this.now = t; this.from.x = eye.x; this.from.y = eye.y; this.from.z = eye.z;
    // (the last of them gone, the water that stood in her goes too: it was left in the sea as a pale boat, 24 Dec 2026)
    if (!k || !this.list.length) { for (const s of this.sheets) s.visible = false; return; }
    const riding = buoyOn.value > 0.5, r = k.frame(dt, t, eye.x, eye.z, riding ? this.o.tide() : buoyLift.value, this.o.most, riding), near = r % 256, stood = Math.floor(r / 256), v = this.tmp;
    if (stood) {
      const F = this.view(), at = k.stands_ptr() >> 2;
      for (let j = 0, o = at; j < stood; j++, o += this.stand) {
        const a = this.list[F[o]], arr = a.b.im.array as Float32Array;
        for (let e = 0; e < 16; e++) arr[a.k * 16 + e] = F[o + 1 + e];
        a.b.im.needsUpdate = true;
        a.m.fromArray(F, o + 1);
        for (let e = 0; e < 4; e++) a.lean[e] = F[o + 17 + e];
        const lean = this.attr(a.b, 'aLean');
        if (lean) { lean.array.set(a.lean, a.k * 4); lean.array[a.k * 4 + 3] += 2 * a.row; lean.needsUpdate = true; }
        if (a.rim) { a.rim.instanceMatrix.array.set(a.m.elements); a.rim.instanceMatrix.needsUpdate = true; (a.rim.geometry.getAttribute('aLean') as THREE.BufferAttribute).needsUpdate = true; }
        if (a.flags.length) this.o.flags?.moved(a.flags);
        for (const m of a.b.meshes) { const b = m.boundingSphere!, d = Math.hypot(b.center.x - a.m.elements[12], b.center.y - a.m.elements[13], b.center.z - a.m.elements[14]) + 9; if (d > b.radius) b.radius = d; }
      }
    }
    for (const a of this.list) if (a.rim) a.rim.visible = false;
    const floats = this.o.floats(), gen = this.o.assets.buoyGen;
    let wet = 0;
    for (let j = 0; j < near; j++) {
      let F = this.view();
      const at = (k.poses_ptr() >> 2) + j * this.pose, i = this.ids[k.near_ptr() / 4 + j], a = this.list[i], d = Math.hypot(F[at + 12] - eye.x, F[at + 13] - eye.y, F[at + 14] - eye.z);
      if (floats) { v.set(a.m.elements); floats.place(gen, a.b.float!.at, a.k, v, F[at + 16], F[at + 17] > 0.5); }
      a.as.fromArray(F, at); a.on = this.drawn;
      if (a.rim) a.rim.visible = d < SEEN;
      if (a.flags.length && d < SEEN * 2) {
        v.set(a.m.elements);
        a.m.fromArray(F, at);
        this.o.flags?.moved(a.flags);
        a.m.fromArray(v);
      }
      const sheet = this.sheets[wet];
      if (!sheet || d > SEEN) continue;
      sheet.matrix.fromArray(F, at);
      const many = k.sheet(i);
      if (!many) continue;
      F = this.view();
      const from = k.read() >> 2, b = (sheet.geometry.getAttribute('position') as THREE.InterleavedBufferAttribute).data;
      (b.array as Float32Array).set(F.subarray(from, from + many));
      b.clearUpdateRanges(); b.addUpdateRange(0, many); b.needsUpdate = true;
      sheet.geometry.setDrawRange(0, FLAT + ((many / 5 - LONG * WIDE) / (ROUND * ON)) * TUBE);
      sheet.matrixWorldNeedsUpdate = true;
      sheet.visible = true;
      wet++;
    }
    for (; wet < this.sheets.length; wet++) this.sheets[wet].visible = false;
    // what spouts in, with the shore's splashes
    const sp = this.o.splashes();
    if (sp && near && dt > 0) {
      const from = sp.from(eye), n = k.spouts(t, from.x, from.y);
      if (n) { const o = k.jets_ptr() >> 2; sp.put({ type: 'splash', zero: 0, n: [n / 12, 0, 0, 0, 0], ox: from.x, oz: from.y, data: this.view().slice(o, o + n).buffer }, true); }
    }
  }
  /** the kernel's memory, looked at again only when it has grown */
  private view(): Float32Array {
    const b = memoryOf().buffer;
    if (this.all.buffer !== b) { this.all = new Float32Array(b); this.ids = new Uint32Array(b); }
    return this.all;
  }
  private all = new Float32Array(0);
  private ids = new Uint32Array(0);

  /** the water that stands in the near ones */
  private async sheeting(): Promise<void> {
    if (this.sheetMat) return;
    const u = { uFoamT: { value: null as THREE.Texture | null }, uGrass: this.o.shared.uGrass };
    const m = (this.sheetMat = new THREE.MeshStandardMaterial({ roughness: 0.07, metalness: 0, transparent: true, side: THREE.DoubleSide,      // (its depth is written: the sea is laid on after it by depth, and came through the holes over it)
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // (what is behind keeps its mark: src/render/kit/material.ts FLOAT_MARK)
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aW;\nvarying vec2 vW;\nvarying vec3 vAt;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = aW; vAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vW; varying vec3 vAt; uniform sampler2D uFoamT; uniform vec4 uGrass;`)
        .replace('#include <color_fragment>', `
          bool pour = vW.x < -0.01;       // (what pours in through a hole: how far down it, under 0, and how far round)
          if (vW.x < 0.002 && !pour) discard;
          vec2 wp = vAt.xz; float wt = uGrass.x;
          // (clear over her planks where it is thin, green and brown with what floats in it where it is deep)
          // (bilge water: a hand of it already hides the ribs under it. At half this it could not be told from wet planks, Kobina, 24 Dec 2026)
          vec3 through = exp(-vW.x * vec3(10.0, 5.6, 7.0));
          float f1 = texture2D(uFoamT, wp * 0.9 + vec2(0.03, 0.02) * wt).r, f2 = texture2D(uFoamT, wp * 2.3 - vec2(0.05, -0.04) * wt).r;
          float lace = smoothstep(0.75 - vW.y * 0.9, 1.05 - vW.y * 0.6, f1 * 0.7 + f2 * 0.6) * smoothstep(0.02, 0.35, vW.y);
          vec3 vv = normalize(cameraPosition - vAt);
          float fres = 0.02 + 0.98 * pow(1.0 - clamp(abs(vv.y), 0.0, 1.0), 5.0);
          float body = 1.0 - dot(through, vec3(0.333)), thin = smoothstep(0.002, 0.02, vW.x);
          float a = max(max(body, fres), lace) * thin;
          diffuseColor.rgb = mix(vec3(0.1, 0.135, 0.105) * body, vec3(0.82), lace) * thin;
          diffuseColor.a = a;
          if (pour) {
            // (the sea's own green where it comes through, torn into white strings by the edge and the air as it falls, broken at its foot)
            float down = -vW.x - 0.02;
            vec2 q = down < 0.001 ? vec2(vAt.x + vAt.z, vAt.y) * 1.3 + wt * 0.4 : vec2(vW.y * 4.0, down * 0.55 - wt * 1.5);
            float g1 = texture2D(uFoamT, q).r, g2 = texture2D(uFoamT, vec2(q.x * 2.3 + 0.37, q.y * 1.7)).r, str = g1 * 0.6 + g2 * 0.4;
            float th = 0.72 - 0.5 * smoothstep(0.0, 0.8, down);
            lace = smoothstep(th - 0.1, th + 0.16, str) * smoothstep(0.0, 0.25, down);
            if (down > 0.7 && str < (down - 0.7) * 1.7) discard;
            diffuseColor.a = mix(0.72 + 0.22 * smoothstep(0.35, 0.0, down), 0.9, lace);
            diffuseColor.rgb = mix(vec3(0.05, 0.19, 0.165), vec3(0.8), lace) * diffuseColor.a;
          }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.07, 0.7, lace);')
        .replace('#include <normal_fragment_begin>', `
          float hurry = 1.0 + vW.y * 3.0;
          vec2 sl = (vec2(1.0, 0.4) * cos(dot(wp, vec2(7.1, 2.9)) + wt * 3.1) + vec2(-0.5, 1.0) * cos(dot(wp, vec2(-4.3, 8.9)) + wt * 3.9) + vec2(0.8, -0.7) * cos(dot(wp, vec2(13.0, -11.0)) + wt * 5.3)) * 0.034 * hurry;
          vec3 normal = normalize((viewMatrix * vec4(normalize(vec3(-sl.x, 1.0, -sl.y)), 0.0)).xyz);
          if (cameraPosition.y < vAt.y) normal = -normal;
          if (pour) {
            normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
            if (normal.z < 0.0) normal = -normal;
            vec2 nq = -vW.x < 0.021 ? vec2(vAt.x + vAt.z, vAt.y) * 1.7 + wt * 0.4 : vec2(vW.y * 6.0, -vW.x * 0.9 - wt * 1.9);
            normal = normalize(normal * 0.6 + vec3(0.0, 0.25, 0.4) + 0.9 * vec3(texture2D(uFoamT, nq).r - 0.5, 0.5 * (texture2D(uFoamT, nq + 0.5).r - 0.5), 0.0));
          }
          vec3 nonPerturbedNormal = normal;`);
    };
    m.customProgramCacheKey = () => 'boat-water';
    const ix: number[] = [];
    for (let i = 0; i < LONG - 1; i++) for (let j = 0; j < WIDE - 1; j++) { const p = i * WIDE + j; ix.push(p, p + 1, p + WIDE, p + WIDE, p + 1, p + WIDE + 1); }
    for (let h = 0; h < HOLES_MOST; h++) for (let i = 0; i < ON - 1; i++) for (let j = 0; j < ROUND - 1; j++) { const p = LONG * WIDE + (h * ON + i) * ROUND + j; ix.push(p, p + 1, p + ROUND, p + ROUND, p + 1, p + ROUND + 1); }
    u.uFoamT.value = await this.o.foam;
    for (let i = 0; i < this.o.most; i++) {
      const g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(new Float32Array(MOST * 5), 5).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0));
      g.setAttribute('aW', new THREE.InterleavedBufferAttribute(b, 2, 3));
      g.setIndex(ix);
      const s = new THREE.Mesh(g, m);
      s.name = 'props'; s.matrixAutoUpdate = false; s.frustumCulled = false; s.visible = false; s.receiveShadow = true;
      this.sheets.push(s);
      this.group.add(s);
    }
    memory.add('shore', this.o.most * MOST * 20);
  }

  /** the boat a place of the world is on, and where on her side: along her, round her (degrees), how far off it (m). As she is
   *  put; `drawn`: as the sea holds her in the last picture (a blow, a click on what is seen) */
  hit(at: THREE.Vector3, drawn = false): { id: string; along: number; round: number; off: number } | null {
    let best: { id: string; along: number; round: number; off: number } | null = null;
    const l = new THREE.Vector3(), m = new THREE.Matrix4();
    for (const b of this.o.assets.boats) b.ids.forEach((id, i) => {
      m.fromArray(b.im.array, i * 16);
      if (drawn) { const a = this.list.find((x) => x.id === id); if (a && a.on === this.drawn) m.copy(a.as); }
      const off0 = l.setFromMatrixPosition(m).distanceTo(at);
      if (off0 > 12) return;
      const sx = new THREE.Vector3().setFromMatrixScale(m), s = at.clone().applyMatrix4(m.invert()), t = s.x / CANOE_LENGTH + 0.5;
      const [half, top] = canoeSection(t, 0), keel = canoeSection(t, Math.PI / 2)[1], c = s.z / half, u = Math.max(0, (top - s.y) / (top - keel));
      // (over her gunwales it is that far off them: the air over her counted as her side, 23 Dec 2026)
      const off = Math.hypot((Math.hypot(c, u) - 1) * half * sx.z, Math.max(0, s.y - top) * sx.y) + Math.max(0, Math.abs(t - 0.5) - 0.5) * CANOE_LENGTH * sx.x;
      if (!best || off < best.off) best = { id, along: Math.min(0.98, Math.max(0.02, t)), round: (Math.min(Math.PI, Math.max(0, Math.atan2(u, c))) * 180) / Math.PI, off };
    });
    return best;
  }
  /** where the first of her side is along a ray, between `from` and `to` m, whether the sea is over it or not: a click on her. (The place
   *  where the ray first comes near her is short of her side, and above it where she is looked down on: a hole made there stood a hand
   *  higher than the click, 24 Dec 2026.) Below her waterline she curves away under the sea, and the ray of a click a hand under it passes
   *  beneath her: the plank it comes nearest is the one meant */
  along(ray: THREE.Ray, from = 0.3, to = 60): THREE.Vector3 | null {
    const p = new THREE.Vector3();
    let by: { id: string; along: number; round: number; off: number } | null = null;
    for (let t = from; t < to; t += 0.08) {
      let h = this.hit(ray.at(t, p), true);
      if (h && h.off < (by?.off ?? 0.5) && Math.sin((h.round * Math.PI) / 180) > 0.35 && h.along > 0.02 && h.along < 0.98) by = h;
      if (!h || h.off > 0.12) continue;
      for (let s = t + 0.01; s < t + 0.7; s += 0.01) { const n = this.hit(ray.at(s, p), true); if (!n || n.off > h.off) break; h = n; t = s; }
      if (h.off > 0.035) { t += 0.3; continue; }      // (past her end, or over her gunwale)
      return ray.at(t, p);
    }
    return by && (this.spot(by.id, by.along, by.round, true)?.at ?? null);
  }
  /** a boat as the sea holds her in the last picture; null: none, or nothing about her is worked out */
  stands(id: string): THREE.Matrix4 | null { const a = this.list.find((x) => x.id === id); return a && a.on === this.drawn ? a.as : null; }
  /** where a hole stands: its middle on her outside and the way out of it, in the world (as she stands, the sea's own moving left out; `drawn`: with it) */
  spot(boat: string, along: number, round: number, drawn = false): { at: THREE.Vector3; out: THREE.Vector3 } | null {
    for (const b of this.o.assets.boats) {
      const i = b.ids.indexOf(boat);
      if (i < 0) continue;
      const m = (drawn ? this.stands(boat) : null) ?? new THREE.Matrix4().fromArray(b.im.array, i * 16), a = (round * Math.PI) / 180, [z, y] = canoeSection(along, a), [half, top] = canoeSection(along, 0), keel = canoeSection(along, Math.PI / 2)[1];
      return { at: new THREE.Vector3((along - 0.5) * CANOE_LENGTH, y, z).applyMatrix4(m), out: new THREE.Vector3(0, -Math.sin(a) * half, Math.cos(a) * (top - keel)).transformDirection(m) };
    }
    return null;
  }
  /** she is struck at a place of the world (src/shore/boats.ts BLOWS): the holes she has now, for whoever keeps them (the game for
   *  the while, the editor as things of their own). One near another joins it. null: no boat there */
  async strike(at: THREE.Vector3, blow: { r: number; long: number }, near = 0.6): Promise<{ boat: string; holes: HullHoleRec[] } | null> {
    let h = this.hit(at, true);
    if (!h || !Number.isFinite(blow.r + blow.long)) return null;
    let i = this.list.findIndex((a) => a.id === h!.id);
    // (one the kernel does not know yet is looked for where she is put: a wave's height more, and again below as she floats)
    if (h.off > (i < 0 ? near + 0.9 : near)) return null;
    const who = h.id, batch = this.o.assets.boats.find((b) => b.ids.includes(who));
    if (i < 0 && !batch?.float) {
      // (on land and whole: her batch is made again with the program that cuts holes)
      const hole: HullHoleRec = { id: `hole-${h.id}-1`, name: 'Hull hole', boat: h.id, along: h.along, round: h.round, r: blow.r, long: blow.long, plug: false, seed: 1 };
      await this.set([...this.places.values()], [...this.holes, hole]);
      return { boat: h.id, holes: [hole] };
    }
    if (i < 0) {
      // (whole till now: she comes in as she floats, and then is struck)
      const p = this.places.get(h.id);
      if (!p) return null;
      this.places.set(h.id, { ...p, boat: p.boat ?? {} });
      await load();
      this.k ??= new built.Boats();
      this.gather();
      i = this.list.findIndex((a) => a.id === who);
      if (i < 0) return null;
      this.frame(0, this.now, this.from);
      h = this.hit(at, true);
      if (!h || h.id !== who || h.off > near) return null;
    }
    const v = this.k!.strike(i, h.along, (h.round * Math.PI) / 180, blow.r, blow.long), own: HullHoleRec[] = [], was = this.holes.filter((x) => x.boat === h.id);
    for (let o = 0; o < v.length; o += 6) {
      const old = was.find((x) => x.seed === v[o + 5]);
      own.push({ id: old?.id ?? `hole-${h.id}-${v[o + 5]}`, name: old?.name ?? 'Hull hole', boat: h.id, along: v[o], round: (v[o + 1] * 180) / Math.PI, r: v[o + 2], long: v[o + 3], plug: v[o + 4] < 0.02, seed: v[o + 5] });
    }
    this.holes = [...this.holes.filter((x) => x.boat !== h.id), ...own];
    this.o.assets.holed = new Set(this.holes.map((x) => x.boat));
    this.cut();
    this.rim(i);
    return { boat: h.id, holes: own };
  }
  /** how a boat is: src/shore/boats.ts HOW, the water in her (m3), how much more of it comes a second (l), how full, how far down (m);
   *  null: nothing about her */
  how(id: string): { state: number; water: number; flow: number; full: number; down: number } | null {
    const i = this.list.findIndex((a) => a.id === id), v = i >= 0 ? this.k!.how(i) : null;
    return v ? { state: v[0], water: v[1], flow: v[2] * 1000, full: v[3], down: v[4] } : null;
  }
}
