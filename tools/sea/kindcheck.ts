// The checks of kindcheck.mjs (its head says what). `was`: the committed seaAmbientWindow.
import { seaAmbientReset, seaAmbientWindow } from '../../src/gen/place/seaAmbient';
import { setSeaKinds } from '../../src/gen/place/seaKinds';
import { FISH, FISH_INST, PLANTS, SEA_INST } from '../../src/render/seaLife/species';
import type { SeaKindRec } from '../../src/data/worldEdits';

type Win = typeof seaAmbientWindow;
/** a bed from the beach out to 40 m deep over 1 km, rough; a fresh lagoon inland of it */
const bed = (x: number, y: number) => (y > 0 ? -3 - 2 * Math.sin(x * 0.021) * Math.cos(y * 0.017) : 0.6 + y * 0.04 + Math.sin(x * 0.11) * 0.25 + Math.sin(y * 0.07 + x * 0.013) * 0.6);
const ground = { heightAt: bed } as never;
const waterAt = ((x: number, y: number) => (y > 0 ? { level: 0.4, kind: 1 } : bed(x, y) < 0 ? { level: 0, kind: 0 } : null)) as never;

/** everything laid out round a few points: each kind's things as strings of their numbers */
function lay(win: Win): { plants: Map<number, string[]>; fish: Map<number, string[]>; at: Map<number, string[]> } {
  const plants = new Map<number, string[]>(), fish = new Map<number, string[]>(), at = new Map<number, string[]>();
  const put = (m: Map<number, string[]>, k: number, s: string) => { const a = m.get(k); if (a) a.push(s); else m.set(k, [s]); };
  const inst = (c: { inst: Float32Array; sp: Uint8Array; n: number }) => {
    for (let n = 0; n < c.n; n++) { const a = c.inst.subarray(n * SEA_INST, (n + 1) * SEA_INST); put(plants, c.sp[n], a.join(',')); put(at, c.sp[n], `${a[0]},${a[2]}`); }
  };
  for (const [x, y] of [[0, -60], [400, -200], [-700, -520], [250, 160], [1500, -900]]) {
    while (win(x, -y, 0, 0, 90, 170, 1, 2, 1e9, ground, waterAt, 1400, inst, inst, (c) => {
      for (const g of c.groups) g.parts.forEach((a, q) => { for (let o = 0; o < a.length; o += FISH_INST) put(fish, g.sp[q], `${g.id}:${a.subarray(o, o + FISH_INST).join(',')}`); });
    }));
  }
  return { plants, fish, at };
}
const eq = (a: string[] = [], b: string[] = []) => a.length === b.length && a.every((s, i) => s === b[i]);
const n = (m: Map<number, string[]>, k: number) => m.get(k)?.length ?? 0;

export function run(was: { seaAmbientWindow: Win }): boolean {
  let bad = 0;
  const say = (ok: boolean, what: string) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
  const set = (p: Record<number, SeaKindRec>, f: Record<number, SeaKindRec> = {}) => { setSeaKinds(p, f); seaAmbientReset(); return lay(seaAmbientWindow); };
  const a = lay(was.seaAmbientWindow), b = set({});
  const all = (m: Map<number, string[]>) => [...m.values()].reduce((s, v) => s + v.length, 0);
  say(PLANTS.every((_, k) => eq(a.plants.get(k), b.plants.get(k))) && FISH.every((_, k) => eq(a.fish.get(k), b.fish.get(k))), `nothing changed: as committed to the byte (${all(b.plants)} plants and rocks of ${b.plants.size} kinds, ${all(b.fish)} fish of ${b.fish.size})`);
  const c0 = set({ 0: { many: 2 } }); void c0;
  const back = set({});
  say(PLANTS.every((_, k) => eq(b.plants.get(k), back.plants.get(k))) && FISH.every((_, k) => eq(b.fish.get(k), back.fish.get(k))), 'changed and put back: the same to the byte');
  for (let k = 0; k < PLANTS.length; k++) {
    const p = PLANTS[k], n0 = n(b.plants, k);
    if (!n0) { console.log(`     ${p.id}: none on this bed`); continue; }
    const res: string[] = [], others = (q: ReturnType<typeof lay>, what: string) => {
      // (a rock formation carries and hides plants: with one changed, plants may go or move with it, but no other rock does)
      const off = PLANTS.map((_, o) => o).filter((o) => o !== k && (!p.formation || PLANTS[o].formation) && !eq(b.plants.get(o), q.plants.get(o)));
      const fishOff = FISH.map((_, o) => o).filter((o) => !eq(b.fish.get(o), q.fish.get(o)));
      if (off.length || fishOff.length) { bad++; res.push(`${what} MOVED ${off.map((o) => PLANTS[o].id)} ${fishOff.map((o) => FISH[o].id)}`); }
    };
    const half = set({ [k]: { many: 0.5 } }), twice = set({ [k]: { many: 2 } }), big = set({ [k]: { size: 1.5 } }), red = set({ [k]: { colour: '#c040c0' } }), deep = set({ [k]: { depth: [p.depth[0], (p.depth[0] + p.depth[3]) / 2] } });
    for (const [q, w] of [[half, 'half'], [twice, 'twice'], [big, 'big'], [red, 'red'], [deep, 'deep']] as const) others(q, w);
    const inB = new Set(b.at.get(k)), inT = new Set(twice.at.get(k));
    const sub = (half.at.get(k) ?? []).every((s) => inB.has(s)), sup = [...inB].filter((s) => !inT.has(s)).length;
    const many = n0 > 60, h = n(half.plants, k) / n0, t = n(twice.plants, k) / n0;
    const ok = sub && sup === 0 && eq(red.at.get(k), b.at.get(k)) && (p.formation || eq(big.at.get(k), b.at.get(k))) && (!many || (Math.abs(h - 0.5) < 0.15 && t > (p.formation ? 1.2 : 1.7) && t < 2.3));
    say(ok && !res.length, `${p.id}: ${n0}; half ${h.toFixed(2)}${sub ? '' : ' NOT SOME OF THEM'}, twice ${t.toFixed(2)}${sup ? ` LOST ${sup}` : ''}, bigger ${n(big.plants, k)}, to half its depth ${n(deep.plants, k)} ${res.join('; ')}`);
  }
  for (let k = 0; k < FISH.length; k++) {
    const f = FISH[k], n0 = n(b.fish, k), res: string[] = [], got: number[] = [];
    if (!n0) { console.log(`     ${f.id}: none here`); continue; }
    for (const [r, w] of [[{ many: 0.5 }, 'half'], [{ many: 2 }, 'twice'], [{ size: 1.5 }, 'big'], [{ depth: [f.depth[0], f.depth[0] + (f.depth[1] - f.depth[0]) / 2] }, 'deep']] as [SeaKindRec, string][]) {
      const q = set({}, { [k]: r });
      got.push(n(q.fish, k));
      const off = PLANTS.map((_, o) => o).filter((o) => !eq(b.plants.get(o), q.plants.get(o))).map((o) => PLANTS[o].id), fo = FISH.map((_, o) => o).filter((o) => o !== k && !eq(b.fish.get(o), q.fish.get(o))).map((o) => FISH[o].id);
      if (off.length || fo.length) { bad++; res.push(`${w} MOVED ${off} ${fo}`); }
    }
    say(!res.length && got[2] === n0, `${f.id}: ${n0}; half ${got[0]}, twice ${got[1]}, bigger ${got[2]}, to half its depth ${got[3]} ${res.join('; ')}`);
  }
  console.log(bad ? `${bad} wrong` : 'all right');
  return !bad;
}
