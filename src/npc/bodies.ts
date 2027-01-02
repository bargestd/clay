// A vehicle's designated body (its panels whole triangles, as the vehicles editor has them: tools/npc/designated.py) put right round its panels, once, as it is
// loaded (wasm/accra-cabin mend.rs, where each step is said): real gaps, turned edges, gutters and rubber, doors shut from behind, the lids' backs. The packed file
// stays as it is. The playground and the car editor call this for the car on show; the game's packer calls the same Rust (examples/mend.rs), so nothing of it runs
// in flight.
//
// Cost (perf-gate): 5 to 60 ms of Rust a vehicle, once. Of the triangles, the lids' backs (0 to 400) are drawn only while that lid is open.
import type { LodRec } from './assets';
import bodies from './bodies.json';

export const BODIES = bodies as unknown as Record<string, { bonnet?: { back?: boolean }; boot?: { back?: boolean | 2 }; /** Ahenfie Motors' badge on the nose: how high its middle is, how tall it is, the disc behind it (its radius; 0 none) (m) */ /** how far to its right its front's own middle is, where the model is not built round its middle line: its number plate goes there, as its badge does */ mid?: number; /** its windows where its model has them wrong (mend.rs `windows`): how near outside a pane what covers it stands (m); the greys its panes were packed in */ guard?: number; panes?: number[]; /** a panel (as mend.rs numbers them) whose paint from this height up is black trim: the Mini's tailgate over its window, white under a black spoiler */ dark?: number[]; /** built shut, its windows laid on it: how far behind the glass its skin lies, which is cut out there (m) */ shut?: number; badge?: number[]; /** where it was put by hand (playground/interiors.html): how high, how tall, its disc, how far to the vehicle's right */ badgeAt?: number[] }>;
type Rec = { name: string; panels?: number[][] | null; cabin?: { seat?: number[] | null } | null };
/** the driver's eyes over their hips (m): what the outside mirrors are turned to */
const EYES = 0.64;
/** the bodies as they are designated: their place in vehicles0d.bin and their hinges */
export type Designated = Record<string, LodRec & { size: number; panels: number[][] | null; marked: Record<string, number> }>;

/** the lids' rows as mend.rs `lids` reads them (tools/npc/bodybins.py writes the same): the panel, whether it opens in two leaves, whether it is given a back (a bonnet's is
 *  its design's own flat sheet, kit.rs `bay`: with one here too the two cut through each other; 2: one flat liner, a pickup's tailgate) */
export function lidRows(r: Rec, bare?: number[], own = BODIES[r.name] ?? {}): number[] {
  const out: number[] = [], p = r.panels ?? [];
  // (its hinges' slots: carpack.py hinges, bonnet 4 and 5, boot 6 and 7; two leaves are hung one on each side)
  for (const [name, panel, at] of [['bonnet', 3, 4], ['boot', 4, 6]] as const) {
    const a = p[at], b = p[at + 1], on = (x?: number[]) => !!x?.some((v) => v);
    if (on(a) || on(b)) out.push(panel, +(on(a) && on(b) && a[3] * b[3] < 0), +(own[name]?.back ?? name === 'boot'));
  }
  // (and the badge's: mend.rs `badge`)
  const g = bare ?? own.badgeAt ?? own.badge;
  if (g) out.push(...badgeRows(g, !!bare));
  if (own.mid) out.push(12, own.mid, 0);
  if (own.guard) out.push(13, own.guard, 0);
  if (own.panes) out.push(14, own.panes[0], own.panes[1]);
  if (own.shut) out.push(15, own.shut, 0);
  if (own.dark) out.push(16, own.dark[0], own.dark[1]);
  const s = r.cabin?.seat;
  if (s?.length === 3) out.push(17, s[0], s[1] + EYES, 18, s[2], 0);
  return out;
}
/** the badge's rows; `bare`: it is left out of the body and its place made ready, to be drawn by itself while it is moved */
export const badgeRows = (g: number[], bare = false): number[] => [9, g[0], g[3] ?? 0, 10, g[1], g[2] ?? 0, ...(bare ? [11, 0, 0] : [])];

export interface Mended {
  buf: ArrayBuffer; L: LodRec;
  /** what is drawn over the same vertices only while the boot, or the bonnet, is open */ boot: Uint32Array; bonnet: Uint32Array;
  tally: string; ms: number;
}
/** A mended body's vertices as they are drawn, once its inside is fitted: a cover over the head of a door's frameless window goes from the door to the roof (mend.rs STAYS: the insides are
 *  fitted with it as the door's, and left on the door it stood on top of the open window's glass) */
export function coversToRoof(verts: Uint8Array): Uint8Array {
  for (let o = 0; o + 24 <= verts.length; o += 24) if ((verts[o + 15] & 159) === 6 && verts[o + 16] === 16 && verts[o + 17] === 16 && verts[o + 18] === 18 && (verts[o + 19] & 252) === 60) { verts[o + 15] = 6; verts[o + 19] = 60; }
  return verts;
}
/** `r`'s packed level `L` in `buf`, mended: a level of its own in the same vertex */
export async function mendBody(r: Rec, buf: ArrayBuffer, L: LodRec, bare?: number[]): Promise<Mended> {
  const m = await import('../wasm/cabin/accra_cabin.js');
  await m.default();
  const t = performance.now(), ni = L.ni ?? 0, idx = L.i32 ? new Uint32Array(buf.slice(L.i, L.i + ni * 4)) : Uint32Array.from(new Uint16Array(buf.slice(L.i, L.i + ni * 2)));
  const b = new m.MendedBody(new Uint8Array(buf, L.v, L.nv * 24), idx, new Float32Array(lidRows(r, bare))), v = b.vertices(), i = b.indices(), [a, z, e] = b.ends(), tally = b.tally();
  b.free();
  const file = new Uint8Array(v.length + a * 4);
  file.set(v); file.set(new Uint8Array(i.buffer, i.byteOffset, a * 4), v.length);
  return { buf: file.buffer, L: { v: 0, nv: v.length / 24, i: v.length, ni: a, i32: true, oct: true } as unknown as LodRec, boot: i.slice(a, z), bonnet: i.slice(z, e), tally, ms: performance.now() - t };
}
