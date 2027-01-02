// Scripts on what is no placed model (src/script/run.ts): on the game itself, on anything picked, on each of a kind. All are kept on one row at
// the top of the list, "Game" (`data.hooks`, by the rows' ids), so that no other module has to know of them, a step back brings them back, and
// what has none costs nothing; saved as world.json `hooks`, with a word of what each is on for a game that does not know it by its id.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import type { Hook } from '../../data/worldEdits';
import type { On } from '../../script/files';
import { entity, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { setDataStep, setData } from '../ui/props';

export const GAME = 'game';
type Hooks = Record<string, Hook>;
/** the groups whose things are a kind to scripts (src/script/kinds.ts) */
export const KIND_OF: Readonly<Record<string, string>> = { lights: 'light', 'g:sounds': 'sound', 'g:fx': 'effect', 'g:texts': 'text', 'g:triggers': 'area' };
/** what a kind is called, as its rows are */
const CALLED: Readonly<Record<string, string>> = { light: 'light', sound: 'sound', fx: 'effect', text: 'text', trigger: 'area' };
const row = (): EntityBase | undefined => useEditor.getState().entities[GAME];
export const hooksNow = (): Hooks => (row()?.data.hooks as Hooks | undefined) ?? (host().worldEdits.data.hooks as Hooks | undefined) ?? {};

/** what is put down with the scripts on a thing */
function about(id: string): Omit<Hook, 'on'> {
  const e = useEditor.getState().entities[id]; if (!e || id === GAME) return {};
  const ring = e.data.ring as [number, number][] | undefined, w = worldOf(e), at = ring?.length ? ring[0] : [w.x, -w.z];
  return { name: e.name, kind: CALLED[e.kind] ?? e.kind, at: [+at[0].toFixed(2), +at[1].toFixed(2)] };
}
export function putHook(key: string, on: On[], label: string, live = false, name?: string): void {
  const { [key]: was, ...rest } = hooksNow(), next = on.length ? { ...rest, [key]: { ...was, ...(key.startsWith('every ') ? name && { name } : about(key)), on } } : rest;
  if (live) setData(GAME, 'hooks', next); else setDataStep(GAME, 'hooks', Object.keys(next).length ? next : undefined, label);
}
/** every script of them changed the same way: one that has another name now */
export function renameHooks(was: string, now: string): void {
  // (and the sky, the clouds and the weather it has, with what is set for them: src/systems/door.ts)
  const mine = (v: unknown): unknown => (typeof v === 'string' && v.startsWith(`${was}:`) ? now + v.slice(was.length) : v);
  for (const row of ['sky', 'clouds', 'weather']) {
    const c = useEditor.getState().entities[row]?.data;
    if (c && Object.entries(c).some(([k, v]) => mine(k) !== k || mine(v) !== v)) useEditor.getState().updateEntity(row, { data: Object.fromEntries(Object.entries(c).map(([k, v]) => [mine(k) as string, mine(v)])) });
  }
  const all = hooksNow(); if (!Object.values(all).some((h) => h.on.some((o) => o.file === was))) return;
  setData(GAME, 'hooks', Object.fromEntries(Object.entries(all).map(([k, h]) => [k, { ...h, on: h.on.map((o) => (o.file === was ? { ...o, file: now } : o)) }])));
}
export const hookName = (key: string, h: Hook): string => (key === GAME ? 'The whole game' : key.startsWith('every ') ? `Every ${h.name ?? key.slice(6).replace(/^asset:/, '')}` : useEditor.getState().entities[key]?.name ?? h.name ?? key);

/** those that were put down in the editor are in these lists of the world: one that is in none of them any more was deleted */
const LISTS = [['snd:', 'sounds'], ['fx:', 'fx'], ['txt:', 'texts']] as const;
function gone(key: string): boolean {
  const s = useEditor.getState().entities; if (s[key]) return false;
  const l = LISTS.find(([p]) => key.startsWith(p));
  if (l) return !(host().worldEdits.data[l[1]] as readonly { id: string }[] | undefined)?.some((x) => l[0] + x.id === key);
  return key.startsWith('lgt:') ? !host().lights.book.get(key.slice(4)) : key.startsWith('trigger');
}
export function gameModule(): AccraModule {
  const seed = (): EntityBase[] => { const h = host().worldEdits.data.hooks; return [entity({ id: GAME, name: 'Game', kind: 'sky', data: { undeletable: true, icon: 'fr.play', ...(h && { hooks: structuredClone(Object.fromEntries(Object.entries(h).filter(([k]) => !k.includes('~')))) }) } })]; };
  return {
    id: GAME, title: 'Game', kind: 'sky', seed, rows: seed,
    // (its own pane, or it would have the sky's; what is in it is the scripts': ./panel.tsx)
    panel: () => [],
    apply() { /* what runs takes it: src/editor/scripts/play.ts */ }, removed() { /* undeletable */ },
    save() {
      const now = hooksNow(), had = host().worldEdits.data.hooks ?? {};
      // (those on a prefab's pieces are the prefab's: src/prefab)
      for (const k of Object.keys(had)) if (!k.includes('~') && (!now[k] || gone(k))) host().worldEdits.put('hooks', k, undefined);
      for (const [k, h] of Object.entries(now)) if (!k.includes('~') && !gone(k)) host().worldEdits.put('hooks', k, k === GAME || k.startsWith('every ') ? h : { ...h, ...about(k) });
    },
  };
}
