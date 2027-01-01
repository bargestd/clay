// Terminal 3's check-in hall (docs/research/airport): made in Rust (wasm/accra-airport hall.rs), drawn in the mall's one program with finishes of its own. The shell, its glass and
// the roof's steel are a draw each; what stands many times is one draw a kind. Its lamps' light and the sky's are baked (tools/airport/bake.mjs).
import * as THREE from 'three';
import { CopyStore } from '../core/scene/copies';
import { memory } from '../stream/memory';
import { mallMaterial } from '../mall/material';
import { noShine, takeShine, type Shine } from '../mall/shine';
import { FIELDS } from '../mall/place';
import { finishes, type Part, PARTS, places } from './hallShader';
import { Cams } from './cams';
import { FloorMirror } from './floorMirror';
import { HallBoards } from './hallBoards';
import init, { Hall as Core, noise } from '../wasm/airport/accra_airport.js';

const NOBODY = new Float32Array(0), RUNS = 6;
const FLAT = { scans: null, size: 0, steps: 0, tiles: 0 };
type Bits = [pos: Float32Array, nrm: Int8Array, tint: Uint8Array, index: Uint32Array];
function geometry([pos, nrm, tint, index]: Bits): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), ix = pos.length / 3 < 65536 ? Uint16Array.from(index) : index;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  memory.add('airport', pos.byteLength + nrm.byteLength + tint.byteLength + ix.byteLength); return g;
}
/** the pieces of a model from outside: the desk's levels (tools/airport/deskpack.py), the baggage belt's (beltpack.py) */
type Own = (Bits | undefined)[];
const BELT = ['plate', 'bend', 'foot', 'bolt'];
async function pieces(name: string): Promise<Bits[]> {
  const b = await fetch(`${import.meta.env.BASE_URL}models/airport/${name}.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null); if (!b || new TextDecoder().decode(new Uint8Array(b, 0, 4)) !== 'DSK1') return [];
  const out: Bits[] = []; let o = 8; for (let k = new Uint32Array(b, 4, 1)[0]; k > 0; k--) { const [n, i] = new Uint32Array(b, o, 2); o += 8; out.push([new Float32Array(b, o, n * 3), new Int8Array(b, o + n * 12, n * 4), new Uint8Array(b, o + n * 16, n * 4), new Uint32Array(b, o + n * 20, i)]); o += n * 20 + i * 4; } return out;
}
export class Hall {
  readonly group = new THREE.Group();
  readonly meshes: THREE.Mesh[] = [];
  readonly boards: HallBoards;
  /** the panes of sky in the roof, milky: as bright as the day is */
  readonly sky = new THREE.MeshBasicMaterial();
  /** what all its solid things are drawn with */
  readonly solid: THREE.Material;
  readonly mirror: FloorMirror | null;
  /** another whenever something in it has moved */
  moved = 0;
  /** the security cameras and the screens that show them; null where there are none */
  readonly cams: Cams | null;
  /** how high the floor is that the eye stands over (the mirror's) */
  floor = 0;
  /** `level`: Quality.airport, how finely its small things are made; `polish`: Quality.mallShine; `mirror`: Quality.airportMirror; `pictures`: Quality.adPictures */
  static async make(renderer: THREE.WebGLRenderer, part: string, level: number, polish: number, mirror: number, aniso: number, cams: readonly [number, number], pictures: number): Promise<Hall> {
    const of = PARTS[part];
    const [mod, desk, belt, seen] = await Promise.all([init(), of.file === 'arrivals-' ? [] : pieces('desk'), of.file === 'arrivals-' ? pieces('belt') : [], polish ? fetch(`${import.meta.env.BASE_URL}data/v1/airport/${of.file}shine.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null) : null]);
    if (!FIELDS.uMallNoise.value) { const t = new THREE.DataTexture(noise(512) as Uint8Array<ArrayBuffer>, 512, 512, THREE.RGBAFormat); t.needsUpdate = true; FIELDS.uMallNoise.value = t; }
    const h = new Hall(renderer, of, new Core(Object.keys(PARTS).indexOf(part), level), mod.memory, new Map([['desk', desk.slice(level > 1 ? 0 : 1)], ...BELT.map((n, k): [string, Own] => [n, [belt[k + (level > 1 ? 0 : 4)], belt[k + 4]]])]), polish, mirror, aniso, cams, pictures); if (seen && new TextDecoder().decode(new Uint8Array(seen, 0, 2)) !== '<!') h.showShine(new Uint8Array(seen)); return h;
  }
  readonly lamps = { value: 1 };
  readonly shine: Shine = noShine();
  private readonly moving: (THREE.InstancedMesh | null)[] = [];
  /** what runs, with its light form: drawn so once all of it is farther than `RUNS` m */
  private readonly runs: { m: THREE.InstancedMesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry }[] = [];
  /** all that rests (and the doors): the core's store shows what is in the picture, near or from farther off */
  readonly store: CopyStore;
  /** the same for the light's bake: every copy, never drawn */
  private readonly still: THREE.InstancedMesh[] = [];
  private readonly spots: [number, number, number][];
  private constructor(private readonly renderer: THREE.WebGLRenderer, readonly part: Part, readonly core: Core, private readonly memory: WebAssembly.Memory, own: ReadonlyMap<string, Own>, polish: number, mirror: number, aniso: number, cams: readonly [number, number], pictures: number) {
    this.spots = places(part);
    this.mirror = polish && mirror ? new FloorMirror(renderer, mirror) : null;
    this.group.name = part.title;
    { const w = new Float32Array(this.spots.length * 4); this.spots.forEach(([x, y, z], i) => { w.set([x, z, -y, 0], i * 4); }); const t = new THREE.DataTexture(w, this.spots.length, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; this.shine.uShineAt.value = t; }
    const more = finishes(part), make = (glass: boolean): THREE.MeshStandardMaterial => mallMaterial({ glass, lamps: this.lamps, shine: this.shine, level: polish, relief: FLAT, more }), solid = this.solid = make(false), clear = make(true), bits = (k: number): Bits => [core.positions(k), core.normals(k), core.colours(k), core.index(k)];
    const add = (m: THREE.Mesh, name: string): void => { m.name = name; m.matrixAutoUpdate = false; this.group.add(m); this.meshes.push(m); };
    ['hall shell', 'hall glass', 'hall roof', 'hall sky'].forEach((n, k) => { add(new THREE.Mesh(geometry(bits(k)), k === 1 ? clear : k === 3 ? this.sky : solid), n); }); this.meshes[1].renderOrder = 5;
    const store = this.store = new CopyStore(`${part.file}things`, { whole: true, step: 1, up: true }), parts = core.parts(); this.group.add(store.group);
    for (let k = 0; k < parts; k++) {
      const n = core.part_name(k), at = core.part_places(k), mine = own.get(n.replace(/ \d$/, '')); this.moving.push(null); const b = !at.length ? undefined : mine ? mine[0] : bits(4 + k); if (!b || !b[3].length) continue;
      const g = geometry(b); if (mine) { g.computeBoundingBox(); this.ownBoxes.set(k, g.boundingBox!.clone()); } const m = new THREE.InstancedMesh(g, solid, at.length / 16); m.instanceMatrix = new THREE.InstancedBufferAttribute(at, 16); m.name = n;
      if (core.part_runs(k)) { m.computeBoundingSphere(); add(m, n); this.moving[k] = m; const f = mine ? mine[1] : bits(4 + parts + k); if (f && f !== b && f[3].length) this.runs.push({ m, near: g, far: geometry(f) }); continue; }
      // (near to fourteen times its own size, at least 7 m; gone where it would be two pixels tall; what stands in a toilet, past the longest look into one)
      this.still.push(m); g.computeBoundingSphere(); const s = g.boundingSphere!, lift = s.center.y, ball = Math.hypot(s.center.x, s.center.z) + s.radius, shut = /^fix-|^cubicle/.test(n), gone = shut ? 17 : Math.max(30, ball * 600), f = mine ? (mine[1] !== b ? mine[1] : undefined) : bits(4 + parts + k), least = mine?.[2], near = store.mesh({ geometry: g, material: solid, name: n, cold: this.still.length > 1 });
      const plain = (v: Bits | undefined, tag: string): number => (v && v[3].length ? store.mesh({ geometry: geometry(v), material: solid, name: `${n}, ${tag}`, cold: true }) : -1), far = plain(f, 'far'), last = plain(least, 'farther'), turn = shut ? 5 : Math.max(7, ball * 14);
      const steps: [number, number][] = far < 0 ? [[near, gone]] : last < 0 ? [[near, turn], [far, gone]] : [[near, turn / 2.5], [far, turn], [last, gone]];
      store.kind(k, { levels: steps, lift, ball }); this.hand(k, at);
    }
    this.boards = new HallBoards(core.signs(), this.lamps, aniso, renderer, part, this.shine, polish, pictures); this.group.add(this.boards.mesh); { const c = core.cams(), s = core.screens(); this.cams = s.length ? new Cams(renderer, c, s, cams[0], cams[1]) : null; if (this.cams) this.group.add(this.cams.mesh); }
  }
  private readonly ownBoxes = new Map<number, THREE.Box3>();
  /** the box of a part whose model the page brings (null: the core has it) */
  ownBox(k: number): THREE.Box3 | null { return this.ownBoxes.get(k) ?? null; }
  /** a part's places again, after an edit (src/airport/edit.ts); `hide`: none of them drawn */
  again(k: number, hide = false): void { this.hand(k, hide ? new Float32Array(0) : this.core.part_places(k)); this.moved++; }
  /** a part's places given to the store (again, when a door of it moved) */
  private hand(k: number, at: Float32Array): void { for (let i = 0; i < at.length; i += 16) this.store.putWhole(at, i, k); this.store.end(k); }
  /** what moves in it, `dt` seconds later, with the eye there: steps, belts, bags, doors. Only the parts that moved are sent again */
  tick(dt: number, x: number, y: number, z: number, who: Float32Array = NOBODY): void {
    this.boards.tick(dt); for (const r of this.runs) { const s = r.m.boundingSphere!, far = Math.hypot(s.center.x - x, s.center.y - z - 1.6, s.center.z + y) - s.radius > RUNS, g = far ? r.far : r.near; if (r.m.geometry !== g) r.m.geometry = g; }
    const on = this.core.tick(dt, x, y, z, who); if (!on[0] && !on[1] && !on[2]) return; let near = on[3] > 0;
    for (let k = 0; k < this.moving.length; k++) if (on[k >> 5] >>> (k & 31) & 1) { const m = this.moving[k]; if (!m) { this.hand(k, new Float32Array(this.memory.buffer, this.core.place_at(k), this.core.place_long(k))); continue; } (m.instanceMatrix.array as Float32Array).set(new Float32Array(this.memory.buffer, this.core.place_at(k), this.core.place_long(k))); m.instanceMatrix.needsUpdate = true; near = true; }
    if (near) this.moved++;
  }
  /** its roof and the sky in it, drawn or not (from within a shut room, not) */
  roofed(on: boolean): void { this.meshes[2].visible = this.meshes[3].visible = on; }
  lampPlaces(): { at: [number, number, number]; kind: number }[] { const l = this.core.lamps(), out = []; for (let i = 0; i < l.length; i += 4) out.push({ at: [l[i], l[i + 1], l[i + 2]] as [number, number, number], kind: l[i + 3] }); return out; }
  /** every solid triangle with its colour, for the baked light */
  scene(more: readonly THREE.Mesh[] = []): { corners: Float32Array; colours: Float32Array } {
    const lin = (v: number): number => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, SMALL = new Set(['belt', 'hedge', 'bush', 'nozzle', 'post', 'leaf', 'pot', 'vase', 'camera', 'step', 'cloths', 'foot', 'bolt', 'wc way in']), use = [...this.meshes, ...this.still].filter((m) => m.name !== 'hall glass' && m.name !== 'hall sky' && m.name !== 'leaf' && !SMALL.has(m.name) && !m.name.startsWith('fix-')).concat(more);
    let n = 0; for (const m of use) n += (m.geometry.index!.count / 3) * ((m as THREE.InstancedMesh).count ?? 1); const corners = new Float32Array(n * 9), colours = new Float32Array(n * 3), v = new THREE.Vector3(), M = new THREE.Matrix4(); let t = 0;
    for (const m of use) { const g = m.geometry, p = g.attributes.position, c = g.attributes.tint.array, ix = g.index!.array, inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh) : null;
      for (let k = 0; k < (inst?.count ?? 1); k++) { inst?.getMatrixAt(k, M); for (let i = 0; i < ix.length; i += 3) { for (let e = 0; e < 3; e++) { v.fromBufferAttribute(p, ix[i + e]); if (inst) v.applyMatrix4(M); corners.set([v.x, v.y, v.z], t * 9 + e * 3); } const o = ix[i] * 4; colours.set([lin(c[o]), lin(c[o + 1]), lin(c[o + 2])], t * 3); t++; } } }
    return { corners, colours };
  }
  /** what its polish shows, taken by the page (tools/airport/bake.mjs --shine) */
  takeShine(side: number, draw: (c: THREE.PerspectiveCamera, w: number, h: number) => void): Uint8Array { return takeShine(this.renderer, this.shine, this.spots.length, side, draw); }
  showShine(b: Uint8Array): void {
    const [n, side] = new Uint32Array(b.buffer, b.byteOffset, 2); if (n !== this.spots.length) { console.warn('the hall\'s shine was taken for other places: tools/airport/bake.mjs --shine'); return; }
    const t = new THREE.DataArrayTexture(new Uint8Array(b.buffer as ArrayBuffer, b.byteOffset + 8), side, side, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    memory.add('airport shine', n * side * side * 5.34); this.shine.uShineTex.value = t; this.shine.uShineTop.value = Math.log2(side) - 1.5; this.shine.uShine.value = 1;
  }
}
