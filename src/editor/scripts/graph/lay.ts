// Where a graph's nodes stand until somebody moves them: a chain runs to the right, what hangs on a second way out goes under it, and what a node is
// given stands to its left, below the line of the chain. What was moved is kept in this browser, in the order the script is read.
import { insOf, KIND, outsOf, type SNode, type Sketch } from './kinds';

export type Places = Record<string, [number, number]>;
const GAP = 44, wide = (n: SNode): number => (n.type === 'code' ? 330 : n.type === 'if' ? 250 : KIND.get(n.type)!.call && outsOf(n).some((p) => p.t === 'run' && p.name !== 'then') ? 300 : n.type === 'keep' ? 236 : 212), tall = (n: SNode): number => 38 + 25 * Math.max(insOf(n).length, outsOf(n).length) + (n.type === 'code' ? 22 * Math.min(8, n.val.text.split('\n').length) : 0) + (n.doc ? 24 : 0);

/** every node, in the order its script is read; those on no event come last */
export function walk(g: Sketch): SNode[] {
  const by = new Map(g.nodes.map((n) => [n.id, n])), from = new Map(g.wires.map((w) => [`${w.from}.${w.out}`, w.to])), into = new Map(g.wires.map((w) => [`${w.to}.${w.inp}`, w.from])), out: SNode[] = [], seen = new Set<string>();
  const go = (id: string | undefined): void => { const n = id && by.get(id); if (!n || seen.has(n.id)) return; seen.add(n.id); out.push(n); for (const p of insOf(n)) if (p.t !== 'run') go(into.get(`${n.id}.${p.name}`)); for (const p of outsOf(n)) if (p.t === 'run') go(from.get(`${n.id}.${p.name}`)); };
  for (const n of g.nodes.filter((x) => x.type === 'event').sort((a, b) => a.on! - b.on! || (a.spot ?? 1e9) - (b.spot ?? 1e9))) go(n.id);
  for (const n of g.nodes) go(n.id);
  return out;
}
export function lay(g: Sketch): Places {
  const by = new Map(g.nodes.map((n) => [n.id, n])), from = new Map(g.wires.map((w) => [`${w.from}.${w.out}`, w.to])), into = new Map(g.wires.map((w) => [`${w.to}.${w.inp}`, w.from])), at: Places = {};
  const given = (n: SNode): SNode[] => insOf(n).flatMap((p) => { const f = p.t !== 'run' && by.get(into.get(`${n.id}.${p.name}`) ?? ''); return f && !outsOf(f).some((o) => o.t === 'run') && f.type !== 'end' && !at[f.id] ? [f] : []; });
  /** how much room what it is given takes, to its left */
  const deep = (n: SNode, k = 0): number => (k > 20 ? 0 : Math.max(0, ...given(n).map((f) => wide(f) + GAP + deep(f, k + 1))));
  /** what it is given, to its left; how far down that goes */
  const put = (n: SNode, x: number, y: number): number => { let d = y; for (const f of given(n)) { if (at[f.id]) continue; const l = x - wide(f) - GAP; at[f.id] = [l, d]; d = Math.max(d + tall(f) + 14, put(f, l, d)); } return d; };
  const chain = (id: string | undefined, x0: number, y: number): number => {
    const n = id ? by.get(id) : undefined; if (!n || at[n.id]) return y;
    const x = x0 + deep(n); at[n.id] = [x, y];
    const own = Math.max(y + tall(n), put(n, x, y + 84)) + 30; let low = own, first = true;
    for (const p of outsOf(n)) { const to = p.t === 'run' && from.get(`${n.id}.${p.name}`); if (!to) continue; low = Math.max(low, chain(to, x + wide(n) + GAP, first ? y : low)); first = false; }
    return low;
  };
  let y = 0;
  for (const n of walk(g)) if (!at[n.id]) { if (n.type !== 'event' && !outsOf(n).some((o) => o.t === 'run')) { at[n.id] = [0, y]; y += tall(n) + 30; } else y = chain(n.id, 0, y) + 40; }
  return at;
}
const key = (f: string): string => `clay.graph ${f}`;
export function keepPlaces(file: string, g: Sketch, at: Places): void { try { localStorage.setItem(key(file), JSON.stringify(walk(g).map((n) => [n.type, ...at[n.id].map(Math.round)]))); } catch { /* full: they are laid out again */ } }
export const dropPlaces = (file: string): void => { try { localStorage.removeItem(key(file)); } catch { /* none */ } };
/** as they were moved: where the script was changed by hand since, those before and after that */
export function places(file: string, g: Sketch): Places {
  const at = lay(g); let was: [string, number, number][] = []; try { was = JSON.parse(localStorage.getItem(key(file)) ?? '[]') as typeof was; } catch { /* none */ }
  const l = walk(g), d = was.length - l.length; let i = 0;
  for (; i < l.length && was[i]?.[0] === l[i].type; i++) at[l[i].id] = [was[i][1], was[i][2]];
  for (let j = l.length - 1; j > i && was[j + d]?.[0] === l[j].type && j + d >= i; j--) at[l[j].id] = [was[j + d][1], was[j + d][2]];
  return at;
}
