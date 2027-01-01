// What is shown while blocks are isolated where the things of a world are drawn from its lists (a project: src/editor/blank): only what stands
// in them. Nothing of it is saved, and a thing's own eye is left as it is (so this is not `shown`, which a Save reads).
import type { WorldEditsData } from '../data/worldEdits';
import { blockAt } from './modules/blocks';

let only: ReadonlySet<string> | null = null;
const told = new Set<() => void>();
/** told when other blocks are shown: what draws from a list reads it again */
export const onSight = (f: () => void): void => { told.add(f); };
export function seeOnly(keys: string[] | null): void {
  if (!only && !keys) return;
  only = keys && new Set(keys);
  for (const f of told) f();
}
/** whether what stands here (m east, m north) is shown */
export function inSight(x: number, y: number): boolean { if (!only) return true; const k = blockAt(x, y); return k !== null && only.has(k); }

/** the world as its drawers read it: with what stands outside left out. Written to, it is the world itself */
export function sightOf(d: WorldEditsData): WorldEditsData {
  const on = only;
  if (!on) return d;
  const near = (l: unknown) => (l as { x: number; y: number }[] | undefined)?.filter((p) => inSight(p.x, p.y));
  return new Proxy(d, { get: (o, k) => (k === 'cars' || k === 'people' ? near(Reflect.get(o, k)) : k === 'blocks' ? Object.fromEntries(Object.entries(o.blocks).filter(([b]) => on.has(b))) : Reflect.get(o, k)) });
}
