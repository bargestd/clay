// A block's name and lock, kept with its edits in public/edits/world.json (`blocks["ci,cj"].label`, `.locked`). A
// block without a name of its own goes by the nearest town, suburb or neighbourhood. A locked block cannot be isolated,
// so nothing in it can be picked or changed until it is unlocked. Changes count as unsaved edits; Save writes them.
import { useEditor } from '@sculptor/state/store';
import { host } from './host';
import { useTools } from './tools';

const parse = (k: string): [number, number] => { const [a, b] = k.split(',').map(Number); return [a, b]; };

/** the nearest town, suburb or neighbourhood to a block's middle, within 2 km ('' when none) */
const placeCache = new Map<string, string>();
export function blockPlace(key: string): string {
  let p = placeCache.get(key);
  if (p !== undefined) return p;
  const h = host(), [ci, cj] = parse(key), [x, y] = h.frame.chunkCentre(ci, cj);
  let best = '', bd = 2000 * 2000;
  for (const pl of h.places) {
    if (pl.t > 1) continue;
    const d = (pl.x - x) ** 2 + (pl.y - y) ** 2;
    if (d < bd) { bd = d; best = pl.n; }
  }
  placeCache.set(key, best);
  return best;
}

export const blockOwnLabel = (key: string): string => host().worldEdits.data.blocks[key]?.label ?? '';
/** what a block is called: its own name, else the place it is in */
export const blockLabel = (key: string): string => blockOwnLabel(key) || blockPlace(key);
export const isLocked = (key: string): boolean => host().worldEdits.data.blocks[key]?.locked === true;

/** name or lock a block (an empty name gives it back the place's) */
export function setBlockMeta(key: string, patch: { label?: string; locked?: boolean }): void {
  const all = host().worldEdits.data.blocks;
  const b = { ...(all[key] ?? {}) };
  if (patch.label !== undefined) { const l = patch.label.trim(); if (l) b.label = l; else delete b.label; }
  if (patch.locked !== undefined) { if (patch.locked) b.locked = true; else delete b.locked; }
  if (Object.keys(b).length) all[key] = b; else delete all[key];
  useEditor.setState((s) => ({ dirty: s.dirty + 1 }));
  useTools.getState().set({ blocksVersion: useTools.getState().blocksVersion + 1 });
  // a locked block leaves isolation
  if (patch.locked) {
    const s = useEditor.getState();
    if (s.isolated.includes(key)) s.isolate(s.isolated.filter((k) => k !== key));
  }
}

/** the blocks that have a name or a lock of their own */
export function namedOrLocked(): string[] {
  const all = host().worldEdits.data.blocks;
  return Object.keys(all).filter((k) => all[k].label || all[k].locked);
}
