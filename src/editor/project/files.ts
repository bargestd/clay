// The project's own files (docs/research/studio, D8): models brought in from a drive, each known by its id, so that it can be renamed,
// updated or found again and everything placed of it stands. Embed (the default) is the project's own copy, and says when the original
// has a newer version. Link follows the original: it reloads when that changes, and while it is away the last good copy is drawn.
// A file is tried before it is kept, so a half-written or broken one never takes the place of a good one.
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { assetStore } from '@sculptor/modules/assets/assetRegistry';
import { parseAssetPath } from '@sculptor/modules/assets/assetPath';
import { project } from '../../data/project';
import type { AssetFile } from '../../data/worldEdits';
import { importedDef } from '../../render/placedAssets';
import { forgetTaken } from '../frame/Pic';
import { host } from '../host';
import { wroteFile } from '../watch';
import { allowed, dropSource, keepSource, pickModel, sources, type Source } from './drive';

/** how its original stands: as it was taken; newer; not where it was; the browser must be asked again; never on this computer */
export type State = 'same' | 'newer' | 'missing' | 'ask' | 'away';
/** `n` counts the changes to the list itself */
export const useProject = create<{ n: number; state: Readonly<Record<string, State>>; busy: string }>(() => ({ n: 0, state: {}, busy: '' }));

/** what the dev server takes in one file (tools/vite.world.ts, tools/vite.projects.ts) */
const MOST = 64e6;
const files = (): AssetFile[] => host().worldEdits.data.assetFiles ?? [];
export const projectFiles = files;
const say = (t: string): void => useEditor.getState().setStatus(t);
const fileOf = (id: string): AssetFile | undefined => files().find((f) => f.id === id);

/** the list changed: written with the next Save, as any edit is */
function put(f: AssetFile): void {
  const l = files(), i = l.findIndex((x) => x.id === f.id);
  host().worldEdits.set('assetFiles', i < 0 ? [...l, f] : l.map((x, k) => (k === i ? f : x)));
  assetStore.add(importedDef(f));
  touched();
}
function touched(): void {
  useProject.setState((s) => ({ n: s.n + 1 }));
  useEditor.setState((s) => ({ dirty: s.dirty + 1 }));
}

/** why a file cannot be used (nothing: it can) */
async function wrong(file: File): Promise<string> {
  if (!/\.(glb|gltf)$/i.test(file.name)) return 'only .glb and .gltf models can be imported so far';
  if (file.size > MOST) return `it is ${Math.round(file.size / 1e6)} MB, and ${MOST / 1e6} MB is the most`;
  if (/\.glb$/i.test(file.name)) {
    const h = new DataView(await file.slice(0, 12).arrayBuffer());
    return h.byteLength === 12 && h.getUint32(0, true) === 0x46546c67 && h.getUint32(8, true) === file.size ? '' : 'it is not a whole .glb file';
  }
  try {
    const j = JSON.parse(await file.text()) as { buffers?: { uri?: string }[]; images?: { uri?: string }[] };
    return [...(j.buffers ?? []), ...(j.images ?? [])].some((b) => b.uri && !b.uri.startsWith('data:')) ? 'parts of it are in other files: export it as one .glb' : '';
  } catch { return 'it is not a whole .gltf file'; }
}

export interface Bring {
  /** into the place of this one, keeping its name and all that is placed of it */
  id?: string;
  link?: boolean;
  /** where it came from: the folder opened, the path in it, and the handles that find it again */
  from?: { drive: string; path: string; source: Omit<Source, 'id'> };
}
/** a free id for a file of this name: the one from the same place if it is here already */
function idFor(file: File, from: Bring['from']): string {
  const base = parseAssetPath(`imported/${file.name}`).id, all = files();
  const again = from && all.find((f) => f.from?.drive === from.drive && f.from.path === from.path);
  if (again) return again.id;
  // (with nothing said of where they are from, two of one name are one file, as the Import button always had it)
  let id = base;
  for (let n = 2; all.some((f) => f.id === id && (from || f.from)); n++) id = `${base}-${n}`;
  return id;
}

/** a model file into the project; its id. Throws why it could not be */
export async function bringIn(file: File, o: Bring = {}): Promise<string> {
  const why = await wrong(file);
  if (why) throw new Error(why);
  const id = o.id ?? idFor(file, o.from), old = fileOf(id), parsed = parseAssetPath(`imported/${file.name}`), url = URL.createObjectURL(file);
  const drawer = await host().placedAssets();
  if (!(await drawer.renew(id, url))) { URL.revokeObjectURL(url); throw new Error('it could not be read as a model'); }
  forgetTaken(`asset:${id}`);
  // (kept under its id, not its name: two files of one name from two folders are two files)
  const kept = await fetch(project().asset(`${id.replace(/^imported\//, '')}${/\.gltf$/i.test(file.name) ? '.gltf' : '.glb'}`), { method: 'POST', body: file })
    .then(async (r) => (r.ok ? (await r.json()) as { file: string; bytes: number } : null), () => null);
  if (kept) wroteFile(`${project().assets}${kept.file}`);
  if (!kept) {
    // (no server to write it: for this session only)
    assetStore.add({ id, name: old?.name ?? parsed.name, category: 'Imported', icon: '📥', kind: 'gltf', tags: [...parsed.tags, 'imported'], url, sizeBytes: file.size, ephemeral: true });
    useProject.setState((s) => ({ n: s.n + 1 }));
    return id;
  }
  URL.revokeObjectURL(url);
  const link = o.link ?? (o.from ? old?.link : undefined);
  put({ id, name: old?.name ?? parsed.name, file: kept.file, bytes: kept.bytes, v: Date.now().toString(36),
    ...(o.from ? { from: { drive: o.from.drive, path: o.from.path, at: file.lastModified, size: file.size }, ...(link ? { link: true as const } : {}) } : {}) });
  if (o.from) await keepSource({ id, ...o.from.source }).catch((e: unknown) => console.warn('the original will not be found again', e));
  else if (old?.from) await dropSource(id).catch(() => {});
  useProject.setState((s) => ({ state: { ...s.state, [id]: o.from ? 'same' : 'away' } }));
  return id;
}

/** another name; everything placed of it that had the old one follows */
export function rename(id: string, name: string): void {
  const f = fileOf(id), to = name.trim();
  if (!f || !to || to === f.name) return;
  const s = useEditor.getState(), same = Object.values(s.entities).filter((e) => e.kind === 'asset' && e.data.assetId === id && e.name === f.name).map((e) => e.id);
  put({ ...f, name: to });
  if (same.length) s.updateEntities(same, { name: to }, null);
}

/** Embed or Link; nothing placed is placed again. Linked: it takes what the original is now */
export async function setLink(ids: readonly string[], on: boolean): Promise<void> {
  for (const id of ids) {
    const f = fileOf(id);
    if (!f?.from || !!f.link === on) continue;
    const { link: _, ...own } = f;
    put(on ? { ...own, link: true } : own);
  }
  await look();
}

/** how many of the world's things use each asset */
export function uses(): Map<string, number> {
  const n = new Map<string, number>(), add = (v: unknown): void => { if (typeof v === 'string' && v) n.set(v, (n.get(v) ?? 0) + 1); };
  for (const e of Object.values(useEditor.getState().entities)) if (e.kind === 'asset') add(e.data.model || e.data.assetId); else if (e.data.model) add(e.data.model);
  return n;
}

const gone = new Set<string>();
/** out of the project, where nothing uses it; its copy is deleted at the next Save, and the original is never touched */
export async function remove(id: string): Promise<void> {
  const f = fileOf(id);
  if (!f || uses().get(id)) return;
  host().worldEdits.edit('assetFiles', (d) => { d.assetFiles = files().filter((x) => x.id !== id); });
  gone.add(f.file);
  assetStore.drop(id);
  touched();
  await dropSource(id).catch(() => {});
}
/** (after a Save) the copies of what was taken out */
export function sweep(): void {
  for (const file of gone) if (!files().some((f) => f.file === file)) void fetch(project().asset(file), { method: 'DELETE' }).catch(() => {});
  gone.clear();
}

// ---- the originals

/** the one that could not be taken, by its date: not tried again until it changes */
const refused = new Map<string, number>();
/** take the original as it is now */
export async function update(id: string, s?: Source): Promise<boolean> {
  const f = fileOf(id), src = s ?? (await sources()).find((x) => x.id === id);
  if (!f?.from || !src) return false;
  let at = 0;
  useProject.setState({ busy: id });
  try {
    const file = await src.file.getFile();
    at = file.lastModified;
    await bringIn(file, { id, from: { drive: f.from.drive, path: f.from.path, source: { file: src.file, drive: src.drive } } });
    refused.delete(id);
    say(`${f.name}: ${f.link ? 'reloaded, the original changed' : 'updated from the original'}`);
    return true;
  } catch (e) {
    refused.set(id, at);
    say(`${f.name} not updated: ${(e as Error).message}. The copy in the project stays`);
    return false;
  } finally { useProject.setState({ busy: '' }); }
}

/** point at where the original is now (a click only): the project follows it, or takes it, from there */
export async function findAgain(id: string): Promise<void> {
  const f = fileOf(id), h = f && await pickModel();
  if (!f || !h) return;
  try {
    await bringIn(await h.getFile(), { id, link: f.link, from: { drive: '', path: h.name, source: { file: h } } });
    refused.delete(id);
    say(`${f.name}: found again`);
  } catch (e) { say(`${h.name} cannot stand for ${f.name}: ${(e as Error).message}`); }
}

let looking: Promise<void> | null = null, more = false;
/** how each original stands now; what is linked and newer is taken */
export function look(): Promise<void> {
  // (asked for while one is under way, which may have passed what has just changed: once more after it)
  if (looking) more = true;
  return (looking ??= (async () => { do { more = false; await lookOnce(); } while (more); })().finally(() => { looking = null; }));
}
async function lookOnce(): Promise<void> {
  const src = new Map((await sources().catch(() => [])).map((s) => [s.id, s])), state: Record<string, State> = {}, due: Source[] = [];
  for (const f of files()) {
    const s = src.get(f.id);
    if (!f.from || !s) { state[f.id] = 'away'; continue; }
    if (!(await allowed(s.file))) { state[f.id] = 'ask'; continue; }
    try {
      const o = await s.file.getFile();
      state[f.id] = o.lastModified === f.from.at && o.size === f.from.size ? 'same' : 'newer';
      if (f.link && state[f.id] === 'newer' && refused.get(f.id) !== o.lastModified) due.push(s);
    } catch { state[f.id] = 'missing'; }
  }
  const was = useProject.getState().state;
  if (Object.keys(state).length !== Object.keys(was).length || Object.entries(state).some(([k, v]) => was[k] !== v)) useProject.setState({ state });
  for (const s of due) await update(s.id, s);
}

/** the originals looked at while the editor is open: often when the page is come back to, and every few seconds while something is linked.
 *  Not in play, nor in a page nobody is looking at, and nothing at all in a project that took nothing from a drive */
export function watch(): () => void {
  const due = (): boolean => !document.hidden && files().some((f) => f.from);
  const t = window.setInterval(() => { if (due() && files().some((f) => f.link)) void look(); }, 3000);
  const back = (): void => { if (due()) void look(); };
  addEventListener('focus', back);
  back();
  return () => { clearInterval(t); removeEventListener('focus', back); };
}
