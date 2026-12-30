// What stands along the railway, drawn: crossings' barriers and lamps, signs, signals, boards, buffer stops, cabinets, and platforms (docs/research/railways 02, 03).
// Every model is made in Rust, once a size (wasm/accra-train side.rs), and placed many times; which are near, far or past their reach, and how each crossing and signal
// stands as the train comes, is Rust too (SideSet, LineLife). Here: one material for all of it, the picture its words are written into, and the copies to the GPU.
//
// Cost: a draw a sort and level that is in reach (two of a kind at most), nothing past it; on the CPU a call a frame, and the lists anew only when the eye has moved a
// metre or a crossing works. One 1024 x 2048 picture of words, written when they change. Platforms: two draws each (the slab in the road's own material). None placed:
// nothing made.
import * as THREE from 'three';
import type { SharedUniforms } from '../render/materials';
import { wearNoiseTexture } from '../render/wearNoise';
import { memory } from '../stream/memory';
import { solidGeometry } from '../stream/layers';
import * as K from '../wasm/train/accra_train.js';
import { GUARDS, THINGS, type RailBook } from './book';
import { TOP, type RailLaid } from './laid';
import { floats } from './pesaDesk';

// (side.rs `id`): colour, roughness, metal
const PAINT: [number, number, number][] = [[0x9a9fa1, 0.5, 0.75], [0xe9e8e1, 0.45, 0], [0xb01a16, 0.42, 0], [0x17181a, 0.5, 0], [0x8f9796, 0.5, 0.1], [0xa09b90, 0.92, 0], [0xe0a412, 0.45, 0], [0x5b3a28, 0.85, 0.2], [0x59483a, 0.92, 0],
  [0x3a0705, 0.2, 0], [0x3a0705, 0.2, 0], [0x062a14, 0.2, 0], [0x3a2504, 0.2, 0], [0x3a0705, 0.2, 0], [0xf2f1ea, 0.4, 0], [0xf0b81a, 0.4, 0], [0x6b1d1b, 0.5, 0.15], [0xf4f4ee, 0.3, 0], [0xcfc6ae, 0.9, 0], [0x2b5b86, 0.5, 0], [0x3a0705, 0.2, 0]];
const VERT = /* glsl */`
attribute vec4 aP; attribute vec4 iState; uniform vec3 uPaint[21]; uniform vec2 uLook[21];
varying vec3 sdCol; varying vec2 sdLook, sdUv; varying vec3 sdAt; flat varying int sdId; flat varying vec3 sdSt;
void sdMove(inout vec3 p, inout vec3 n) {
  float a = 0.0; vec2 o = vec2(0.0);
  if (aP.y > 1.5) { a = (1.0 - iState.x) * 0.8; o = vec2(0.0, ${(5.6).toFixed(2)}); float c = cos(a), s = sin(a); vec2 q = vec2(p.z, p.y - o.y); p.z = q.x * c - q.y * s; p.y = q.x * s + q.y * c + o.y; q = n.zy; n.z = q.x * c - q.y * s; n.y = q.x * s + q.y * c; return; }
  if (aP.y > 0.5) { a = (1.0 - iState.x) * 1.45; o = vec2(0.0, 1.05); float c = cos(a), s = sin(a); vec2 q = p.xy - o; p.xy = vec2(q.x * c - q.y * s, q.x * s + q.y * c) + o; n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c); }
}`;
const CELLS = 16, COLS = 2;
function material(shared: SharedUniforms, words: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }), c = new THREE.Color();
  const u = { uPaint: { value: PAINT.map(([h]) => { c.setHex(h); return new THREE.Vector3(c.r, c.g, c.b); }) }, uLook: { value: PAINT.map(([, r, k]) => new THREE.Vector2(r, k)) }, uWords: { value: words }, uSdNoise: { value: wearNoiseTexture() }, uNight: shared.uNight };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 sdPos = position; sdMove(sdPos, objectNormal);')
      .replace('#include <begin_vertex>', `vec3 transformed = sdPos; int sdK = int(aP.x + 0.5); sdId = sdK; int sdC = sdK > 127 ? sdK - 128 : sdK; sdCol = uPaint[sdC]; sdLook = uLook[sdC]; sdSt = iState.xyz; sdAt = (modelMatrix * instanceMatrix * vec4(sdPos, 1.0)).xyz;
        sdUv = (vec2(mod(iState.z, ${COLS}.0), floor(iState.z / ${COLS}.0)) + aP.zw / 255.0) / vec2(${COLS}.0, ${CELLS}.0); sdUv.y = 1.0 - sdUv.y;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 sdCol; varying vec2 sdLook, sdUv; varying vec3 sdAt; flat varying int sdId; flat varying vec3 sdSt; uniform sampler2D uWords, uSdNoise; uniform float uNight;')
      .replace('#include <color_fragment>', /* glsl */`
        // sun-bleached paint, dust off the track low down, rain's streaks on concrete: three noise reads at scales that do not meet
        vec4 sdA = textureLod(uSdNoise, sdAt.xz * 0.23 + sdAt.y * 0.11, 0.0), sdB = textureLod(uSdNoise, vec2(sdAt.x + sdAt.z, sdAt.y * 0.21) * 1.7, 0.0), sdF = texture2D(uSdNoise, vec2(sdAt.x * 3.1 + sdAt.y * 1.3, sdAt.z * 3.1 + sdAt.y * 2.3));
        vec3 sdc = sdCol; float sdDirt = 0.10 + 0.22 * sdA.r * sdB.g; if (sdId == 5 || sdId == 18) { sdc *= 0.72 + 0.34 * sdB.r + 0.22 * (sdF.g - 0.5); sdDirt += 0.12 * sdA.g; } else if (sdId == 8 || sdId == 7) sdc *= 0.6 + 0.7 * sdF.r;
        // (thin on black and on lamps' glass, where a little shows as much)
        if (sdId == 3 || (sdId > 8 && sdId < 14)) sdDirt *= 0.22;
        sdc = mix(sdc, vec3(0.27, 0.17, 0.095), sdDirt);
        if (sdId == 14 || sdId == 15) sdc = mix(sdc, vec3(0.012), texture2D(uWords, sdUv).r); if (sdId > 127) sdc = mix(sdc, vec3(0.82), texture2D(uWords, sdUv).r);
        diffuseColor.rgb = sdc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = min(1.0, sdLook.x + sdDirt * 0.6);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sdLook.y * (1.0 - sdDirt);')
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        float sdPh = fract(sdSt.y * 0.9); bool sdFl = sdSt.y > 0.0;
        if ((sdId == 9 && sdFl && sdPh < 0.5) || (sdId == 10 && sdFl && sdPh >= 0.5)) totalEmissiveRadiance += vec3(1.0, 0.008, 0.003) * mix(3.0, 1.1, uNight);
        if (sdId == 20) totalEmissiveRadiance += sdFl ? vec3(1.0, 0.008, 0.003) * mix(3.0, 1.1, uNight) : vec3(0.0);
        if (sdId == 13 && sdSt.x > 0.5) totalEmissiveRadiance += vec3(1.0, 0.008, 0.003) * mix(3.0, 1.1, uNight); if (sdId == 11 && sdSt.x < 0.5) totalEmissiveRadiance += vec3(0.01, 1.0, 0.2) * mix(2.0, 0.8, uNight);
        if (sdId == 17) totalEmissiveRadiance += vec3(1.0, 0.96, 0.88) * 6.0 * uNight;`);
  };
  m.customProgramCacheKey = () => 'rail-side'; return m;
}
/** its shadow: the same turn of a boom and an arm */
function shade(): THREE.MeshDepthMaterial { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uPaint: { value: PAINT.map(() => new THREE.Vector3()) }, uLook: { value: PAINT.map(() => new THREE.Vector2()) } }); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`).replace('#include <begin_vertex>', 'vec3 transformed = position, sdN = vec3(0.0, 1.0, 0.0); sdMove(transformed, sdN);'); }; m.customProgramCacheKey = () => 'rail-side-shade'; return m; }
function geometry(m: K.Model): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.places(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.normals(), 4, true)); g.setAttribute('aP', new THREE.BufferAttribute(m.paint(), 4)); const i = m.indices(); g.setIndex(new THREE.BufferAttribute(i, 1)); m.free(); memory.add('trains', bytes(g)); return g; }
const bytes = (g: THREE.BufferGeometry): number => Object.values(g.attributes).reduce((n, a) => n + a.array.byteLength, g.index?.array.byteLength ?? 0);

/** the words on the boards, one byte a point, a cell of 512 x 128 each */
class Words {
  readonly tex: THREE.CanvasTexture; private readonly g: CanvasRenderingContext2D; private readonly of = new Map<string, number>();
  constructor(aniso: number) { const c = document.createElement('canvas'); c.width = 1024; c.height = 2048; this.g = c.getContext('2d', { alpha: false })!; this.g.fillStyle = '#000'; this.g.fillRect(0, 0, 1024, 2048); this.tex = new THREE.CanvasTexture(c); this.tex.anisotropy = aniso; memory.add('trains', 1024 * 2048 * 5.34); }
  /** `shape`: a board's width over its height, so that letters keep theirs */
  cell(text: string, shape: number): number {
    if (!text) text = ' '; const key = `${shape.toFixed(2)}|${text}`; let k = this.of.get(key); if (k !== undefined) return k; if (this.of.size >= CELLS * COLS) this.of.clear();
    this.of.set(key, k = this.of.size); const g = this.g, x = (k % COLS) * 512, y = Math.floor(k / COLS) * 128, rows = text.split('|'); g.save(); g.beginPath(); g.rect(x, y, 512, 128); g.clip(); g.fillStyle = '#000'; g.fillRect(x, y, 512, 128);
    // (drawn as the board is and squeezed into its cell)
    g.translate(x + 256, y + 64); g.scale(4 / shape, 1); const wide = 128 * shape * 0.9; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; let px = Math.min(96, 112 / rows.length); g.font = `700 ${px}px "Helvetica Neue", Arial, sans-serif`; const most = Math.max(...rows.map((t) => g.measureText(t).width)); if (most > wide) { px *= wide / most; g.font = `700 ${px}px "Helvetica Neue", Arial, sans-serif`; }
    rows.forEach((t, i) => g.fillText(t, 0, (i - (rows.length - 1) / 2) * px * 1.12 + px * 0.05)); g.restore(); this.tex.needsUpdate = true; return k;
  }
}
/** a board's width over its height (side.rs) */
const SHAPE: Record<number, number> = { 4: 2, 9: 2.6, 11: 1.35, 12: 1.12, 13: 1.12, 14: 1.77, 15: 4.46 };
const BOARD_ROOF = 4.8;

export interface SideReach { near: number; far: number }
interface Sort { kind: number; size: number; meshes: THREE.InstancedMesh[]; state: THREE.InstancedBufferAttribute[] }
export class RailSide {
  private readonly words: Words; private readonly mat: THREE.MeshStandardMaterial; private readonly shade = shade();
  private readonly geo = new Map<string, THREE.BufferGeometry>(); private sorts: Sort[] = []; private plats: { key: string; objects: THREE.Mesh[] }[] = [];
  private set: K.SideSet | null = null; life: K.LineLife | null = null; private was = new Map<string, number>();
  /** each crossing's and signal's place in `life`, by id */
  readonly at = new Map<string, number>();
  constructor(private readonly scene: THREE.Scene, shared: SharedUniforms, private readonly road: THREE.Material, aniso: number, readonly reach: SideReach) { this.words = new Words(aniso); this.mat = material(shared, this.words.tex); }

  private numbers = new Map<string, number>();
  /** stood anew as the document is now; `ground` the ground's height; `runs`: the line driven on, whose buffers a train can go through */
  build(book: RailBook, laid: RailLaid, ground: (x: number, y: number) => number, runs: string, smashed: 'start' | 'end' | null = null): void {
    const sorts: { kind: number; size: number }[] = [], key = new Map<string, number>(), rows: number[] = [], xs: number[] = [], gs: number[] = []; this.at.clear(); this.numbers = new Map(book.lines.map((l, k) => [l.id, k])); const ids: string[] = [];
    const sort = (kind: number, size: number): number => { const k = `${kind}|${size}`; let n = key.get(k); if (n === undefined) { key.set(k, n = sorts.length); sorts.push({ kind, size }); } return n; };
    const put = (kind: number, size: number, x: number, y: number, h: number, drives: number, text = '', up = 0): void => { rows.push(sort(kind, size), x, ground(x, y) + up, y, h, drives, SHAPE[kind] ? this.words.cell(kind === 4 ? 'STOP' : text, SHAPE[kind]) : 0, 0); };
    const line = (id: string): boolean => !book.lines.find((l) => l.id === id)?.hidden;
    for (const c of book.crossings) {
      if (c.hidden || !line(c.line)) continue;
      const s = laid.near(c.line, c.at)![0], w = laid.way(c.line)!, g = GUARDS.indexOf(c.guard), t = (c.turn_deg * Math.PI) / 180; let d = -1;
      { d = xs.length / 4; this.at.set(c.id, d); ids.push(c.id); xs.push(s, c.wide_m / 2 / Math.max(0.3, Math.cos(t)), g === 3 ? 1 : 0, this.numbers.get(c.line) ?? 0); }
      const q = K.crossing_gear(w, s, c.wide_m, t, g, c.warning_signs, c.stop_signs, (c.bollards ? 1 : 0) + (c.blocks ? 2 : 0), Math.min(60, Math.max(20, c.road_m * 0.7)), ...laid.past(c));
      for (let i = 0; i < q.length; i += 6) put(q[i], q[i + 1], q[i + 2], q[i + 3], q[i + 4], q[i + 5] ? d : -1);
    }
    const plats: string[] = [];
    for (const t of book.things) {
      if (t.hidden || !line(t.line)) continue;
      const def = THINGS[t.what], p = laid.stand(t); if (!def || !p) continue;
      if (def.kind === 100) { plats.push(t.id); continue; } if (def.kind === 101) continue; // (src/rail/station.ts)
      // (a stop at a station: the station has the name on its own signs)
      if (t.what === 'stop' && book.things.some((q) => q.what === 'station' && !q.hidden && q.line === t.line && Math.abs(laid.near(q.line, q.at)![0] - laid.near(t.line, t.at)![0]) < q.long_m / 2)) continue;
      let d = def.kind === 7 ? -2 : -1;
      if (def.kind === 9 || def.kind === 10) { const n = gs.length / 5; this.at.set(t.id, n); gs.push(laid.near(t.line, t.at)![0], t.faces === 'up the line' ? 1 : -1, 1200, def.kind === 10 ? 1 : 0, this.numbers.get(t.line) ?? 0); d = 10000 + n; }
      put(def.kind, def.kind === 0 ? Math.round(t.long_m * 2) / 2 : 0, p[0], p[1], p[2], d, t.text, def.kind === 7 || def.kind === 8 ? TOP : 0);
    }
    for (const l of book.lines) if (!l.hidden && l.pts.length > 1) for (const [on, s, turn] of [[l.buffer_start && !(smashed === 'start' && l.id === runs), 1.4, 0], [l.buffer_end && !(smashed === 'end' && l.id === runs), laid.way(l.id)!.length() - 1.4, Math.PI]] as const) if (on) { const [x, y, h] = laid.at(l.id, s); put(l.kind === 'new' ? 7 : 8, 0, x, y, h + turn, -2, '', TOP); }
    // what works, kept as it stands while only places change
    const life = new K.LineLife(Float64Array.from(xs), Float64Array.from(gs), book.lines.length); if (this.life) { life.carry(this.life, Int32Array.from(ids, (id) => this.was.get(id) ?? -1)); this.life.free(); } this.life = life; this.was = new Map(ids.map((id, k) => [id, k]));
    this.set?.free(); this.set = new K.SideSet(Float64Array.from(rows), sorts.length); this.lay(sorts);
    this.platforms(book, laid, ground, plats);
  }
  private lay(sorts: { kind: number; size: number }[]): void {
    for (const s of this.sorts) for (const m of s.meshes) { this.scene.remove(m); m.dispose(); } // (their geometry stays, for the next)
    this.sorts = sorts.map(({ kind, size }, k) => {
      const most = Math.max(1, this.set!.most(k)), state: THREE.InstancedBufferAttribute[] = [], meshes = [0, 1].map((l) => {
        const id = `${kind}|${size}|${l}`; let g = this.geo.get(id); if (!g) this.geo.set(id, g = geometry(K.side_piece(kind, size, l)));
        const own = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) own.setAttribute(n, a); own.setIndex(g.index); const st = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); st.setUsage(THREE.DynamicDrawUsage); own.setAttribute('iState', st); state.push(st);
        const m = new THREE.InstancedMesh(own, this.mat, most); m.name = `railside_${kind}_${l}`; m.frustumCulled = false; m.count = 0; m.visible = false; m.receiveShadow = true; m.castShadow = l === 0; m.customDepthMaterial = this.shade; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(m); return m; });
      return { kind, size, meshes, state };
    });
  }
  private platforms(book: RailBook, laid: RailLaid, ground: (x: number, y: number) => number, ids: string[]): void {
    const next: typeof this.plats = [];
    for (const id of ids) {
      const t = book.things.find((r) => r.id === id)!, w = laid.way(t.line)!, s = laid.near(t.line, t.at)![0], key = JSON.stringify([id, t, w.samples().length, s, laid.at(t.line, s)[2]]), had = this.plats.find((p) => p.key === key); if (had) { next.push(had); continue; }
      const n = Math.ceil(w.length() / 2) + 1, z = new Float32Array(n); for (let i = Math.max(0, Math.floor((s - t.long_m / 2) / 2) - 12); i < Math.min(n, (s + t.long_m / 2) / 2 + 12); i++) { const [x, y] = laid.at(t.line, i * 2); z[i] = ground(x, y) + TOP; }
      const [ox, oy] = t.at, oz = ground(ox, oy), P = new K.Platform(w, s - t.long_m / 2, s + t.long_m / 2, t.side === 'right' ? 1 : -1, t.top_m, t.wide_m, t.off_m, t.old, Math.min(t.roof_m, t.long_m - 2), z, ox, oy, oz), positions = P.places(); if (!positions.length) { P.free(); continue; }
      const b = new THREE.Box3().setFromArray(positions), slab = new THREE.Mesh(solidGeometry({ positions, layers: P.layers(), colors: P.colours(), indices: P.indices(), bounds: Float32Array.of(b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z) } as never, []), this.road), steel = P.steel(), objects: THREE.Mesh[] = [slab]; slab.geometry.computeBoundingSphere(); slab.name = 'railside_platform'; slab.castShadow = slab.receiveShadow = true;
      const g = geometry(steel); if (g.index!.count) { g.setAttribute('iState', new THREE.InstancedBufferAttribute(Float32Array.of(0, 0, this.words.cell(t.text || ' ', BOARD_ROOF), 0), 4)); const m = new THREE.InstancedMesh(g, this.mat, 1); m.setMatrixAt(0, new THREE.Matrix4()); m.name = 'railside_canopy'; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = this.shade; objects.push(m); }
      P.free(); for (const o of objects) { o.position.set(ox, oz, -oy); this.scene.add(o); } next.push({ key, objects });
    }
    for (const p of this.plats) if (!next.includes(p)) for (const o of p.objects) { this.scene.remove(o); memory.remove('trains', o.name === 'railside_canopy' ? bytes(o.geometry) : 0); o.geometry.dispose(); }
    this.plats = next;
  }
  /** the train on a line, this frame: its middle and its speed; null: none (off its rails it works nothing) */
  train(line: string, s: number | null, v: number): void { const k = this.numbers.get(line); if (k !== undefined) this.life?.train(k, s ?? -1e9, v); }
  /** a frame */
  update(eye: THREE.Vector3, dt: number): void {
    if (!this.set || !this.life) return;
    this.life.step(dt, 22);
    if (!this.set.step(eye.x, eye.y, eye.z, this.reach.near, this.reach.far, this.life)) return;
    const n = new Uint32Array(floats(0, 0).buffer, this.set.counts(), this.sorts.length * 2);
    this.sorts.forEach((q, k) => q.meshes.forEach((m, l) => {
      const c = n[2 * k + l]; m.count = c; m.visible = c > 0; if (!c) return; const a = floats(this.set!.at(k, l), c * 20), mx = m.instanceMatrix.array, st = q.state[l].array;
      for (let i = 0; i < c; i++) { mx.set(a.subarray(i * 20, i * 20 + 16), i * 16); st.set(a.subarray(i * 20 + 16, i * 20 + 20), i * 4); } m.instanceMatrix.needsUpdate = true; q.state[l].needsUpdate = true; }));
  }
  /** how far down a crossing's booms are, and whether it warns */
  works(id: string): { down: number; warns: boolean } | null { const k = this.at.get(id); if (k === undefined || !this.life) return null; const o = floats(this.life.out(), this.life.count()); return { down: o[2 * k], warns: o[2 * k + 1] > 0 }; }
  /** steel and slabs that stop a train off its rails: middle (east, north, up), half sizes (along, up, across), turn */
  stats(): { sorts: number; drawn: number; triangles: number } { let d = 0, t = 0; for (const q of this.sorts) for (const m of q.meshes) if (m.visible) { d++; t += (m.count * m.geometry.index!.count) / 3; } for (const p of this.plats) for (const o of p.objects) { d++; t += o.geometry.index!.count / 3; } return { sorts: this.sorts.length, drawn: d, triangles: t }; }
}
