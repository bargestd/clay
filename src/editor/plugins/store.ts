// A project's plugins in the editor (docs/research/studio D10): which there are, what each asks for and was allowed, which run, what went
// wrong; and their files as they are written here. Started when the project opens, and again when one is another than it was.
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { fault } from '../../core/faults';
import { at, covers, dropPart, listPlugins, readAllowed, readManifest, readPart, writePart, type Allowed, type AllowedList, type PluginFile } from '../../plugin/files';
import { Running, type Bad } from '../../plugin/run';
import { Newer } from '../../script/files';
import { dockIds } from '@sculptor/ui/dockTabs';
import { useDock } from '../frame/dock';
import { useFrame } from '../frame/prefs';

export type State = 'runs' | 'off' | 'asks' | 'wrong' | 'stopped';
export interface Entry { id: string; file: PluginFile | null; state: State; bad: Bad[] }
interface Text { text: string; saved: string; v: string; newer?: boolean }
export const PARTS = ['main.js', 'plugin.json'] as const;
export type Part = (typeof PARTS)[number];
export const usePlugins = create<{ list: Entry[]; allowed: AllowedList; read: boolean; open: boolean; id: string; part: Part; texts: Record<string, Text>; busy: boolean; note: string }>(() =>
  ({ list: [], allowed: {}, read: false, open: false, id: '', part: 'main.js', texts: {}, busy: false, note: '' }));
const get = usePlugins.getState, set = usePlugins.setState, told = (e: unknown): string => (e instanceof Error ? e.message : String(e)), say = (note: string): void => set({ note });
export const dirtyText = (t: Text | undefined): boolean => !!t && t.text !== t.saved;
export const dirtyPlugins = (): boolean => Object.values(get().texts).some(dirtyText);
addEventListener('beforeunload', (e) => { if (dirtyPlugins()) e.preventDefault(); });

// ---- running
/** the dock told which tabs there are: once for all that came and went */
export const renewTabs = (): void => useDock.getState().install(dockIds(useFrame.getState().list));
const running = new Map<string, { of: string; p: Running | null; bad: Bad[]; state: State }>();
const show = (id: string): void => { const r = running.get(id); if (r) set((s) => ({ list: s.list.map((e) => (e.id === id ? { ...e, state: r.state, bad: r.bad } : e)) })); };
async function start(id: string, of: string, file: PluginFile, a: Allowed, code: string): Promise<void> {
  const r = { of, p: null as Running | null, bad: [] as Bad[], state: 'runs' as State };
  running.set(id, r);
  // (what a plugin can reach stands on the whole editor, and the editor's menus on this file: fetched when one first starts)
  const { calls } = await import('./host');
  const p = r.p = new Running(file, !!a.trusted, false, calls, (b, over) => {
    if (running.get(id) !== r) return;
    r.bad = [...r.bad.filter((x) => x.text !== b.text), b].slice(-20);
    if (over) r.state = 'stopped';
    fault(`the plugin ${file.name}`, new Error(b.text));
    useEditor.getState().setStatus(`${file.name}: ${b.text}`);
    show(id);
    if (over) renewTabs();
  });
  let ok = true;
  if (a.trusted) {
    try {
      const m = await import(/* @vite-ignore */ `${at(`${id}/main.js`)}?n=${Date.now()}`) as { default?: unknown };
      if (typeof m.default !== 'function') throw new Error('nothing to run in it: it needs “export default (clay) => { … }”');
      await p.startHere(m.default as (clay: never) => unknown);
    } catch (e) { r.bad = [...r.bad, { text: told(e) }]; ok = false; }
  } else ok = await p.startShut(code);
  if (!ok && !p.over) { p.stop(); r.state = 'stopped'; }
}
let turn = Promise.resolve();
/** the plugins as they are on the disk now: what is new or another starts, what is gone or not allowed stops, the rest goes on */
export const sync = (): Promise<void> => (turn = turn.then(look).catch((e: unknown) => say(told(e))));
async function look(): Promise<void> {
  const ids = await listPlugins(), allowed = ids.length ? await readAllowed() : { list: {} as AllowedList };
  const list = await Promise.all(ids.map(async (id): Promise<Entry> => {
    const [json, code] = await Promise.all([readPart(`${id}/plugin.json`), readPart(`${id}/main.js`)]), a = allowed.list[id], old = running.get(id);
    let file: PluginFile | null = null, state: State = 'off', bad: Bad[] = [];
    try {
      file = readManifest(json?.text ?? '', id);
      if (!code) throw new Error('it has no main.js');
      state = !a?.on ? (a ? 'off' : 'asks') : covers(a, file) ? 'runs' : 'asks';
    } catch (e) { state = 'wrong'; bad = [{ text: told(e) }]; }
    const of = state === 'runs' ? JSON.stringify([json!.v, code!.v, a.trusted]) : '';
    if (old && old.of !== of) { running.delete(id); old.p?.stop(); }
    if (of && running.get(id)?.of !== of) await start(id, of, file!, a, code!.text);
    const now = running.get(id);
    return { id, file, state: now?.state ?? state, bad: now?.bad ?? bad };
  }));
  for (const [id, r] of running) if (!ids.includes(id)) { running.delete(id); r.p?.stop(); }
  set({ list, allowed: allowed.list, read: true });
  renewTabs();
}
export function again(id: string): void { const r = running.get(id); running.delete(id); r?.p?.stop(); void sync(); }

/** what an admin or an owner says of one: written over what is there now, so that two saying things of two plugins both hold */
async function rule(f: (l: AllowedList) => void): Promise<void> {
  for (let n = 0; ; n++) {
    const { list, v } = await readAllowed();
    f(list);
    try { await writePart('allowed.json', `${JSON.stringify(list, null, 2)}\n`, v); break; } catch (e) { if (!(e instanceof Newer) || n > 3) throw e; }
  }
  await sync();
}
const doing = async (f: () => Promise<void>): Promise<void> => { set({ busy: true, note: '' }); try { await f(); } catch (e) { say(told(e)); } set({ busy: false }); };
export const allow = (file: PluginFile, trusted = false): Promise<void> => doing(() => rule((l) => { l[file.id] = { on: true, ...(trusted ? { trusted } : {}), may: file.permissions, network: file.network }; }));
export const switchOff = (id: string): Promise<void> => doing(() => rule((l) => { l[id] = { ...(l[id] ?? { may: [], network: [] }), on: false }; }));

// ---- their files, written here
export async function openPart(id: string, part: Part = 'main.js'): Promise<void> {
  set({ id, part, note: '' });
  if (id && !get().texts[`${id}/${part}`]) await reread(`${id}/${part}`);
}
async function reread(f: string): Promise<void> {
  const t = await readPart(f).catch((e: unknown) => { say(told(e)); return null; });
  set((s) => { const { [f]: _, ...texts } = s.texts; return { texts: t ? { ...texts, [f]: { text: t.text, saved: t.text, v: t.v } } : texts }; });
}
export const type = (f: string, text: string): void => set((s) => ({ texts: { ...s.texts, [f]: { ...s.texts[f], text } } }));
export const save = (f = `${get().id}/${get().part}`): Promise<void> => doing(async () => {
  const t = get().texts[f];
  if (!dirtyText(t)) return;
  try {
    const v = await writePart(f, t.text, t.v);
    set((s) => ({ texts: { ...s.texts, [f]: { text: s.texts[f].text, saved: t.text, v } } }));
  } catch (e) { if (!(e instanceof Newer)) throw e; set((s) => ({ texts: { ...s.texts, [f]: { ...s.texts[f], newer: true } } })); return; }
  await sync();
});
export async function settle(f: string, keep: 'mine' | 'theirs'): Promise<void> {
  if (keep === 'theirs') { await reread(f); return; }
  const now = await readPart(f).catch(() => null);
  set((s) => ({ texts: { ...s.texts, [f]: { ...s.texts[f], v: now?.v ?? '', newer: false } } }));
  await save(f);
}
/** one put in the project, or in the place of the one of its name. `mine`: written here, so what it asks for is allowed at once */
export const put = (id: string, parts: Record<Part, string>, mine = false): Promise<void> => doing(async () => {
  const file = readManifest(parts['plugin.json'], id);
  for (const p of PARTS) { const was = await readPart(`${id}/${p}`); if (was && mine) throw new Error(`there is a plugin called ${id}`); await writePart(`${id}/${p}`, parts[p], was?.v ?? ''); }
  if (mine) await rule((l) => { l[id] = { on: true, may: file.permissions, network: file.network }; }); else await sync();
  for (const p of PARTS) await reread(`${id}/${p}`);
  await openPart(id);
});
export const drop = (id: string): Promise<void> => doing(async () => {
  for (const p of PARTS) { const t = await readPart(`${id}/${p}`); if (t) await dropPart(`${id}/${p}`, t.v); }
  await rule((l) => { delete l[id]; });
  set((s) => ({ id: '', texts: Object.fromEntries(Object.entries(s.texts).filter(([k]) => !k.startsWith(`${id}/`))) }));
});
/** files of plugins changed on the disk, by this page or another */
export async function pluginsChanged(paths: string[]): Promise<void> {
  for (const f of paths) {
    const t = get().texts[f];
    if (!t || (await readPart(f).catch(() => null))?.v === get().texts[f]?.v) continue;
    if (dirtyText(t)) set((s) => ({ texts: { ...s.texts, [f]: { ...t, newer: true } } })); else await reread(f);
  }
  await sync();
}
