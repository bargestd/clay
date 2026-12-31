// The Drive tab's folders: the ones opened on this computer with the browser's own folder access, kept (as the browser's handles to them,
// in its database) so that they are there the next day, and the handle of each file the project took from one. Nothing here is part of
// the project, and nothing of a drive is read but the folder that is open and the files that were taken.
import { create } from 'zustand';
import { ofProject } from '../../data/project';

export interface Drive { id: string; name: string; dir: FileSystemDirectoryHandle }
export interface Entry { name: string; dir?: FileSystemDirectoryHandle; file?: FileSystemFileHandle }
/** what is kept of a file taken in: itself, and the folder that was opened to reach it (whose permission covers it) */
export interface Source { id: string; file: FileSystemFileHandle; drive?: string }

type Asks = { queryPermission(o: { mode: 'read' }): Promise<PermissionState>; requestPermission(o: { mode: 'read' }): Promise<PermissionState> };
type Picks = { showDirectoryPicker?(o?: object): Promise<FileSystemDirectoryHandle>; showOpenFilePicker?(o?: object): Promise<FileSystemFileHandle[]> };
const w = window as unknown as Picks;
/** this browser can open a folder (Chrome and Edge; not Safari or Firefox) */
export const canOpen = !!w.showDirectoryPicker;

const DB = 'accra.drives';
let db: Promise<IDBDatabase> | null = null;
const open = (): Promise<IDBDatabase> => (db ??= new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('drives', { keyPath: 'id' }); r.result.createObjectStore('sources', { keyPath: 'id' }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); };
}));
async function run<T>(store: 'drives' | 'sources', mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await open();
  return new Promise((ok, no) => { const t = d.transaction(store, mode), r = f(t.objectStore(store)); t.oncomplete = () => ok(r.result); t.onabort = t.onerror = () => no(t.error); });
}

/** the folders opened, which one is shown and the folders gone into in it; null while the kept ones are being read */
export const useDrives = create<{ all: Drive[] | null; at: string | null; path: FileSystemDirectoryHandle[] }>(() => ({ all: null, at: null, path: [] }));
let read: Promise<void> | null = null;
export const readDrives = (): Promise<void> => (read ??= run<Drive[]>('drives', 'readonly', (s) => s.getAll()).then((all) => useDrives.setState({ all }), () => useDrives.setState({ all: [] })));

export const goTo = (at: string | null, path: FileSystemDirectoryHandle[] = []): void => useDrives.setState({ at, path });
const chosen = (e: unknown): null => { if ((e as Error).name === 'AbortError') return null; throw e; };

/** the browser's own window to choose a folder; the same one again is gone to */
export async function openFolder(): Promise<void> {
  const dir = await w.showDirectoryPicker!({ id: 'clay-drive', mode: 'read' }).catch(chosen);
  if (!dir) return;
  await readDrives();
  const all = useDrives.getState().all ?? [];
  for (const d of all) if (await d.dir.isSameEntry(dir)) { goTo(d.id); return; }
  const d: Drive = { id: crypto.randomUUID(), name: dir.name, dir };
  useDrives.setState({ all: [...all, d] });
  goTo(d.id);
  await run('drives', 'readwrite', (s) => s.put(d));
}
/** off the list (nothing on the drive is touched) */
export async function closeFolder(id: string): Promise<void> {
  useDrives.setState((s) => ({ all: s.all?.filter((d) => d.id !== id) ?? null, ...(s.at === id ? { at: null, path: [] } : {}) }));
  await run('drives', 'readwrite', (s) => s.delete(id));
}

/** whether it may be read; `ask` (a click only): the browser's own question if it has to be asked again */
export async function allowed(h: FileSystemHandle, ask = false): Promise<boolean> {
  const a = h as unknown as Asks;
  return (await a.queryPermission({ mode: 'read' })) === 'granted' || (ask && (await a.requestPermission({ mode: 'read' })) === 'granted');
}

/** what a folder holds, folders first; hidden files left out */
export async function list(dir: FileSystemDirectoryHandle): Promise<Entry[]> {
  const out: Entry[] = [];
  for await (const h of (dir as unknown as { values(): AsyncIterable<FileSystemHandle> }).values()) {
    if (!h.name.startsWith('.')) out.push(h.kind === 'directory' ? { name: h.name, dir: h as FileSystemDirectoryHandle } : { name: h.name, file: h as FileSystemFileHandle });
  }
  return out.sort((a, b) => Number(!a.dir) - Number(!b.dir) || a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
}

// ---- the files taken in
// (two projects may have a file of the same id: each project's are kept under its own name)
const MINE = /@[a-z0-9-]+$/, theirs = (id: string): string => ofProject(id);
export const keepSource = (s: Source): Promise<unknown> => run('sources', 'readwrite', (o) => o.put({ ...s, id: theirs(s.id) }));
export const dropSource = (id: string): Promise<unknown> => run('sources', 'readwrite', (o) => o.delete(theirs(id)));
export const sources = async (): Promise<Source[]> => (await run<Source[]>('sources', 'readonly', (o) => o.getAll()))
  .filter((s) => theirs(s.id.replace(MINE, '')) === s.id).map((s) => ({ ...s, id: s.id.replace(MINE, '') }));

/** may each be read again, with one question a folder (a click only) */
export async function allowSources(): Promise<void> {
  await readDrives();
  const drives = new Map((useDrives.getState().all ?? []).map((d) => [d.id, d.dir])), asked = new Set<FileSystemHandle>();
  for (const s of await sources()) {
    const h = (s.drive && drives.get(s.drive)) || s.file;
    if (!asked.has(h) && !(await allowed(s.file))) { asked.add(h); await allowed(h, true); }
  }
}
/** the browser's own window to point at one file; null: thought better of */
export const pickModel = (): Promise<FileSystemFileHandle | null> =>
  w.showOpenFilePicker!({ types: [{ description: 'Models', accept: { 'model/gltf-binary': ['.glb'], 'model/gltf+json': ['.gltf'] } }] }).then((l) => l[0] ?? null, chosen);
