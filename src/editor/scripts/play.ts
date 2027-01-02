// Play in a project of one's own: its scripts run where the editor stands (src/script/run.ts), and what they do is drawn by the game's
// own code (src/render/placedAssets.ts, src/render/lights). And the scripts themselves as the editor has them: which there are, what is
// written and not saved, what went wrong. Nothing here costs anything while nothing plays.
import { cameraPlaces } from '../../camera/places';
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { fault } from '../../core/faults';
import type { AssetPlace } from '../../data/worldEdits';
import { buildScript, dropScript, forgetScript, isBuilt, listAll, Newer, placeOf, readScript, wasmOf, writeScript } from '../../script/files';
import { heardIn, playerIn } from '../../script/city';
import { stageOn } from '../../script/stage';
import { getParam } from '../../game/params';
import { nameOfAsset } from '../../render/placedAssets';
import { onFrame } from '../frame';
import { host } from '../host';
import { isAsset, recOf } from '../modules/placedAssets';
import { isTrigger, recOf as areaOf } from '../modules/triggers';
import type { TriggerRec } from '../../game/kit/areas';
import { changedWith } from './guard';
import { hooksNow } from './hooks';
import { askUnsaved, broughtBack, calledNow, inHand, show, shut, useViews } from './views';
import { ready, Watched } from './watched';

interface Text { text: string; saved: string; v: string; newer?: boolean }
export interface Bad { file: string; on: string; text: string; line?: number; /** the compiler's advice: it runs */ soft?: boolean }
export interface Said { file: string; line: number; text: string; kind: 'log' | 'warn' | 'error'; times: number }
export const useScripts = create<{ /** what scripts wrote with console.log since Play, the last 300 */ said: Said[]; /** goes up when the console is cleared */ cleared: number; /** the script that is being built (Rust, Zig, C++) */ building: string; /** a line to show */ to: { path: string; line: number } | null;  /** goes up as one is opened */ opened: number; files: string[]; /** those they can be in */ folders: string[]; read: boolean; texts: Record<string, Text>; bad: Bad[]; playing: boolean; running: number; open: boolean; file: string; block: string; busy: boolean; note: string; /** goes up when a script's text did */ n: number }>(() =>
  ({ said: [], cleared: 0, building: '', to: null, opened: 0, files: [], folders: [], read: false, texts: {}, bad: [], playing: false, running: 0, open: false, file: '', block: '', busy: false, note: '', n: 0 }));
const get = useScripts.getState, set = useScripts.setState, say = (t: string): void => set({ note: t }), told = (e: unknown): string => (e instanceof Error ? e.message : String(e));
export const dirtyScripts = (): boolean => Object.values(get().texts).some((t) => t.text !== t.saved);
askUnsaved((f) => { const t = get().texts[f]; return !!t && t.text !== t.saved; });
addEventListener('beforeunload', (e) => { if (dirtyScripts()) e.preventDefault(); });

export async function refresh(): Promise<void> {
  try { const { files, folders } = await listAll(); set({ files, folders, read: true }); broughtBack(files); set({ file: inHand() }); } catch (e) { say(told(e)); }
}
export const listScriptsOnce = async (): Promise<void> => { if (!get().read) await refresh(); };
export async function openFile(file: string): Promise<void> {
  show(file); set((s) => ({ file, note: '', opened: s.opened + 1 }));
  if (file && !get().texts[file]) await reread(file);
}
export async function reread(file: string): Promise<void> {
  try { const { text, v } = await readScript(file); set((s) => ({ texts: { ...s.texts, [file]: { text, saved: text, v } } })); } catch (e) { say(told(e)); }
}
export const type = (file: string, text: string): void => set((s) => ({ texts: { ...s.texts, [file]: { ...s.texts[file], text } } }));
/** every script is held, not only the one shown: a name is found, and changed, in all of them */
export const readAll = async (): Promise<void> => { await Promise.all(get().files.filter((f) => !get().texts[f]).map(reread)); };
/** a script is another than it was: whatever runs it takes the new one */
export function fresh(file: string, clean = true): void {
  // (and those that take it in)
  const all = changedWith(file); for (const f of all) forgetScript(f);
  set((s) => ({ n: s.n + 1, bad: clean ? s.bad.filter((b) => !all.includes(b.file)) : s.bad }));
  void run?.sync().then(count);
  if (all.some((f) => f.endsWith('.js'))) for (const d of Object.values(host().doors?.() ?? {})) void d.again();
}
/** being saved from here */
let writing: { file: string; text: string } | null = null;
/** changed by somebody else, or by another program */
export async function scriptChanged(file: string): Promise<void> {
  if (file.endsWith('.wasm')) { for (const f of get().files) if (isBuilt(f) && wasmOf(f) === file && get().building !== f) fresh(f, false); return; }
  // (this page's own Save, told back: known by what is in it, so that somebody else's a moment later is not taken for it. It may be told
  // before the save is answered, and another save may be made while it is read)
  let was: Text | undefined, r: { text: string; v: string } | null;
  do { was = get().texts[file]; r = was ? await readScript(file).catch(() => null) : null; } while (was && get().texts[file]?.v !== was.v);
  const t = get().texts[file];
  if (t && r && (r.v === t.v || (writing?.file === file && writing.text === r.text))) return;
  if (t) { if (t.text === t.saved) await reread(file); else set((s) => ({ texts: { ...s.texts, [file]: { ...t, newer: true } } })); }
  if (isBuilt(file)) await build(file); else fresh(file);
  await refresh();
}
/** a script in Rust, Zig or C++ is built, and what the compiler said is shown at its line. While it is not right, what was built before goes on */
async function build(file: string): Promise<void> {
  set({ building: file, note: '' });
  try {
    const { ok, wrong } = await buildScript(file);
    if (ok) fresh(file);
    set((s) => ({ bad: [...s.bad.filter((b) => b.file !== file), ...wrong.filter((w) => w.level === 'error' || ok).map((w) => ({ file, on: '', text: w.text, line: w.line, soft: w.level !== 'error' }))] }));
  } catch (e) { say(told(e)); }
  set((s) => (s.building === file ? { building: '' } : {}));
}
/** one after another: a save asked for while one is being made is made after it, with what is written by then */
let saving: Promise<void> = Promise.resolve();
export const save = (file = get().file): Promise<void> => (saving = saving.then(() => saveNow(file)));
async function saveNow(file: string): Promise<void> {
  const t = get().texts[file];
  if (!t || t.text === t.saved) return;
  set({ busy: true }); writing = { file, text: t.text };
  try {
    const v = await writeScript(file, t.text, t.v);
    set((s) => ({ note: '', texts: { ...s.texts, [file]: { text: s.texts[file].text, saved: t.text, v } } }));
    if (isBuilt(file)) await build(file); else fresh(file);
  } catch (e) { if (e instanceof Newer) set((s) => ({ texts: { ...s.texts, [file]: { ...s.texts[file], newer: true } } })); else say(`${file} is not saved: ${told(e)}`); }
  writing = null; set({ busy: false });
}
// (each is looked at when its turn comes: one put back as it was while it is being saved is as saved now, and is not once that is done)
export async function saveAll(): Promise<void> { for (const f of Object.keys(get().texts)) await save(f); }
export async function goLine(file: string, line: number): Promise<void> { await openFile(file); set({ to: { path: `scripts/${file}`, line } }); }
/** somebody else's version is there: theirs in place of what is written here, or this over theirs */
export async function settle(file: string, keep: 'mine' | 'theirs'): Promise<void> {
  if (keep === 'theirs') { await reread(file); return; }
  try { const { v } = await readScript(file); set((s) => ({ texts: { ...s.texts, [file]: { ...s.texts[file], v, newer: false } } })); await save(file); } catch (e) { say(told(e)); }
}
export async function add(file: string, text: string): Promise<void> {
  try { await writeScript(file, text, ''); await refresh(); await openFile(file); if (isBuilt(file)) await build(file); set((s) => ({ n: s.n + 1 })); } catch (e) { say(`${file} was not made: ${told(e)}`); }
}
export async function drop(file: string): Promise<void> {
  const t = get().texts[file];
  try {
    if (t) await dropScript(file, t.v);
    set((s) => { const { [file]: _, ...texts } = s.texts; return { texts }; });
    useViews.getState().views.forEach((_, i) => shut(i, [file])); set({ file: inHand() });
    fresh(file); await refresh();
  } catch (e) { say(told(e)); }
}

const things = (): AssetPlace[] => {
  const l = Object.values(useEditor.getState().entities).filter(isAsset).map((e) => { const r = recOf(e); return { ...r, name: e.name }; }), all = host().worldEdits.laying.full('assets', l).map((p) => (p.name ? p : { ...p, name: nameOfAsset(p.asset) }));
  // (played before the editor was ever opened: its rows are not made yet, and the world is as it was saved)
  // (asked of the rows themselves: a prefab's copies are laid with no row there)
  return l.length ? all : (host().worldEdits.data.assets ?? []).filter((p) => !p.zone && !p.hidden).map((p) => ({ ...p, name: p.name ?? nameOfAsset(p.asset) }));
};

const areas = (): TriggerRec[] => {
  const l = Object.values(useEditor.getState().entities).filter(isTrigger).map(areaOf), full = host().worldEdits.laying.full('triggers', l);
  return (l.length ? full : host().worldEdits.data.triggers ?? [] as readonly TriggerRec[]).filter((a) => !a.hidden) as TriggerRec[];
};
/** what is put in a console line, short */
const brief = (v: unknown): string => {
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return String(Math.round(v * 1e4) / 1e4);
  if (v instanceof Error) return v.message;
  if (v && typeof v === 'object') { try { return JSON.stringify(v, (_, x: unknown) => (typeof x === 'number' ? Math.round(x * 1e4) / 1e4 : x))?.slice(0, 400) ?? String(v); } catch { return Object.prototype.toString.call(v); } }
  return String(v);
};
/** a script's own console lines, kept for the window; the browser's console has them as before. Shown four times a second at most: a script
 *  may write one every picture. What gives back the console as it was */
function listen(): () => void {
  const were = { log: console.log, warn: console.warn, error: console.error }, kinds = ['log', 'warn', 'error'] as const;
  let l: Said[] = [], due = 0;
  const offClear = useScripts.subscribe((s, was) => { if (s.cleared !== was.cleared) l = []; });
  for (const kind of kinds) console[kind] = (...a: unknown[]) => {
    were[kind](...a);
    const at = placeOf(new Error()); if (!at) return;
    const text = a.map(brief).join(' '), last = l[l.length - 1];
    if (last && last.text === text && last.file === at.file && last.line === at.line) l[l.length - 1] = { ...last, times: last.times + 1 };
    else { l.push({ ...at, text, kind, times: 1 }); if (l.length > 400) l = l.slice(-300); }
    due ||= window.setTimeout(() => { due = 0; set({ said: l.slice(-300) }); }, 250);
  };
  return () => { offClear(); clearTimeout(due); set({ said: l.slice(-300) }); Object.assign(console, were); };
}

let run: Watched | null = null, off: (() => void)[] = [], going = 0;
/** what runs, to be looked at (./values.tsx) */
export const running = (): Watched | null => run;
const count = (): void => set({ running: run?.count ?? 0 });
export async function play(): Promise<void> {
  if (get().playing) return;
  set((s) => ({ playing: true, bad: s.bad.filter((b) => !b.on), said: [] }));
  const mine = ++going, H = host(), [d] = await Promise.all([H.placedAssets(), ready()]), L = H.lights;
  if (mine !== going) return;
  const G = H.game?.() ?? null, on = stageOn({
    doors: H.doors?.(),
    ...(G && { player: () => playerIn(G, H.camera, (x, y) => H.terrain.heightAt(x, y)), ...(G.running && heardIn(G)) }),
    areas, rain: H.rain ?? (() => getParam('world.rain')), world: { data: () => ({ ...H.worldEdits.data, hooks: { ...H.worldEdits.laying.hooks, ...hooksNow() } }), sounds: H.ambience, texts: H.labels, ...(H.q.fx > 0 && { fx: () => H.fx() }) },
    placed: d, lights: L, lamps: H.localLights, camera: H.camera, ground: (x, y) => H.terrain.heightAt(x, y), side: H.frame.chunk,
    things, floor: () => useEditor.getState().entities.floor?.data ?? {}, hour: () => H.hour?.() ?? 12,
    say: banner,
    bad(file, on, e) {
      const where = placeOf(e), text = e instanceof Error ? e.message : String(e);
      fault(`the script ${file} on ${on}`, e);
      set((s) => ({ bad: [...s.bad.filter((b) => b.file !== file || b.text !== text), { file: where?.file ?? file, on, text, line: where?.line }] }));
      useEditor.getState().setStatus(`${file} on ${on} stopped: ${text}`);
      count();
    },
  });
  run = new Watched(on);
  let due = 0;
  const now = run, again = (): void => { clearTimeout(due); due = window.setTimeout(() => void now.sync().then(count), 80); };
  // (with nobody in the game it is the view that plays: what the areas set of it, and what shakes it)
  const seen = G ? null : cameraPlaces(H.camera, areas(), (x, y) => H.terrain.heightAt(x, y), H.q.cameraShake);
  off = [listen(), () => seen?.end(), onFrame((dt) => { now.frame(dt); seen?.frame(dt); }), useEditor.subscribe((s, was) => { if (s.entities !== was.entities) again(); }), () => clearTimeout(due), () => on.end()];
  await now.sync();
  count();
}
export function stop(): void {
  if (!get().playing) return;
  going++;
  run?.stop();
  run = null;
  for (const f of off) f();
  off = [];
  line?.remove(); line = null;
  set({ playing: false, running: 0 });
}

/** where there is a whole game to play (the city), its scripts start and stop with it. Nothing is done where nothing has one on it */
let byGame = false;
export function withGame(): void {
  const g = host().game?.() ?? null;
  if (!g) return;
  const turn = (): void => {
    if (g.running && !get().playing && (Object.keys(hooksNow()).length || things().some((t) => t.scripts?.length))) { byGame = true; void play(); } else if (!g.running && byGame) { byGame = false; stop(); }
  };
  g.onView(turn); turn();
}

let line: HTMLElement | null = null, gone = 0;
function banner(text: string, seconds: number): void {
  if (!line) { line = document.createElement('div'); line.className = 'sc-say'; line.setAttribute('role', 'status'); (host().canvas.parentElement ?? document.body).append(line); }
  line.textContent = text; line.hidden = false;
  clearTimeout(gone);
  gone = window.setTimeout(() => { if (line) line.hidden = true; }, Math.max(0.5, seconds) * 1000);
}
