// What differs between two copies of an edit file (world.json, city-edits.json), as a list, and that list laid over a third
// copy: how a Save goes onto a file somebody else has saved since (src/data/editFile.ts), and how work that was never saved
// comes back (src/data/kept.ts). No imports: the checks run it in Node (tools/editor/changescheck.mjs).
//
// A change is one part of the file: at most three steps in ("blocks", "43,9", "kerbs"), a thing of a list by its own id
// ("bridges", id=city-12), never by its place in the list, which moves. Two sets of changes clash only where they give one
// part different values.

/** a step in: an object's key, or the thing of a list whose `by` is `id` */
export type Step = string | { by: string; id: string | number };
export interface Change {
  path: Step[];
  /** what was there (absent: nothing) and what is there now (absent: taken out) */
  was?: unknown;
  now?: unknown;
  /** a thing new to a list: what it comes after (absent: the first) */
  after?: string | number;
}

type Obj = Record<string, unknown>;
/** how far in a change is told apart: a setting of a row and a part of a block are three steps in; anything else is a thing
 *  as a whole (a landmark moved one way by one and another way by another must not end up with one's x and the other's y) */
const DEEP: Record<string, number> = { settings: 3, blocks: 3, paths: 3 };
const deep = (path: Step[]): number => (path.length ? DEEP[path[0] as string] ?? 2 : 1);
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** the same to JSON: keys in any order, a key that is undefined not there */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return typeof a === 'number' && typeof b === 'number' && Number.isNaN(a) && Number.isNaN(b);
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const q = b as unknown[];
    if (a.length !== q.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i] ?? null, q[i] ?? null)) return false;
    return true;
  }
  const p = a as Obj, q = b as Obj;
  let n = 0;
  for (const k in p) { if (p[k] === undefined) continue; n++; if (!same(p[k], q[k])) return false; }
  for (const k in q) if (q[k] !== undefined) n--;
  return n === 0;
}

/** what tells the things of these lists apart: every one has it and no two in a list share it (null: nothing does) */
function keyOf(...lists: unknown[][]): string | null {
  for (const by of ['id', 'way', 'node']) {
    if (lists.every((l) => {
      const seen = new Set<unknown>();
      return l.every((x) => isObj(x) && (typeof x[by] === 'string' || typeof x[by] === 'number') && !seen.has(x[by]) && !!seen.add(x[by]));
    })) return by;
  }
  return null;
}
const ids = (l: unknown[], by: string) => l.map((x) => (x as Obj)[by] as string | number);

/** what `mine` has that `base` has not, as changes */
export function changesOf(base: unknown, mine: unknown): Change[] {
  const out: Change[] = [];
  const walk = (a: unknown, b: unknown, path: Step[]): void => {
    if (same(a, b)) return;
    if (path.length < deep(path)) {
      if (isObj(a) && isObj(b)) {
        for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[k], b[k], [...path, k]);
        return;
      }
      if (Array.isArray(a) && Array.isArray(b)) {
        const by = keyOf(a, b);
        if (by) {
          const ia = ids(a, by), ib = ids(b, by), had = new Map(ia.map((id, i) => [id, i])), has = new Set(ib);
          // (put in another order: the list as a whole)
          const stay = ib.filter((id) => had.has(id));
          if (stay.every((id, i) => i === 0 || had.get(id)! > had.get(stay[i - 1])!)) {
            ia.forEach((id, i) => { if (!has.has(id)) out.push({ path: [...path, { by, id }], was: a[i] }); });
            ib.forEach((id, i) => {
              const at = had.get(id);
              if (at === undefined) out.push({ path: [...path, { by, id }], now: b[i], ...(i ? { after: ib[i - 1] } : {}) });
              else if (!same(a[at], b[i])) out.push({ path: [...path, { by, id }], was: a[at], now: b[i] });
            });
            return;
          }
        }
      }
    }
    out.push({ path, ...(a === undefined ? {} : { was: a }), ...(b === undefined ? {} : { now: b }) });
  };
  walk(base, mine, []);
  return out;
}

/** a part's value in a copy (undefined: not there) */
export function partOf(data: unknown, path: readonly Step[]): unknown {
  let v = data;
  for (const s of path) {
    if (typeof s === 'string') v = isObj(v) ? v[s] : undefined;
    else v = Array.isArray(v) ? v.find((x) => isObj(x) && x[s.by] === s.id) : undefined;
  }
  return v;
}

/** the changes that `theirs` has changed too, to something else. (What a change sits in was there when it was made, or the
 *  change would be that whole thing: gone from `theirs`, it was taken out there, and that is a clash too) */
export const clashesOf = (changes: readonly Change[], theirs: unknown): Change[] =>
  changes.filter((c) => {
    const t = partOf(theirs, c.path);
    if (same(t, c.now)) return false;
    return !same(t, c.was) || (c.path.length > 1 && partOf(theirs, c.path.slice(0, -1)) === undefined);
  });

/** a copy of `theirs` with the changes laid over it (every one: those of a clash not wanted are left out by the caller).
 *  What no change touches is shared with `theirs`, not copied */
export function layOver(changes: readonly Change[], theirs: unknown): unknown {
  let root = theirs;
  const own = new Set<unknown>();
  const mine = <T extends object>(v: T): T => { if (own.has(v)) return v; const c = (Array.isArray(v) ? [...v] : { ...v }) as T; own.add(c); return c; };
  for (const c of changes) {
    if (!c.path.length) { root = c.now; continue; }
    root = mine((isObj(root) || Array.isArray(root) ? root : {}) as object);
    let at = root as Obj | unknown[];
    for (let i = 0; i < c.path.length; i++) {
      const s = c.path[i], last = i === c.path.length - 1, next = c.path[i + 1];
      const empty = () => (typeof next === 'object' ? [] : {});
      if (typeof s === 'string') {
        const o = at as Obj;
        if (last) { if (c.now === undefined) delete o[s]; else o[s] = c.now; break; }
        const v = o[s];
        // (taking a part out of what is gone: nothing to do)
        if (v === undefined && c.now === undefined) break;
        at = o[s] = mine((typeof v === 'object' && v !== null ? v : empty()) as object) as Obj;
      } else {
        const l = at as unknown[], k = l.findIndex((x) => isObj(x) && x[s.by] === s.id);
        if (last) {
          if (c.now === undefined) { if (k >= 0) l.splice(k, 1); }
          else if (k >= 0) l[k] = c.now;
          else {
            const p = c.after === undefined ? -1 : l.findIndex((x) => isObj(x) && x[s.by] === c.after);
            if (c.after === undefined) l.unshift(c.now); else if (p >= 0) l.splice(p + 1, 0, c.now); else l.push(c.now);
          }
          break;
        }
        if (k < 0) break;
        at = l[k] = mine(l[k] as object) as Obj;
      }
    }
  }
  return root;
}

const NAMES: Record<string, string> = {
  settings: 'Settings', blocks: 'Block', landmarks: 'Landmark', roads: 'Road', bridges: 'Bridge', drains: 'Drain', hedges: 'Hedge', sculpt: 'Sculpted ground',
  paint: 'Painted ground', grass: 'All grass', grassPatches: 'Grass area', assets: 'Placed asset', assetFiles: 'Imported model', powerLines: 'Power line',
  waterFeatures: 'Water feature', vegAreas: 'Planted area', heads: 'Traffic light', boards: 'Junction board', bins: 'Bin', stands: 'Selling point', fuel: 'Fuel station',
  layers: 'Groups in the list', fx: 'Effect', sounds: 'Sound', poles: 'Street light', signs: 'Road sign', flags: 'Flag', lights: 'Light', triggers: 'Trigger area',
  structures: 'Structure', areas: 'Named area', surfaces: 'Road surface', nodes: 'Road nodes', signals: 'Signals', water: 'Water body', cityWater: 'City water',
};
/** a change in words: what it is, which one, what was done */
export function sayChange(c: Change): { what: string; which: string; did: 'added' | 'deleted' | 'changed' } {
  const [top, ...rest] = c.path;
  const v = (isObj(c.now) ? c.now : isObj(c.was) ? c.was : {}) as Obj;
  const word = String(top ?? 'Everything'), named = typeof v.name === 'string' && v.name ? v.name : '';
  const plain = word.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return {
    what: NAMES[word] ?? plain[0].toUpperCase() + plain.slice(1),
    which: named || rest.map((s) => (typeof s === 'string' ? s : String(s.id))).join(' · '),
    did: c.now === undefined ? 'deleted' : c.was === undefined ? 'added' : 'changed',
  };
}
