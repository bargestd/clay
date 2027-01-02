// The project's history, kept by this computer's own git (wasm/clay-host/src/git.rs): what is known of it, and what is asked of it. Looked at only while
// the Scripts window is open. What brings other files (another branch, a pull) is asked for only with everything saved, and where more than scripts
// are others then, the page is opened anew on them.
import { create } from 'zustand';
import { project } from '../../data/project';
import { useEditor } from '@sculptor/state/store';
import { dirtyScripts, refresh, reread, useScripts } from './play';

export interface GitChange { path: string; kind: 'new' | 'changed' | 'gone' | 'moved' | 'clash'; was?: string; /** git does not know it yet */ loose?: boolean }
export interface GitCommit { id: string; by: string; at: number; text: string; sent: boolean }
export interface GitNow { git: boolean; repo?: boolean; /** the repository is the project's alone */ own: boolean; top: string; within: string; branch: string; born: boolean; up: string; ahead: number; behind: number; remote: string; who: boolean; branches: string[]; changes: GitChange[]; log: GitCommit[]; /** the last commit's own words, all of them */ last: string; /** what was put aside, the newest first */ shelf: { id: string; at: number; text: string }[] }
/** what is shown of it in place of the code: a file's changes, or a commit's */
export interface Shown { title: string; sub?: string; path?: string; id?: string; text: string | null }
export const useGit = create<{ now: GitNow | null; /** why there is none */ no: string; busy: string; bad: string; marks: Record<string, string>; shown: Shown | null; /** what git was told to leave alone; null: not asked for */ ignored: string[] | null }>(() => ({ ignored: null, now: null, no: '', busy: '', bad: '', marks: {}, shown: null }));
const get = useGit.getState, set = useGit.setState, at = (): string => (project().id ? `/__projects/${project().id}/git` : '/__city/git');
const told = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** each script's and folder's mark for the tree (./Files.tsx) */
function marksOf(l: readonly GitChange[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of l) {
    if (!c.path.startsWith('scripts/') || c.kind === 'gone') continue;
    const f = c.path.slice(8), k = c.kind === 'moved' ? 'changed' : c.kind; out[f] = k;
    for (let d = f.slice(0, f.lastIndexOf('/')); d && f.includes('/'); d = d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : '') out[d] = out[d] && out[d] !== k ? 'changed' : k;
  }
  return out;
}
// (a script opened, from wherever: the code is back)
useScripts.subscribe((s, was) => { if (s.opened !== was.opened && get().shown) set({ shown: null }); });
/** the commit being written: kept while the tab is away. `flip`: those ticked otherwise than they would be */
export const useCommit = create<{ text: string; amend: boolean; /** what stood there before the last commit's words did */ before: string; flip: ReadonlySet<string> }>(() => ({ text: '', amend: false, before: '', flip: new Set() }));
/** ticked unless somebody says otherwise: what git knows, what is new among the scripts (left out, the game would not run elsewhere), and all of it in a first commit */
export const meantIn = (now: GitNow, c: GitChange): boolean => !c.loose || !now.born || c.path.startsWith('scripts/');
let asked = 0;
export async function look(): Promise<void> {
  const n = ++asked;
  try {
    const r = await fetch(at(), { cache: 'no-store' });
    if (n !== asked) return;
    if (!r.ok || !/json/.test(r.headers.get('content-type') ?? '')) { const t = await r.text(); set({ now: null, marks: {}, no: r.status === 404 || r.ok ? 'Git works in the Clay app, which has the project on this computer' : t }); return; }
    const now = await r.json() as GitNow; if (n !== asked) return;
    set({ now, no: '', marks: now.repo ? marksOf(now.changes) : {} });
    const s = get().shown; if (s?.path && now.repo) { if (now.changes.some((c) => c.path === s.path)) void show(s); else set({ shown: null }); }
  } catch (e) { if (n === asked) set({ no: told(e) }); }
}
/** what git was told to leave alone: looked for while somebody wants to see it */
let sought = 0;
export async function lookIgnored(on: boolean): Promise<void> {
  const n = ++sought;
  if (!on) { set({ ignored: null }); return; }
  try { const r = await fetch(`${at()}?ignored=1`, { cache: 'no-store' }); if (!r.ok) throw new Error(await r.text()); const l = await r.json() as string[]; if (n === sought) set({ ignored: l }); } catch (e) { set({ bad: told(e) }); }
}
let due = 0;
/** soon, once however often it is said */
export const lookSoon = (): void => { clearTimeout(due); due = window.setTimeout(() => void look(), 400); };

/** unsaved work would be lost, or come in the way */
const unsaved = (): boolean => dirtyScripts() || !!useEditor.getState().dirty;
const WAITS: Record<string, string> = { commit: 'Committing', push: 'Sending', pull: 'Getting', fetch: 'Looking', switch: 'Changing branch', shelve: 'Putting it aside', unshelve: 'Bringing it back' };
/** false: it was not done, and why is shown */
export async function act(what: string, more: Record<string, unknown> = {}): Promise<boolean> {
  if (get().busy) return false;
  // (off the shelf: what it holds the host knows, and says no where that is more than scripts and not all is saved)
  if (what === 'unshelve') more = { ...more, saved: !unsaved() };
  if (/^(switch|pull)$/.test(what) ? unsaved() : what === 'unshelve' ? dirtyScripts() : what === 'shelve' && (dirtyScripts() || reaches(more.paths as string[]))) { set({ bad: 'Save first: this brings other files in the place of these' }); return false; }
  set({ busy: WAITS[what] ?? 'Working', bad: '' });
  try {
    const r = await fetch(at(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ do: what, ...more }) });
    if (!r.ok) throw new Error(await r.text() || `not done (${r.status})`);
    const { now } = await r.json() as { now: string[] };
    if (now.some((p) => !p.startsWith('scripts/'))) { location.reload(); return true; }
    await refresh();
    for (const p of now) { const f = p.slice(8); if (useScripts.getState().files.includes(f) && useScripts.getState().texts[f]) await reread(f); }
    return true;
  } catch (e) { set({ bad: told(e) }); return false; } finally { set({ busy: '' }); await look(); }
}
/** may what is thrown away here reach what is open elsewhere in the editor */
export const reaches = (l: readonly string[]): boolean => l.some((p) => !p.startsWith('scripts/')) && unsaved();
export async function show(s: Omit<Shown, 'text'>): Promise<void> {
  const same = get().shown?.path === s.path && get().shown?.id === s.id;
  if (!same) set({ shown: { ...s, text: null } });
  let text: string;
  try { const r = await fetch(`${at()}?${s.id ? `commit=${s.id}` : `diff=${encodeURIComponent(s.path ?? '')}`}`, { cache: 'no-store' }); text = await r.text(); if (!r.ok) throw new Error(text); } catch (e) { set({ bad: told(e) }); return; }
  const now = get().shown; if (now && now.path === s.path && now.id === s.id && now.text !== text) set({ shown: { ...s, text } });
}
