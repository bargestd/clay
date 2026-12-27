// A panel's parts by where they are in it ("2.0.1": the third part's first part's second), changed without touching what
// was there before (src/game/kit/screens.ts says what a part is).
import type { Part } from '../../game/kit/screens';

const nums = (at: string): number[] => at.split('.').map(Number);
export const partAt = (ps: Part[], at: string): Part | undefined => { let l: Part[] | undefined = ps, p: Part | undefined; for (const i of nums(at)) { p = l?.[i]; l = p?.parts; } return p; };
/** the list `at` is in, changed by `f`, which is given its place in it */
function inList(ps: Part[], path: number[], f: (l: Part[], i: number) => Part[]): Part[] {
  if (path.length === 1) return f([...ps], path[0]);
  return ps.map((p, i) => (i === path[0] ? { ...p, parts: inList(p.parts ?? [], path.slice(1), f) } : p));
}
export const setPart = (ps: Part[], at: string, p: Part): Part[] => inList(ps, nums(at), (l, i) => { l[i] = p; return l; });
export const dropPart = (ps: Part[], at: string): Part[] => inList(ps, nums(at), (l, i) => { l.splice(i, 1); return l; });
export const putPart = (ps: Part[], at: string, p: Part): Part[] => inList(ps, nums(at), (l, i) => { l.splice(i, 0, p); return l; });
export const upOf = (at: string): string => at.split('.').slice(0, -1).join('.');
export const nextTo = (at: string, d: number): string => { const n = nums(at); n[n.length - 1] += d; return n.join('.'); };
export const isIn = (at: string, box: string): boolean => at === box || at.startsWith(`${box}.`);
/** where a new part goes with `at` picked: into it when it is a box, else after it, else at the end */
export function placeFor(ps: Part[], at: string): string {
  const p = at ? partAt(ps, at) : undefined;
  return p?.kind === 'box' ? `${at}.${p.parts?.length ?? 0}` : p ? nextTo(at, 1) : ps.length === 1 && ps[0].kind === 'box' ? `0.${ps[0].parts?.length ?? 0}` : String(ps.length);
}
/** a part carried to a place, and where it is after: not into itself */
export function movePart(ps: Part[], from: string, to: string): { parts: Part[]; at: string } | null {
  const p = partAt(ps, from);
  if (!p || isIn(to, from)) return null;
  const a = nums(from), b = nums(to), n = a.length - 1;
  // (it is taken out first: what came after it in its own list moves up one)
  if (b.length > n && a.slice(0, n).every((x, i) => x === b[i]) && b[n] > a[n]) b[n]--;
  const at = b.join('.');
  return at === from ? null : { parts: putPart(dropPart(ps, from), at, p), at };
}
