// Road signs on High and Ultra (Quality.roadSigns; first Kobina, 22 Oct 2026; made again 26 Dec 2026: "the ones we have aren't
// great ... make great looking ones ... the surface material has to be reflective when light is shined on it day or night like
// real road signs, support grime and rain stains"; docs/research/road-signs). Ten shapes (faces.ts SIGN) at the sizes Ghana's
// British-pattern signs are: an octagon, a 900 mm triangle either way up, a 600 mm disc, a bus stop's plate, a street's name
// flagged off its post in angle iron, map-type direction boards of 2.4 x 1.8 m and 3 x 2.25 m on two posts, a 5 x 2 m board over
// the road on a mast, a speed ramp's triangle over its plate.
//   geometry, and which are drawn at which level with which face layer: Rust (wasm/accra-signs mesh.rs, select.rs);
//   faces: four inks as signed distances, drawn in a worker the first time a sign's lettering comes near (faces.ts, draw.ts);
//   the surface: material.ts, its light sent back to its lamp: src/render/retro.ts.
// Instances: the city's (the road chunks' furniture: stop, give way, speed, name, bus stop pole; src/render/props.ts hands
// them over), those this game adds (direction boards and speed limits on the signalised junctions' main approaches: src/render/
// signs/roadside.ts) and those placed in the editor (world.json `signs`).
//
// Cost (perf-gate): one program; a draw a shape and level in use (twenty at most, a street shows three to six); the lists walked
// once when the chunks or the view change or the camera has moved REFRESH m, some hundreds of records, in Rust. Near: 750 to
// 2,050 triangles within Quality.roadSigns m, casting shadows with the props; far: 16 to 55. A board's lettering shows to twice
// that. A new face: drawn and baked in the worker, one layer's upload (1 MB, a street's name 130 KB).
import * as THREE from 'three';
import init, { Signs as Kept, shape as shapeOf } from '../../wasm/signs/accra_signs.js';
import type { SharedUniforms } from '../materials';
import { loadKtx2 } from '../ktx2';
import { memory } from '../../stream/memory';
import { warmPrograms } from '../warm';
import { PROP, RAMP_SIGN_VAR } from '../props';
import { FaceArrays, GROUND, SIGN, designOf, groundOfDesign, isDesign, shapeOfDesign, speedDesign, type Arrow } from './faces';
import { signMaterial, signU } from './material';
import type { BoardSpec } from './draw';
import type { SignPlace } from '../../data/worldEdits';
import { broken } from '../../game/broken';
import { ROADSIGN } from '../../game/shared';
import { viewCull } from '../viewCull';

export { SIGN };
const SHAPES = 10;
/** floats a vertex (wasm/accra-signs mesh.rs), a record and an instance (select.rs) */
const STRIDE = 14, REC = 10, INST = 20, HIDDEN = 9;

/** a sign as the renderer takes it (local metres; heading radians clockwise from north: the way its face looks) */
export interface SignRec {
  x: number; y: number; z: number; head: number; shape: number;
  /** its fixed design (stop, give way, a speed, no entry, bus stop: faces.ts), or -1 */
  design: number;
  /** a name plate's name, a board's ways ("arrow|words") */
  text?: string[];
  /** a board's: its N route, on a yellow patch; its ground: green (blue as most of Accra's are) */
  route?: string; green?: boolean;
  /** how worn: 0 new to 1 ruined (left out: its own, by where it stands) */
  age?: number;
  /** a junction board's or speed limit's key for the editor ("site id:approach:b" or ":s": src/render/signs/roadside.ts) */
  key?: string;
}

/** the camera moves this far (m) before the signs are sorted again */
const REFRESH = 20;
/** signs of a shape at a level the buffers hold from the start */
const CAP = [32, 128];
/** nothing this game adds or the editor placed beyond this (m) (the city's go with their chunks) */
const RANGE = 700;
/** a board's lettering shows this many times as far as its full detail */
const LETTERED = 2;

interface Level { mesh: THREE.InstancedMesh; sign: Float32Array; cap: number }
/** which array a shape's face is in (faces.ts FaceArrays), packed with its ground colour */
const kindOf = (shape: number) => (shape === SIGN.name ? 1 : shape >= SIGN.board2 && shape <= SIGN.overhead ? 0 : 2);

export class RoadSigns {
  readonly material: THREE.MeshStandardMaterial;
  readonly faces: FaceArrays;
  /** signs drawn now, near and far */
  shown = [0, 0];
  /** the speed ramps' warning signs among the chunks' furniture shown (Quality.rampSigns) */
  rampSigns = true;
  /** the lists as they were given, by their id in the module: kept here till the module is in, then only the game's own (solid, restand) */
  private readonly lists = new Map<number, { recs: Float32Array; ranged: boolean }>();
  private readonly groupId = new Map<string, number>();
  private nextGroup = -1;
  private readonly strings: string[] = [];
  private readonly stringId = new Map<string, number>();
  private readonly levels: Level[][] = [[], []];
  private readonly geometry: THREE.BufferGeometry[][] = [[], []];
  private core: Kept | null = null;
  private wasm: WebAssembly.Memory | null = null;
  private readonly view = new Float32Array(33);
  private dirty = false;
  private visible = true;
  private lastX = Infinity; private lastY = Infinity;
  /** the view's version the levels were sorted for (Quality.viewCull) */
  private cullVersion = -1;
  private warmed: (() => boolean) | null = null;

  /** `near`: Quality.roadSigns (m of full detail); `layers`: Quality.signFaces (a board's face layers, twice as many names);
   *  `retro`: Quality.retro; `nameAt`: the street named at a point (src/ui/labels.ts
   *  roadAt), for the city's name plates */
  constructor(private readonly scene: THREE.Scene, renderer: THREE.WebGLRenderer, shared: SharedUniforms, private readonly near: number, private readonly layers: number, retro: boolean,
    private readonly nameAt: (x: number, y: number) => string | null) {
    this.faces = new FaceArrays(renderer, layers, layers * 2, (kind, layer, id) => { if (kind < 2 && this.core?.drawn(kind, layer, id)) this.dirty = true; });
    signU.uSignBoard.value = this.faces.tex[0]; signU.uSignName.value = this.faces.tex[1]; signU.uSignFixed.value = this.faces.tex[2];
    // (its mean until the scans are in: a clean sign)
    const mean = new THREE.DataArrayTexture(new Uint8Array([70, 20, 10, 60, 128, 128, 128, 0]), 1, 1, 2); mean.needsUpdate = true;
    signU.uSignWear.value = mean;
    this.material = signMaterial(shared, retro);
    void this.load(renderer);
    // (a sign the game knocked down is left out from the next sorting on)
    broken.onChange(() => { for (const id of this.lists.keys()) this.hide(id); this.dirty = true; });
  }

  private async load(renderer: THREE.WebGLRenderer): Promise<void> {
    try {
      this.wasm = (await init()).memory;
      const sphere = new Float32Array(SHAPES * 3);
      for (let l = 0; l < 2; l++) for (let s = 0; s < SHAPES; s++) {
        const v = shapeOf(s, l === 0), b = new THREE.InterleavedBuffer(v, STRIDE), g = new THREE.BufferGeometry();
        for (const [n, k, o] of [['position', 3, 0], ['normal', 3, 3], ['aFace', 4, 6], ['aPlate', 4, 10]] as const) g.setAttribute(n, new THREE.InterleavedBufferAttribute(b, k, o));
        g.computeBoundingSphere();
        memory.add('signs', v.byteLength);
        this.geometry[l][s] = g;
        this.levels[l][s] = this.level(g, CAP[l], l);
        // (each shape's sphere about its foot: its centre's height; its radius taken out to hold the centre's offset to the side whichever way it faces; the top)
        if (l === 0) { const { center: c, radius: r } = g.boundingSphere!; sphere.set([c.y, r + Math.hypot(c.x, c.z), c.y + r], s * 3); }
      }
      this.core = new Kept(sphere, this.layers, this.layers * 2);
      for (const id of this.lists.keys()) this.send(id);
      const none = new THREE.Matrix4().makeScale(0, 0, 0);
      this.warmed = warmPrograms(this.scene, this.levels.flat().map((lv) => {
        const w = new THREE.InstancedMesh(lv.mesh.geometry, this.material, 1);
        w.setMatrixAt(0, none);
        w.name = lv.mesh.name;
        return w;
      }), true);
      this.dirty = true;
      const r = await loadKtx2(renderer, [`${import.meta.env.BASE_URL}textures/sign_wear.ktx2`], { repeat: true, color: [false], aniso: 4 });
      signU.uSignWear.value = r.textures[0];
      memory.add('signs', r.gpuBytes);
    } catch (e) {
      console.error('road signs', e);
    }
  }

  /** a knocked-down sign (the city's furniture type and variant; or one of its own lists', ROADSIGN with its design + 1 or
   *  shape packed in the variant: src/workers/game.worker.ts signsInto) as the game's debris (src/game/draw.ts): the near
   *  model with its face, without a name's or a board's lettering */
  debrisMesh(type: number, variant: number, cap: number): THREE.InstancedMesh | null {
    const own = (variant >> 3) - 1, ramp = type === PROP.rampSign || (type === PROP.speedSign && variant === RAMP_SIGN_VAR);
    const design = ramp ? designOf('ramp') : type === PROP.stopSign ? designOf('stop') : type === PROP.giveWaySign ? designOf('giveway') : type === PROP.speedSign ? speedDesign(variant || 50)
      : type === PROP.busStopPole ? designOf('busstop') : type === ROADSIGN ? own : -1;
    const shape = design >= 0 ? shapeOfDesign(design) : type === PROP.nameSign ? SIGN.name : type === ROADSIGN ? variant & 7 : -1;
    const made = shape >= 0 ? this.geometry[0][shape] : null;
    if (!made) return null;
    // (its own instances over the same vertices)
    const g = new THREE.BufferGeometry(), a = new Float32Array(cap * 4);
    for (const n of ['position', 'normal', 'aFace', 'aPlate']) g.setAttribute(n, made.getAttribute(n));
    for (let k = 0; k < cap; k++) a.set([design, (design >= 0 ? groundOfDesign(design) : GROUND.blue) + 4 * kindOf(shape), 0.37 + k * 0.13, 0.55], k * 4);
    g.setAttribute('aSign', new THREE.InstancedBufferAttribute(a, 4));
    const m = new THREE.InstancedMesh(g, this.material, cap);
    m.count = 0;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.name = 'props';
    return m;
  }

  private level(made: THREE.BufferGeometry, cap: number, l: number, old?: Level): Level {
    const geom = old ? old.mesh.geometry : made;
    const sign = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    sign.setUsage(THREE.DynamicDrawUsage);
    geom.setAttribute('aSign', sign);
    const mesh = new THREE.InstancedMesh(geom, this.material, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    // near: a small caster with the props, out of the probes; far: neither (src/render/lighting)
    mesh.name = l === 0 ? 'props' : 'detail_roadsigns';
    if (old) { this.scene.remove(old.mesh); old.mesh.dispose(); memory.remove('signs', old.cap * 80); }
    this.scene.add(mesh);
    memory.add('signs', cap * 80);
    return { mesh, sign: sign.array as Float32Array, cap };
  }

  private sid(s: string | null): number {
    if (!s) return -1;
    let k = this.stringId.get(s);
    if (k === undefined) { k = this.strings.length; this.strings.push(s); this.stringId.set(s, k); }
    return k;
  }

  private pack(list: readonly SignRec[]): Float32Array {
    const a = new Float32Array(list.length * REC);
    list.forEach((r, k) => {
      const kind = kindOf(r.shape), t = r.text?.length ? r.text : null;
      const spec: BoardSpec | null = kind === 0 && t ? { over: r.shape === SIGN.overhead, route: r.route, rows: t.map((s) => { const [arrow, words] = s.includes('|') ? s.split('|') : ['', s]; return { arrow, words }; }) } : null;
      const ground = r.design >= 0 ? groundOfDesign(r.design) : r.green ? GROUND.green : GROUND.blue;
      a.set([r.x, r.y, r.z, r.head, r.shape, r.design, this.sid(spec ? JSON.stringify(spec) : kind === 1 && t ? t[0] : null), ground + 4 * kind, r.age ?? -1, 0], k * REC);
    });
    return a;
  }

  /** a list into the module, or out of it (kept here for the game's collision, and till the module is in) */
  private put(id: number, recs: Float32Array | null, ranged: boolean): void {
    if (recs) this.lists.set(id, { recs, ranged }); else if (!this.lists.delete(id)) return;
    this.send(id);
    this.dirty = true;
  }
  private send(id: number): void {
    const l = this.lists.get(id);
    this.hide(id, false);
    this.core?.set(id, l?.recs ?? new Float32Array(0), l?.ranged ?? false);
  }
  /** what the game knocked down is left out where it stood (src/game/broken.ts: nothing asked while nothing is down) */
  private hide(id: number, tell = true): void {
    const l = this.lists.get(id);
    if (!l || !broken.count) return;
    let any = false;
    for (let i = 0; i < l.recs.length; i += REC) if (!l.recs[i + HIDDEN] && broken.near(l.recs[i], l.recs[i + 1])) { l.recs[i + HIDDEN] = 1; any = true; }
    if (any && tell) this.core?.set(id, l.recs, l.ranged);
  }

  /** the signs among a chunk's street furniture (Props.set's array: type, x, y, z, heading, variant), or null */
  set(chunkKey: number, props: Float32Array | null): void {
    const list: SignRec[] = [];
    const fixed = (x: number, y: number, z: number, head: number, design: number) => list.push({ x, y, z, head, shape: shapeOfDesign(design), design });
    if (props) for (let i = 0; i < props.length; i += 6) {
      const t = props[i], x = props[i + 1], y = props[i + 2], z = props[i + 3], head = props[i + 4], v = props[i + 5];
      if (t === PROP.stopSign) fixed(x, y, z, head, designOf('stop'));
      else if (t === PROP.giveWaySign) fixed(x, y, z, head, designOf('giveway'));
      else if (t === PROP.speedSign) fixed(x, y, z, head, speedDesign(v || 50));
      else if (t === PROP.busStopPole) fixed(x, y, z, head, designOf('busstop'));
      else if (t === PROP.rampSign) { if (this.rampSigns) fixed(x, y, z, head, designOf('ramp')); }
      else if (t === PROP.nameSign) {
        // the street ahead of the traffic it faces: the junction behind the plate
        const name = this.nameAt(x - Math.sin(head) * 9, y - Math.cos(head) * 9);
        list.push({ x, y, z, head, shape: SIGN.name, design: -1, text: name ? [name] : undefined });
      }
    }
    this.put(chunkKey, list.length ? this.pack(list) : null, false);
  }

  /** the signs from a source of their own (this game's junction signs, the editor's), or null to take them away */
  setGroup(key: string, list: readonly SignRec[] | null): void {
    let id = this.groupId.get(key);
    if (id === undefined) this.groupId.set(key, (id = this.nextGroup--));
    this.put(id >>> 0, list?.length ? this.pack(list) : null, true);
    this.version++;
  }
  private *own(): Generator<[number, Float32Array]> { for (const id of this.groupId.values()) { const l = this.lists.get(id >>> 0); if (l) yield [id >>> 0, l.recs]; } }

  /** its own lists' signs stood on the ground again (their foot is the ground's height: junctionSigns, placedSigns),
   *  after the ground under the roads was laid flat (src/main.ts reground): a few hundred heights, in place */
  restand(ground: (x: number, y: number) => number): void {
    for (const [id, a] of this.own()) {
      let moved = false;
      for (let i = 0; i < a.length; i += REC) {
        const z = ground(a[i], a[i + 1]);
        if (Math.abs(z - a[i + 2]) > 1e-3) { a[i + 2] = z; moved = true; }
      }
      if (moved) { this.core?.set(id, a, true); this.dirty = true; this.version++; }
    }
  }

  /** counts the changes to its own lists: the game takes `solid` again when it moves */
  version = 0;

  /** its own lists' signs (a junction's direction boards, overhead boards and speed limits; the editor's) as the game's
   *  collision makes them (src/workers/game.worker.ts signsInto): x, y, foot's height, heading, shape, design each. The
   *  city's signs come with their chunks' furniture (src/gen/collide.ts). Made when the lists change, a few hundred. */
  solid(): Float32Array {
    const all = [...this.own()].map((x) => x[1]), r = new Float32Array((all.reduce((n, a) => n + a.length, 0) / REC) * 6);
    let o = 0;
    for (const a of all) for (let i = 0; i < a.length; i += REC, o += 6) r.set(a.subarray(i, i + 6), o);
    return r;
  }

  setShown(on: boolean): void {
    this.visible = on;
    for (const l of this.levels) for (const lv of l) lv.mesh.visible = on && lv.mesh.count > 0;
  }

  /** once a frame: the camera's local position */
  update(x: number, y: number): void {
    const core = this.core;
    if (!core) return;
    if (this.warmed?.()) this.warmed = null;
    if (!this.dirty && Math.abs(x - this.lastX) < REFRESH && Math.abs(y - this.lastY) < REFRESH && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.lastX = x; this.lastY = y;
    this.cullVersion = viewCull.version;
    viewCull.pack(this.view, 0);
    core.select(this.view, x, y, this.near, this.near * LETTERED, RANGE);
    this.shown[0] = this.shown[1] = 0;
    for (let l = 0; l < 2; l++) for (let s = 0; s < SHAPES; s++) {
      const n = core.count(l, s);
      let lv = this.levels[l][s];
      if (n > lv.cap) lv = this.levels[l][s] = this.level(this.geometry[l][s], Math.ceil(n * 1.5), l, lv);
      lv.mesh.count = n;
      lv.mesh.visible = this.visible && n > 0;
      this.shown[l] += n;
      if (!n) continue;
      // (a matrix, then the four floats of the face and the wear)
      const from = new Float32Array(this.wasm!.buffer, core.out_ptr(l, s), n * INST), to = lv.mesh.instanceMatrix.array as Float32Array;
      for (let i = 0; i < n; i++) { to.set(from.subarray(i * INST, i * INST + 16), i * 16); lv.sign.set(from.subarray(i * INST + 16, i * INST + 20), i * 4); }
      lv.mesh.instanceMatrix.needsUpdate = true;
      lv.mesh.geometry.getAttribute('aSign').needsUpdate = true;
    }
    const ask = core.asked();
    for (let i = 0; i < ask.length; i += 3) {
      const t = this.strings[ask[i + 2]];
      this.faces.ask(ask[i], ask[i + 1], ask[i + 2], t, ask[i] === 0 && (JSON.parse(t) as BoardSpec).over ? 2 / 5 / 0.75 : 1);
    }
  }
}

/** a direction board's way: its arrow and its words ("Tema / Spintex": a place a line) */
export const row = (arrow: Arrow, words: string) => `${arrow}|${words}`;

/** the signs placed in the editor (world.json `signs`) as the renderer takes them */
export function placedSigns(list: readonly SignPlace[], ground: (x: number, y: number) => number): SignRec[] {
  return list.filter((s) => !s.hidden).map((s) => {
    const r: SignRec = { x: s.x, y: s.y, z: ground(s.x, s.y), head: (s.hd * Math.PI) / 180, shape: SIGN.round, design: -1, age: s.age };
    if (s.kind === 'speed') r.design = speedDesign(s.speed ?? 50);
    else if (s.kind === 'name') { r.shape = SIGN.name; r.text = s.text ? [s.text] : undefined; }
    else if (isDesign(s.kind)) { r.design = designOf(s.kind); r.shape = shapeOfDesign(r.design); }
    else {
      const rows = (s.rows ?? []).slice(0, 3).filter((w) => w.words.trim());
      r.shape = s.kind === 'overhead' ? SIGN.overhead : rows.length > 2 ? SIGN.board3 : SIGN.board2;
      r.text = rows.map((w) => row(w.arrow as Arrow, w.words.trim()));
      r.route = s.route?.trim() || undefined; r.green = s.green;
    }
    return r;
  });
}
