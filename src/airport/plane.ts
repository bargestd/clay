// The regional jet parked at Chale City International (docs/research/airport): its shell from outside, all else ours (wasm/accra-airport plane, packed and lit once by
// tools/airport). Kobina, 31 Dec 2026: "i've added a plane model to the ext drive. start with it. it lacks interior though".
//
// Cost (Quality.plane): a plane is 3 draws (shell, gear, two fans in one) at three levels, picked by distance; its inside (cabin, deck, liner, glass, stairs: 5 more, and the seats'
// store) only within `see` of it, or aboard. Nothing is worked out in a frame but which level; the seats' lists are the core's. Off: nothing is fetched.
import * as THREE from 'three';
import { CopyStore } from '../core/scene/copies';
import { memory, textureBytes } from '../stream/memory';
import { AIRLINES, livery, pictures, type Airline } from './livery';
import { flightReady } from './fly';
import { deckWords, FlightDeck } from './flightDeck';
import { glassMaterial, insideMaterial, linerMaterial, sheetUniforms, shellMaterial, thingMaterial, type DeckUniforms, type PlaneUniforms, type SheetUniforms } from './planeShader';

interface Head { words?: string[]; meshes: { name: string; corners: number; indices: number; at: number }[]; light: [number, number]; seats: [number, number, number][]; levels: { corners: number; indices: number; at: number }[] }
/** how far (m) the inside is drawn from outside; the airline's picture (px); the sun through the windows; from where on the middle and the far level are drawn */
export type PlaneQuality = readonly [see: number, art: number, sun: number, mid: number, far: number];
export interface PlaneSky { /** its position is the way to it (the core's own reading: viewCull) */ sun: THREE.Light | null; hemi: THREE.HemisphereLight; night: boolean; /** how bright the daylight is that comes in, by the page's own fill light (the terminal's is a whole sky's, the game's a small share beside its sun and its surroundings) */ fill?: number }

interface Pack { head: Head; data: ArrayBuffer; from: number }
export async function pack(url: string): Promise<Pack> {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); const data = await r.arrayBuffer(), n = new DataView(data).getUint32(4, true);
  return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(data, 8, n))) as Head, data, from: 8 + n };
}
/** a level of a shell (planehull.py, jumbohull.py `pack`): a place, its normal, what it is a part of, its place in the sheet */
export function shellGeometry(shell: Pack, l: Head['levels'][number]): THREE.BufferGeometry {
  const at = shell.from + l.at, g = new THREE.BufferGeometry(), f = new THREE.InterleavedBuffer(new Float32Array(shell.data.slice(at, at + l.corners * 20)), 5), raw = new Int8Array(f.array.buffer), i8 = new THREE.InterleavedBuffer(raw, 20), u16 = new THREE.InterleavedBuffer(new Uint16Array(f.array.buffer), 10);
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(f, 3, 0)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(i8, 3, 12, true)); g.setAttribute('aPart', new THREE.InterleavedBufferAttribute(i8, 1, 15, true)); g.setAttribute('aSu', new THREE.InterleavedBufferAttribute(u16, 2, 8, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(shell.data.slice(at + l.corners * 20, at + l.corners * 20 + l.indices * 2)), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
/** what every plane shares: the models and the sheet, fetched once */
export class PlaneKit {
  readonly shells: THREE.BufferGeometry[] = []; readonly made = new Map<string, THREE.BufferGeometry>(); seats: [number, number, number][] = []; sheet!: SheetUniforms; /** what is printed on the flight deck, and the letters its screens write with */ words!: { map: THREE.Texture; wide: Float32Array }; triangles: Record<string, number> = {};
  private static one: Promise<PlaneKit> | null = null;
  static load(renderer: THREE.WebGLRenderer, aniso: number): Promise<PlaneKit> { return (PlaneKit.one ??= new PlaneKit().fetch(renderer, aniso)); }
  private async fetch(renderer: THREE.WebGLRenderer, aniso: number): Promise<PlaneKit> {
    const base = `${import.meta.env.BASE_URL}models/planes/`;
    const [shell, inside, sheet] = await Promise.all([pack(`${base}crj-shell.bin`), pack(`${base}crj-inside.bin`), new THREE.TextureLoader().loadAsync(`${base}crj-sheet.png`)]);
    sheet.flipY = false; sheet.colorSpace = THREE.NoColorSpace; sheet.anisotropy = aniso; renderer.initTexture(sheet); memory.add('planes', textureBytes(2048, 2048));
    this.sheet = sheetUniforms(sheet, inside.head.light); this.seats = inside.head.seats; this.words = deckWords(inside.head.words ?? [], aniso); await flightReady();
    for (const l of shell.head.levels) {
      const g = shellGeometry(shell, l); this.shells.push(g); this.triangles[`shell${this.shells.length - 1}`] = l.indices / 3; memory.add('planes', l.corners * 60 + l.indices * 2);
    }
    for (const m of inside.head.meshes) {
      const at = inside.from + m.at, buf = inside.data.slice(at, at + m.corners * 24), g = new THREE.BufferGeometry(), f = new THREE.InterleavedBuffer(new Float32Array(buf), 6), i8 = new THREE.InterleavedBuffer(new Int8Array(buf), 24), u8 = new THREE.InterleavedBuffer(new Uint8Array(buf), 24);
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(f, 3, 0)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(i8, 3, 12, true)); g.setAttribute('aTint', new THREE.InterleavedBufferAttribute(u8, 4, 16, true)); if (m.name === 'deck' || m.name === 'ink') g.setAttribute('aPart', new THREE.InterleavedBufferAttribute(i8, 1, 15, true)); g.setAttribute('aLit', new THREE.InterleavedBufferAttribute(u8, 2, 20, true));
      const idx = new Uint32Array(inside.data.slice(at + m.corners * 24, at + m.corners * 24 + m.indices * 4)); g.setIndex(new THREE.BufferAttribute(m.corners < 65536 ? Uint16Array.from(idx) : idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); this.made.set(m.name, g); this.triangles[m.name] = m.indices / 3; memory.add('planes', m.corners * 72 + m.indices * 4);
    }
    return this;
  }
}
let count = 0;
/** where the fans stand (the shell's nacelles) */
const FANS: [number, number, number][] = [[2.310, 3.511, -25.64], [-2.310, 3.511, -25.64]];

export class Plane {
  readonly group = new THREE.Group(); readonly inside = new THREE.Group(); readonly own: PlaneUniforms; /** its flight deck's parts and screens (flightDeck.ts writes them for the one that is flown) */ readonly deck: DeckUniforms; airline: Airline; level = -1; aboard = false; /** at a bridge: its own stairs stay folded away */ docked = false; lamps = 1; spin = 0;
  private readonly print: THREE.Mesh; private readonly shell: THREE.Mesh; private readonly gear: THREE.Mesh; private readonly stairs: THREE.Mesh; private readonly leaf: THREE.Mesh; private readonly fans: THREE.InstancedMesh; private readonly seats: CopyStore | null = null; private readonly inverse = { value: new THREE.Matrix4() }; private readonly eye = new THREE.Vector3(); private readonly one = new THREE.Matrix4();
  constructor(readonly kit: PlaneKit, airline: string, private readonly q: PlaneQuality, private readonly aniso: number, at: { east: number; north: number; up: number; /** the way its nose points, degrees clockwise from north */ faces: number }) {
    this.airline = AIRLINES.find((a) => a.id === airline) ?? AIRLINES[0];
    this.own = { uArt: { value: null }, uPics: { value: null }, uEngine: { value: new THREE.Color() }, uCloth: { value: new THREE.Color() }, uSee: { value: 0 }, uDoor: { value: 1 }, uLamp: { value: new THREE.Color() }, uSkyL: { value: new THREE.Color() }, uSunL: { value: new THREE.Color() }, uSunD: { value: new THREE.Vector3(0, 1, 0) } };
    const sh = kit.sheet, thing = thingMaterial(sh), mesh = (g: THREE.BufferGeometry, m: THREE.Material, name: string, casts = true): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.name = name; o.castShadow = o.receiveShadow = casts; return o; };
    this.group.position.set(at.east, at.up, -at.north); this.group.rotation.y = Math.PI - THREE.MathUtils.degToRad(at.faces); this.group.updateMatrixWorld(true); this.inverse.value.copy(this.group.matrixWorld).invert();
    this.shell = mesh(kit.shells[0], shellMaterial(this.own, sh), 'plane_shell'); this.gear = mesh(kit.made.get('gear0')!, thing, 'plane_gear');
    this.fans = new THREE.InstancedMesh(kit.made.get('fan0')!, thing, 2); this.fans.name = 'plane_fans'; this.fans.castShadow = false; this.fans.receiveShadow = true; this.turn(0);
    const solid = insideMaterial(this.own, sh, q[2] > 0, false, this.inverse); this.deck = FlightDeck.cold(kit.words.map); const deck = insideMaterial(this.own, sh, q[2] > 0, false, this.inverse, this.deck), print = mesh(kit.made.get('ink')!, insideMaterial(this.own, sh, q[2] > 0, false, this.inverse, this.deck, true), 'plane_ink', false); this.print = print; print.receiveShadow = false;
    this.inside.add(mesh(kit.made.get('cabin')!, solid, 'plane_cabin', false), mesh(kit.made.get('deck')!, deck, 'plane_deck', false), print, mesh(kit.shells[0], linerMaterial(this.own, sh), 'plane_liner', false), mesh(kit.shells[0], glassMaterial(this.own, sh), 'plane_glass', false));
    this.leaf = mesh(kit.made.get('leaf')!, solid, 'plane_leaf', false); this.leaf.visible = false; this.inside.add(this.leaf);
    this.stairs = mesh(kit.made.get('stairs')!, thing, 'plane_stairs'); this.group.add(this.shell, this.gear, this.fans, this.inside, this.stairs);
    // the seats: the core's store picks which of the 43 pairs are in view and at which level
    const store = new CopyStore(`plane_seats${count++}`, { step: 0.7, up: true, whole: true }), sm = insideMaterial(this.own, sh, q[2] > 0, true, this.inverse), k = [0, 1, 2].map((l) => store.mesh({ geometry: kit.made.get(`seat${l}`)!, material: sm, name: `plane_seat${l}`, casts: false, cold: l > 0 }));
    store.kind(0, { levels: [[k[0], q[0] > 60 ? 3.6 : 2.4], [k[1], q[0] > 60 ? 14 : 9], [k[2], Math.max(30, q[0] + 26)]], lift: 0.6, ball: 0.9 });
    this.seats = store; this.sit();
    this.paint(this.airline.id);
  }
  /** the seats where the jet is now (43 pairs: a few us) */
  private sit(): void { const s = this.seats; if (!s) return; const w = this.group.matrixWorld, m = this.one; for (const [x, y, z] of this.kit.seats) { m.makeTranslation(x, z, -y).premultiply(w); s.putWhole(m.elements, 0, 0); } s.end(0); }
  /** flown: its matrix (three's axes, its nose over the ground at 0), how far its wheels are down. Its seats go with it only while one sees in */
  move(m: THREE.Matrix4, gear = 1, seats = false): void {
    const g = this.group; g.matrixAutoUpdate = false; g.matrix.copy(m); g.updateMatrixWorld(true); this.inverse.value.copy(g.matrixWorld).invert(); if (seats || this.own.uSee.value > 0) this.sit();
    // (the legs fold for real when the shell is cut for them: docs/research/flying, step 3)
    this.gear.visible = gear > 0.02; this.gear.position.y = 1.5 * (1 - gear);
  }
  /** set down again where it was built to stand */
  park(at: { east: number; north: number; up: number; faces: number }): void { const g = this.group; g.position.set(at.east, at.up, -at.north); g.rotation.set(0, Math.PI - THREE.MathUtils.degToRad(at.faces), 0); g.updateMatrix(); this.move(g.matrix.clone()); this.sit(); }
  /** what is added to the scene */
  get parts(): THREE.Object3D[] { return this.seats ? [this.group, this.seats.group] : [this.group]; }
  paint(id: string): void {
    this.airline = AIRLINES.find((a) => a.id === id) ?? this.airline; this.own.uArt.value?.dispose(); this.own.uPics.value?.dispose();
    this.own.uArt.value = livery(this.airline, this.q[1], this.aniso); this.own.uPics.value = pictures(this.airline, this.aniso); this.own.uEngine.value.set(this.airline.engine); this.own.uCloth.value.set(this.airline.cloth);
  }
  /** the fans, turned by so much (rad) */
  turn(by: number): void { this.spin = (this.spin + by) % (Math.PI * 2); FANS.forEach(([x, y, z], i) => { this.one.makeRotationZ(this.spin * (i ? 1 : 1) + i).setPosition(x, y, z); this.fans.setMatrixAt(i, this.one); }); this.fans.instanceMatrix.needsUpdate = true; }
  door(open: boolean): void { this.own.uDoor.value = open ? 1 : 0; this.leaf.visible = !open; }
  /** once a frame: which level, whether one can see in, the light now */
  update(camera: THREE.Camera, sky: PlaneSky): void {
    const p = this.eye.copy(camera.position).applyMatrix4(this.inverse.value), dx = Math.max(Math.abs(p.x) - 1.4, 0), dz = Math.max(-36 - p.z, p.z, 0), far = Math.hypot(dx, Math.max(p.y - 4.4, 0), dz), aft = -p.z;
    this.aboard = Math.abs(p.x) < 1.35 && aft > 1.3 && aft < 25.2 && p.y > 2.2 && p.y < 4.4;
    const l = far > this.q[4] ? 2 : far > this.q[3] ? 1 : 0, see = this.aboard || far < this.q[0];
    if (l !== this.level) { this.level = l; this.shell.geometry = this.kit.shells[l]; this.gear.geometry = this.kit.made.get(`gear${l}`)!; this.fans.geometry = this.kit.made.get(`fan${l}`)!; }
    this.own.uSee.value = see ? 1 : 0; this.inside.visible = see; /* (letters a few mm high: read on the flight deck, a blur from the cabin) */ this.print.visible = aft < 7; this.stairs.visible = !this.docked && l < 2 && this.own.uDoor.value > 0; this.seats?.setShown(see);
    const h = sky.hemi, k = (h.intensity / Math.PI) * (sky.night ? 1 : sky.fill ?? 1); this.own.uSkyL.value.copy(h.color).multiplyScalar(k * 3.5);
    if (sky.sun) { this.own.uSunL.value.copy(sky.sun.color).multiplyScalar(sky.night ? 0 : (4 * sky.sun.intensity) / Math.PI); this.own.uSunD.value.copy(sky.sun.position).normalize().transformDirection(this.inverse.value); }
    this.own.uLamp.value.setRGB(1, 0.955, 0.88).multiplyScalar(this.lamps * (sky.night ? 1.0 : 2.5));
  }
  stats(): Record<string, unknown> { return { level: this.level, sees: this.own.uSee.value, aboard: this.aboard, triangles: this.kit.triangles, seats: this.seats ? [0, 1, 2].map((m) => this.seats!.seen(m)) : null }; }
}
