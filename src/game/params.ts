// The live values on the page (the catalogue: src/game/graph/params.ts): each system binds its own key to a getter and
// a setter where it lives (bindParam), and from then on a graph (param.set in the game worker, sent here: game.ts),
// the editor's Graphs tab (a value edited on a node) and the console (window.__accra.params) all read and set it the
// same way. A key not bound yet (its system is off on this preset, or not made yet) keeps the last value set and is
// handed to the system when it binds.
//
// Cost: nothing a frame. getParam is a map lookup and a getter; setParam a clamp, the setter (a field or a uniform) and
// the listeners, which only the editor and the game worker's mirror have.
import { PARAMS, PARAM_BY_KEY, clampParam, type ParamDef } from './graph/params';
import { onWind, setWind, wind } from '../core/wind';

interface Bound { get(): number; set(v: number): void }

const bound = new Map<string, Bound>();
/** a value set before its system bound it */
const waiting = new Map<string, number>();
const listeners = new Set<(key: string, v: number) => void>();
let version = 0;

/** a system's value under its key: `get` reads it, `set` writes it (a field or a uniform; already kept to the range).
 *  Returns the way to unbind (the system gone) */
export function bindParam(key: string, get: () => number, set: (v: number) => void): () => void {
  const d = PARAM_BY_KEY.get(key);
  if (!d) { console.warn(`bindParam: "${key}" is not in the catalogue (src/game/graph/params.ts)`); return () => {}; }
  const b = { get, set };
  bound.set(key, b);
  const w = waiting.get(key);
  if (w !== undefined) { waiting.delete(key); set(clampParam(d, w)); }
  changed(key, get());
  return () => { if (bound.get(key) === b) bound.delete(key); };
}

/** whether a system has bound the key (the editor greys out one that is not here) */
export function isBound(key: string): boolean { return bound.has(key); }

export function getParam(key: string): number {
  const b = bound.get(key);
  if (b) return b.get();
  return waiting.get(key) ?? PARAM_BY_KEY.get(key)?.def ?? 0;
}

let byHand: ((key: string, was: number, now: number) => void) | null = null;
/** told of a value a person sets while playing (src/game/kit: what was changed, to be kept) */
export function onByHand(f: typeof byHand): void { byHand = f; }

/** sets it, kept to its range; false for a key not in the catalogue. `by`: the game itself (a graph, a saved game), or a person */
export function setParam(key: string, v: number, by: 'hand' | 'game' = 'hand'): boolean {
  const d = PARAM_BY_KEY.get(key);
  if (!d) return false;
  const x = clampParam(d, v);
  const b = bound.get(key);
  if (by === 'hand') byHand?.(key, getParam(key), x);
  if (b) { if (b.get() === x) return true; b.set(x); } else { if (waiting.get(key) === x) return true; waiting.set(key, x); }
  changed(key, x);
  return true;
}

/** a bound value was changed where it lives: whoever shows it is told */
export function touchParam(key: string): void { changed(key, getParam(key)); }

function changed(key: string, v: number): void {
  version++;
  for (const f of listeners) f(key, v);
}

/** told of every change (the editor, the game worker's mirror); returns the unsubscribe */
export function onParam(f: (key: string, v: number) => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

/** steps on every change (React's useSyncExternalStore) */
export function paramVersion(): number { return version; }

/** every value now, by key (sent to the game worker for its graphs' param.get) */
export function paramValues(): Record<string, number> {
  const o: Record<string, number> = {};
  for (const p of PARAMS) o[p.key] = getParam(p.key);
  return o;
}

export function paramDefs(): readonly ParamDef[] { return PARAMS; }

// ---- the ones that live in shared state rather than in a system made at load
// (the one wind, src/core/wind.ts: setWind tells its own listeners, which tell these)
bindParam('wind.speed', () => wind.speed, (v) => setWind({ speed: v }));
bindParam('wind.from', () => wind.from, (v) => setWind({ from: v }));
bindParam('wind.gust', () => wind.gust, (v) => setWind({ gust: v }));
// (the wind set elsewhere: the weather, the editor's Weather row, Adam's window)
onWind((w) => { changed('wind.speed', w.speed); changed('wind.from', w.from); changed('wind.gust', w.gust); });
