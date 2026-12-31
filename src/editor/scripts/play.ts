// Play in a project of one's own: its scripts run where the editor stands (src/script/run.ts), and what they do is drawn by the game's
// own code (src/render/placedAssets.ts, src/render/lights). And the scripts themselves as the editor has them: which there are, what is
// written and not saved, what went wrong. Nothing here costs anything while nothing plays.
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { fault } from '../../core/faults';
import type { AssetPlace } from '../../data/worldEdits';
import { dropScript, forgetScript, listScripts, Newer, placeOf, readScript, writeScript } from '../../script/files';
import { Run } from '../../script/run';
import { stageOn } from '../../script/stage';
import { onFrame } from '../frame';
import { host } from '../host';
import { isAsset, recOf } from '../modules/placedAssets';

interface Text { text: string; saved: string; v: string; newer?: boolean }
export interface Bad { file: string; on: string; text: string; line?: number }
export const useScripts = create<{ files: string[]; read: boolean; texts: Record<string, Text>; bad: Bad[]; playing: boolean; running: number; open: boolean; file: string; block: string; busy: boolean; note: string; /** goes up when a script's text did */ n: number }>(() =>
  ({ files: [], read: false, texts: {}, bad: [], playing: false, running: 0, open: false, file: '', block: '', busy: false, note: '', n: 0 }));
const get = useScripts.getState, set = useScripts.setState, say = (t: string): void => set({ note: t }), told = (e: unknown): string => (e instanceof Error ? e.message : String(e));
export const dirtyScripts = (): boolean => Object.values(get().texts).some((t) => t.text !== t.saved);
addEventListener('beforeunload', (e) => { if (dirtyScripts()) e.preventDefault(); });

export async function refresh(): Promise<void> {
  try { set({ files: await listScripts(), read: true }); } catch (e) { say(told(e)); }
}
export async function openFile(file: string): Promise<void> {
  set({ file, note: '' });
  if (file && !get().texts[file]) await reread(file);
}
async function reread(file: string): Promise<void> {
  try { const { text, v } = await readScript(file); set((s) => ({ texts: { ...s.texts, [file]: { text, saved: text, v } } })); } catch (e) { say(told(e)); }
}
export const type = (file: string, text: string): void => set((s) => ({ texts: { ...s.texts, [file]: { ...s.texts[file], text } } }));
/** a script is another than it was: whatever runs it takes the new one */
function fresh(file: string): void {
  forgetScript(file);
  set((s) => ({ n: s.n + 1, bad: s.bad.filter((b) => b.file !== file) }));
  void run?.sync().then(count);
}
/** changed by somebody else, or by another program */
export async function scriptChanged(file: string): Promise<void> {
  const t = get().texts[file];
  // (this page's own Save, told back: known by what is in it, so that somebody else's a moment later is not taken for it)
  if (t && ((await readScript(file).catch(() => null))?.v === get().texts[file]?.v)) return;
  if (t) { if (t.text === t.saved) await reread(file); else set((s) => ({ texts: { ...s.texts, [file]: { ...t, newer: true } } })); }
  fresh(file);
  await refresh();
}
export async function save(file = get().file): Promise<void> {
  const t = get().texts[file];
  if (!t || t.text === t.saved || get().busy) return;
  set({ busy: true });
  try {
    const v = await writeScript(file, t.text, t.v);
    set((s) => ({ note: '', texts: { ...s.texts, [file]: { text: s.texts[file].text, saved: t.text, v } } }));
    fresh(file);
  } catch (e) { if (e instanceof Newer) set((s) => ({ texts: { ...s.texts, [file]: { ...s.texts[file], newer: true } } })); else say(`${file} is not saved: ${told(e)}`); }
  set({ busy: false });
}
/** somebody else's version is there: theirs in place of what is written here, or this over theirs */
export async function settle(file: string, keep: 'mine' | 'theirs'): Promise<void> {
  if (keep === 'theirs') { await reread(file); return; }
  try { const { v } = await readScript(file); set((s) => ({ texts: { ...s.texts, [file]: { ...s.texts[file], v, newer: false } } })); await save(file); } catch (e) { say(told(e)); }
}
export async function add(file: string, text: string): Promise<void> {
  try { await writeScript(file, text, ''); await refresh(); await openFile(file); set((s) => ({ n: s.n + 1 })); } catch (e) { say(`${file} was not made: ${told(e)}`); }
}
export async function drop(file: string): Promise<void> {
  const t = get().texts[file];
  try {
    if (t) await dropScript(file, t.v);
    set((s) => { const { [file]: _, ...texts } = s.texts; return { texts, file: '' }; });
    fresh(file); await refresh();
  } catch (e) { say(told(e)); }
}

const things = (): AssetPlace[] => Object.values(useEditor.getState().entities).filter(isAsset).map((e) => { const r = recOf(e); return { ...r, name: e.name }; });

let run: Run | null = null, off: (() => void)[] = [], going = 0;
const count = (): void => set({ running: run?.count ?? 0 });
export async function play(): Promise<void> {
  if (get().playing) return;
  set({ playing: true, bad: [] });
  const mine = ++going, H = host(), d = await H.placedAssets(), L = H.lights;
  if (mine !== going) return;
  const on = stageOn({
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
  run = new Run(on);
  let due = 0;
  const now = run, again = (): void => { clearTimeout(due); due = window.setTimeout(() => void now.sync().then(count), 80); };
  off = [onFrame((dt) => now.frame(dt)), useEditor.subscribe((s, was) => { if (s.entities !== was.entities) again(); }), () => clearTimeout(due), () => on.end()];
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

let line: HTMLElement | null = null, gone = 0;
function banner(text: string, seconds: number): void {
  if (!line) { line = document.createElement('div'); line.className = 'sc-say'; line.setAttribute('role', 'status'); (host().canvas.parentElement ?? document.body).append(line); }
  line.textContent = text; line.hidden = false;
  clearTimeout(gone);
  gone = window.setTimeout(() => { if (line) line.hidden = true; }, Math.max(0.5, seconds) * 1000);
}
