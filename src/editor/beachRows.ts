// The beach as the rows have it, handed to the game in one go: each module with rows of it (src/editor/modules/sand.tsx,
// shoreLines.tsx) says here what its rows are now, and a change in any of them lays the beach once, however many rows it
// touched (src/render/shore/beach.ts lays again only what differs).
import { useEditor } from '@sculptor/state/store';
import { beachNow, type BeachNow } from '../render/shore/beach';
import { beachOf, type BeachRec } from '../shore/lines';
import { host } from './host';

export const SAND_GROUP = 'g:sand';
const parts: (() => Partial<BeachNow>)[] = [];
export const beachPart = (f: () => Partial<BeachNow>): void => { parts.push(f); };
/** the beach's own weed and shells, kept on its row */
export const ownBeach = (): BeachRec => beachOf(useEditor.getState().entities[SAND_GROUP]?.data.beach as BeachRec | undefined);
/** one row looked at alone (src/editor/shoreInspect.ts): the rest of what is laid on the beach left out, for the while; null: all of it */
let solo: string | null = null;
export function setBeachSolo(id: string | null): void { if (id !== solo) { solo = id; layBeach(); } }
const alone = (b: BeachNow): BeachNow => {
  if (!solo) return b;
  const only = <T extends { id: string }>(l: T[]) => l.filter((r) => r.id === solo);
  return { ...b, patches: only(b.patches), wracks: only(b.wracks), tracks: only(b.tracks), splashes: only(b.splashes), beach: { ...b.beach, weed: 0, shells: 0 } };
};
let due = false;
export function layBeach(): void {
  if (due) return;
  due = true;
  queueMicrotask(() => {
    due = false;
    if (!useEditor.getState().entities[SAND_GROUP]) return;
    // (a module that is not loaded has nothing laid: a check run by itself)
    host().beach()?.set(alone(Object.assign(beachNow({}), { beach: ownBeach() }, ...parts.map((f) => f())) as BeachNow));
  });
}
