// The shore page's shots for a look check, the same set every time (playground/shore.html?hold=1&ui=0, :5403):
//   const m = await import('/tools/shore/shots.ts'); window.job = m.beach('d_'); m.near('kd_', 0); m.air('ka_', 0)
// saved to docs/screens/look/shore (git-ignored) by the dev server.
import { SAND_KINDS, freshPatch, type SPt, type SandPatchRec } from '../../src/shore/settings';

interface Shore {
  views: Record<string, [number, number, number, number, number]>;
  look(x: number, y: number, agl: number, hd: number, p: number): void; shot(name: string): Promise<string>; set(l: SandPatchRec[]): void; wet(k: number): void; water(on: boolean): void;
  allKinds(): void; box(a: number, i: number, w: number, h: number): SPt[]; at(a: number, i: number): SPt;
}
const S = () => (window as unknown as { __shore: Shore }).__shore;
const word = (s: string) => s.replace(/[^\w]+/g, '_');

/** the bare beach from every view of the page's list */
export async function beach(pre: string): Promise<number> {
  const s = S(), v = Object.entries(s.views);
  s.set([]);
  for (const [n, p] of v) { s.look(...p); await s.shot(pre + word(n)); }
  return v.length;
}
/** a kind laid over the whole width of the beach, `damp` its own (null: as the beach is there) */
const whole = (kind: string, damp: number | null): SandPatchRec => ({ ...freshPatch('all', S().box(0, 30, 420, 90)), kind, damp, edge: [1, 1, 1, 1] });
/** each kind on its own: at eye level with the bare beach beside it, and at the feet */
export async function near(pre: string, damp: number | null, kinds: readonly string[] = SAND_KINDS.map((k) => k.id)): Promise<number> {
  const s = S(), a = s.at(0, 19), f = s.at(0, 23);
  for (const kind of kinds) {
    s.set([{ ...freshPatch('one', s.box(0, 27, 14, 9)), kind, damp, edge: [0, 0, 1, 1] }]);
    s.look(a[0], a[1], 1.7, 345, -24); await s.shot(`${pre}${kind}`);
    s.look(f[0], f[1], 1.3, 345, -50); await s.shot(`${pre}${kind}_feet`);
  }
  s.set([]);
  return kinds.length * 2;
}
/** each kind over the whole beach, straight down from 25, 60 and 150 m and at a slant from 30 m: does its scan repeat? */
export async function air(pre: string, damp: number | null, kinds: readonly string[] = SAND_KINDS.map((k) => k.id)): Promise<number> {
  const s = S(), a = s.at(0, 34), o = s.at(-20, 26);
  for (const kind of kinds) {
    s.set([whole(kind, damp)]);
    for (const h of [25, 60, 150]) { s.look(a[0], a[1], h, 345, -89); await s.shot(`${pre}${kind}_${h}`); }
    s.look(o[0], o[1], 30, 75, -35); await s.shot(`${pre}${kind}_slant`);
  }
  s.set([]);
  return kinds.length * 4;
}
/** a preset's short set: the beach at eye level, the feet, the wet edge, from 30 m and 150 m, and the nine kinds in a row,
 *  dry and wet */
export async function preset(pre: string): Promise<string> {
  const s = S(), v = s.views;
  s.set([]);
  for (const n of ['Eye level', 'Feet', 'Wet edge', 'Oblique 30 m', '150 m up']) { s.look(...v[n]); await s.shot(pre + word(n)); }
  const c = s.at(0, 8);
  for (const [n, damp] of [['row', 0], ['row_wet', 0.9]] as const) { s.set((s.allKinds as unknown as (d: number) => SandPatchRec[])(damp)); s.look(c[0], c[1], 11, 345, -34); await s.shot(pre + n); }
  s.set([]);
  return pre;
}
