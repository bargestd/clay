// The vehicles' designed insides (docs/research/car-interiors): which vehicle has which (cabins.json), made for its body by one kit of parts in Rust
// (wasm/accra-cabin) from its design's file (cabins/) and laid on its sheets (tools/npc/cabinsheet.py), in the vehicles' own arrays, to be drawn by their own program (materials.ts, `inside`).
// In the playground and the car editor a car at a time; the game takes them packed.
//
// Cost (perf-gate): making one, 0.1 to 0.4 s in Rust, most of it the baked shadow: never in a frame. The sheets: 1.4 MB a design on the card at 1,024, 0.35 at 512.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { loadKtx2 } from '../render/ktx2';
import { memory } from '../stream/memory';
import type { LodRec } from './assets';
import { noInsides, type Insides } from './cabinShader';
import cabins from './cabins.json';
import { carArrays, HOW, type CarArrays, type CarKernel } from './carLevels';
import type { Glass } from '../ui/minimapWire';

export interface InsideOf { design: string; /** the badge on its wheel, where it was put by hand: how far from the middle, across and up, and how tall (m) */ badge?: number[]; /** what is behind its seats: a boot (none said), 1 a van's hold, 2 a wall */ van?: number; /** the cabin's box, felt out anew (tools/npc/insideplan.py): the pack's was guessed */ box?: number[]; floor: number; rows: number[]; boot: number; nose: number; wheel?: number[]; /** the driver's hip, where the vehicle's own record has it too near the wheel */ seat?: number[]; /** the inner panels' paths where they were drawn (x, y round them, on the car's side; both sides have the same): the front doors', the rear or sliding ones' */ inner?: [number, number][]; inner2?: [number, number][] }
export const INSIDE = cabins as Record<string, InsideOf>;
/** Ahenfie Motors' badge on a steering wheel, unless it was put elsewhere (InsideOf `badge`): on the middle of the part it sits on, 48 mm tall. The middle of each design's own
 *  cushion on its hub's picture, measured (Loom's cushion from edge to edge, Mate's ring), and how many metres the picture is across there, on a wheel of 1 m radius */
export const WHEEL_BADGE = [0, 0, 0.048];
/** a design's file (cabins/<id>.json): its name, the colour it lines a body with, its badge's place (the middle of its own cushion on its hub's picture, measured, and how many
 *  metres the picture is across there, on a wheel of 1 m radius), where each surface lies on its sheet (px of 2,048). The rest is the kit's: wasm/accra-cabin design.rs */
export interface DesignFile { id: string; name: string; line: string; /** what moves on its screens when one drives by them (src/workers/instruments.ts) */ live?: Glass; badge: { mid: [number, number]; across: number }; sheet: Record<string, [number, number, number, number]> }
const files = import.meta.glob<string>('./cabins/*.json', { eager: true, query: '?raw', import: 'default' }), seats = import.meta.glob<string>('./cabins/*.seats.bin', { eager: true, query: '?url', import: 'default' });
// (a design's file that cannot be read, half written while it is being made, is that design's loss alone)
export const DESIGNS: Record<string, DesignFile> = Object.fromEntries(Object.entries(files).flatMap(([f, t]) => { try { const d = JSON.parse(t) as DesignFile; return d.sheet ? [[d.id, d] as const] : []; } catch { console.warn(`${f}: not a design`); return []; } }));
/** the hub's own piece of the sheet: left, top, right, foot */
export function hubOn(design: string): [number, number, number, number] | null { const r = DESIGNS[design]?.sheet.hub; return r ? [r[0] / 2048, r[1] / 2048, (r[0] + r[2]) / 2048, (r[1] + r[3]) / 2048] : null; }
/** where that is on the design's sheet: its middle, its height */
export function wheelBadge(own: InsideOf, radius: number): [number, number, number, number] {
  const d = DESIGNS[own.design]; if (!d) return [0, 0, 0, 0];
  const h = d.badge, [x, y, w, t] = d.sheet.hub, [dx, dy, tall] = own.badge ?? WHEEL_BADGE, px = w / (h.across * radius);
  return [(x + h.mid[0] * w + dx * px) / 2048, (y + h.mid[1] * t - dy * px) / 2048, (tall * px) / 2048, 0];
}

/** what a vehicle's record (vehicles.json) says of its body that an inside is fitted to */
export interface BodyRec { name: string; cabin?: { box: number[]; seat?: number[] | null } | null; panels?: number[][] | null; grips?: { wheel?: number[] | null } | null }
/** its steering wheel: its middle, the way it faces, its radius; a body with none has it where the driver's hands are */
export const hipOf = (r: BodyRec, own: InsideOf): number[] => own.seat ?? r.cabin!.seat!;
export const boxOf = (r: BodyRec, own: InsideOf): number[] => own.box ?? r.cabin!.box;
export function steeringOf(r: BodyRec, own: InsideOf): number[] {
  const hip = hipOf(r, own);
  return own.wheel ?? r.grips?.wheel ?? [hip[0] + 0.33, hip[1] + 0.27, hip[2], -0.906, 0.423, 0, 0.2];
}
/** the numbers the kit takes, in the order wasm/accra-cabin lib.rs `fit` reads them */
function numbers(r: BodyRec, own: InsideOf): { body: Float32Array; doors: Float32Array } {
  const p = r.panels ?? [], wheel = steeringOf(r, own), doors: number[] = [];
  // (which doors there are, and the paths drawn for their inner panels: their shapes are the kit's to find, from the triangles that are theirs)
  for (const i of [0, 1]) for (const s of [0, 1]) { const q = p[i * 2 + s], a = own[i ? 'inner2' : 'inner'] ?? []; if (q?.some((x) => x)) doors.push(i, s ? 1 : -1, q[0] === 1 ? 1 : 0, q[8], a.length, ...a.flat()); }
  return { body: new Float32Array([...boxOf(r, own), ...hipOf(r, own).slice(0, 3), own.floor, ...wheel.slice(0, 7), own.boot, p[4]?.[1] ?? 0, own.nose, 0, 0, own.van ?? 0, own.rows.length, ...own.rows]), doors: new Float32Array(doors) };
}

/** a door as the kit found it: its panel (0 front, 1 rear or sliding), its side, its window's foot (height at x = 0, slope), its shape and its inner panel's path */
export interface DoorPath { panel: number; side: number; sill: [number, number]; at: [number, number][]; path: [number, number][] }
/** an inside as it is packed: 24 bytes a vertex as the near levels' (carpack.py), then its corners, four bytes each */
export interface InsideFile { file: Uint8Array; nv: number; ni: number; shell: Uint32Array; ends: number[]; doors: DoorPath[]; tally: [string, number][] }
export interface InsideMade { doors: DoorPath[]; arrays: CarArrays; /** the body's own corners to draw with it, over the vertices as `carArrays` gives them */ shell: Uint32Array; /** where the always, the boot's and the bonnet's corners end */ ends: number[]; tally: [string, number][]; ms: number }
/** the inside of the vehicle `r`, for its packed level `L` in `buf`. `seated`: its design's seats, where they are not to be fetched (tools/npc/insidepack.mjs) */
export async function insideFile(kernel: CarKernel, r: BodyRec, buf: ArrayBuffer, L: LodRec, light: boolean, own: InsideOf = INSIDE[r.name], seated?: Uint8Array): Promise<InsideFile> {
  const m = await import('../wasm/cabin/accra_cabin.js');
  await m.default();
  const b = carArrays(kernel, buf, [{ L, slot: 0 }], 24, HOW.wide), k = numbers(r, own);
  const c = new m.Cabin(b.pos, b.idx as Uint32Array, b.pm.filter((_, i) => !(i & 1)), b.col.filter((_, i) => (i & 3) === 3), k.body, k.doors, files[`./cabins/${own.design}.json`], seated ?? new Uint8Array(await (await fetch(seats[`./cabins/${own.design}.seats.bin`])).arrayBuffer()), light);
  const v = c.vertices(), i = c.indices(), file = new Uint8Array(v.length + i.byteLength);
  file.set(v); file.set(new Uint8Array(i.buffer, i.byteOffset, i.byteLength), v.length);
  const out: InsideFile = { file, nv: v.length / 24, ni: i.length, doors: [], shell: c.shell(), ends: [...c.ends()], tally: c.tally().split('\n').map((x): [string, number] => { const [a, z] = x.split(' '); return [a, +z]; }) };
  const q = c.paths(), doors: DoorPath[] = out.doors;
  for (let k = 0; k < q.length;) { const [a, b] = [q[k + 4], q[k + 5]], pts = (o: number, n: number): [number, number][] => Array.from({ length: n }, (_, j) => [q[o + j * 2], q[o + j * 2 + 1]]); doors.push({ panel: q[k], side: q[k + 1], sill: [q[k + 2], q[k + 3]], at: pts(k + 6, a), path: pts(k + 6 + a * 2, b) }); k += 6 + (a + b) * 2; }
  c.free();
  return out;
}
/** the same as arrays to draw, in the model slot `slot` */
export async function makeInside(kernel: CarKernel, r: BodyRec, buf: ArrayBuffer, L: LodRec, slot: number, light: boolean, own: InsideOf = INSIDE[r.name]): Promise<InsideMade> {
  const t = performance.now(), { file, nv, ni, ...rest } = await insideFile(kernel, r, buf, L, light, own);
  return { ...rest, arrays: carArrays(kernel, file.buffer as ArrayBuffer, [{ L: { v: 0, nv, i: nv * 24, ni, i32: true } as unknown as LodRec, slot }], 24, HOW.wide), ms: performance.now() - t };
}

/** A design's sheets as a preset has them (Quality.carInside), for the vehicle that has it: its slot, its wheel's radius. A vehicle's own, so a sheet comes with the car that needs
 *  it; the last few are kept. null: the preset has none */
const KEPT = 3, sheets = new Map<string, Promise<{ textures: THREE.Texture[]; bytes: number; gpuBytes: number }>>();
export async function loadInside(renderer: THREE.WebGLRenderer, q: Quality, own: InsideOf, slot: number, radius: number): Promise<{ insides: Insides; bytes: number; gpuBytes: number } | null> {
  const [px, depth] = q.carInside, d = DESIGNS[own.design];
  if (!px || !d) return null;
  const tag = px >= 2048 ? '' : '1', at = `${import.meta.env.BASE_URL}data/v1/npc/cabin-${d.id}-`, key = `${at}${tag}${depth ? 'n' : ''}`;
  const have = sheets.get(key), had = have ?? loadKtx2(renderer, [`${at}c${tag}.ktx2`, ...(depth ? [`${at}n${tag}.ktx2`] : [])], { color: [true, false], aniso: Math.max(4, q.texAniso), array: true });
  if (!have) void had.then((x) => memory.add('insides', x.gpuBytes), () => {});
  sheets.delete(key); sheets.set(key, had); had.catch(() => sheets.delete(key));
  for (const [k, old] of sheets) { if (sheets.size <= KEPT) break; sheets.delete(k); void old.then((x) => { x.textures.forEach((t) => t.dispose()); memory.remove('insides', x.gpuBytes); }); }
  const t = await had, of = noInsides(), badge = new Float32Array(of.length);
  of.set([...new THREE.Color(d.line).toArray(), 0], slot * 4); badge.set(wheelBadge(own, radius), slot * 4);
  return { insides: { colour: t.textures[0], relief: t.textures[1] ?? null, depth, of, badge }, bytes: t.bytes, gpuBytes: t.gpuBytes };
}

const noSheet = (): THREE.Texture => { const t = new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1); t.needsUpdate = true; return t; };
/** the insides of one car at a time, over sheets that `put` changes: one material for whichever car the player is in, made and compiled while the game loads. A material a car wrote its
 *  shader's text again on the frame the car was got into (20 ms: 31 Dec 2026) */
export function oneInside(q: Quality): { insides: Insides; put(i: Insides): void } {
  const colour = noSheet(), relief = q.carInside[1] ? noSheet() : null, of = noInsides(), badge = new Float32Array(of.length), live = { colour: { value: colour }, relief: { value: relief ?? colour } };
  return { insides: { colour, relief, depth: q.carInside[1], of, badge, live }, put: (i) => { of.set(i.of); if (i.badge) badge.set(i.badge); live.colour.value = i.colour; if (i.relief) live.relief.value = i.relief; } };
}

/** The sheets of the street's insides: one texture array for all of them, a layer a design, of a size the preset sets (Quality.carInside), each fetched when the first car that has it comes
 *  near (life.ts asks at a snapshot) and sent to the card a sheet a frame. A design not here yet is not drawn (materials.ts): its cars are as empty as their glass is dark for that moment.
 *  Cost: at 512 with the relief 0.7 MB a design on the card and as much kept here, room for all of them made with the first; 1.4 MB fetched a design. In a frame nothing */
export class InsidePool {
  readonly insides: Insides;
  private readonly layers = new Map<string, number>();
  private readonly asked = new Set<string>();
  private readonly queue: string[] = [];
  private running = false;
  private arrays: THREE.CompressedArrayTexture[] | null = null;
  /** `of`: by model slot its name and its wheel's radius (null: no designed inside); `held`: told of what is taken on the card */
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly q: Quality, private readonly of: readonly ({ name: string; radius: number } | null)[], private readonly held: (bytes: number) => void) {
    const colour = noSheet(), relief = noSheet(), lined = noInsides(), badge = new Float32Array(lined.length);
    of.forEach((x, m) => {
      const own = x && INSIDE[x.name], d = own && DESIGNS[own.design]; if (!d) return;
      if (!this.layers.has(d.id)) this.layers.set(d.id, this.layers.size);
      lined.set(new THREE.Color(d.line).toArray(), m * 4); badge.set(wheelBadge(own, x.radius), m * 4);
    });
    this.insides = { colour, relief, depth: q.carInside[1], of: lined, badge, live: { colour: { value: colour }, relief: { value: relief } } };
  }
  /** a car in model slot `m` is near: its design's sheet is wanted */
  near(m: number): void {
    const x = this.of[m], d = x && INSIDE[x.name]?.design; if (!d || this.asked.has(d) || !this.layers.has(d)) return;
    this.asked.add(d); this.queue.push(d); if (!this.running) void this.run();
  }
  private async run(): Promise<void> {
    this.running = true;
    for (let d = this.queue.shift(); d; d = this.queue.shift()) {
      try { await this.lay(d); } catch (e) { console.warn(`the inside ${d}: ${e instanceof Error ? e.message : String(e)}`); }
    }
    this.running = false;
  }
  private async lay(d: string): Promise<void> {
    const at = `${import.meta.env.BASE_URL}data/v1/npc/cabin-${d}-`, px = this.q.carInside[4], frame = () => new Promise((ok) => setTimeout(ok, 17)), l = this.layers.get(d)!;
    const { textures } = await loadKtx2(this.renderer, [`${at}c1.ktx2`, `${at}n1.ktx2`], { color: [true, false], array: true });
    // (the packed sheet is 1,024: its first level left out where the preset has less)
    const mips = textures.map((t) => (t.mipmaps as unknown as { data: Uint8Array; width: number; height: number }[]).filter((m) => m.width <= px));
    this.arrays ??= textures.map((t, i) => {
      const a = new THREE.CompressedArrayTexture(mips[i].map((m) => ({ data: new Uint8Array(m.data.byteLength * this.layers.size), width: m.width, height: m.height })) as unknown as ImageData[], mips[i][0].width, mips[i][0].height, this.layers.size, t.format as THREE.CompressedPixelFormat, t.type);
      a.colorSpace = t.colorSpace; a.minFilter = THREE.LinearMipmapLinearFilter; a.magFilter = THREE.LinearFilter; a.anisotropy = 4;
      this.held(mips[i].reduce((n, m) => n + m.data.byteLength, 0) * this.layers.size); return a;
    });
    for (const [i, a] of this.arrays.entries()) {
      await frame();
      (a.mipmaps as unknown as { data: Uint8Array }[]).forEach((m, k) => m.data.set(new Uint8Array(mips[i][k].data.buffer, mips[i][k].data.byteOffset, mips[i][k].data.byteLength), mips[i][k].data.byteLength * l));
      a.addLayerUpdate(l); a.needsUpdate = true; this.renderer.initTexture(a);
    }
    const { colour, relief } = this.insides.live!; [colour.value, relief.value] = this.arrays;
    this.of.forEach((x, m) => { if (x && INSIDE[x.name]?.design === d) this.insides.of[m * 4 + 3] = l; });
  }
}
