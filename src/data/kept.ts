// Work in the editor that is not saved yet, kept in this browser (IndexedDB: the world is past what localStorage holds), as
// the changes it makes to each edit file (src/data/changes.ts). The editor writes it a moment after each edit
// (src/editor/unsaved.tsx) and forgets it at a Save. A page that starts to bring some back reads it here, before the world is
// made. A page nobody asked that of touches no storage but one session key.
import type { Change } from './changes';
import { ofProject } from './project';

export type FileName = 'world' | 'city-edits';
export interface Kept { id: string; at: number; files: Record<FileName, Change[]> }

const STORE = 'kept', DB = (): string => ofProject('accra.unsaved'), BACK = (): string => ofProject('accra.bringBack');
let id: string = crypto.randomUUID?.() ?? String(Math.random()).slice(2);
let holding = false;

// (kept open once opened: a page on its way out has no time to open it, but what it hands over then is still written)
let db: IDBDatabase | null = null;
const open = (): Promise<IDBDatabase> => new Promise((ok, no) => {
  const r = indexedDB.open(DB(), 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
  r.onsuccess = () => { db = r.result; db.onclose = db.onversionchange = () => { db?.close(); db = null; }; ok(db); };
  r.onerror = () => no(r.error);
});
const go = <T>(d: IDBDatabase, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => new Promise<T>((ok, no) => {
  const t = d.transaction(STORE, mode), r = f(t.objectStore(STORE));
  t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error);
});
const run = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => go(db ?? await open(), mode, f);

/** this page has what is kept under its id, for as long as it is open (another tab then does not offer it) */
async function hold(): Promise<boolean> {
  if (holding) return true;
  if (!navigator.locks) return true;
  return holding = await new Promise<boolean>((ok) => {
    void navigator.locks.request(`${DB()}.${id}`, { ifAvailable: true }, (l) => { ok(!!l); return l ? new Promise(() => {}) : undefined; });
  });
}

/** kept: the work as it stands now, in place of what this page kept before; with no changes, forgotten */
export async function keep(files: Kept['files']): Promise<void> {
  if (!files.world.length && !files['city-edits'].length) { await forget(id); return; }
  if (!holding) await hold();
  await run('readwrite', (s) => s.put({ id, at: Date.now(), files } satisfies Kept));
}
/** the same as the page goes: handed over at once, with nothing waited for, and this tab's next load brings it back. (Also in
 *  the tab's own storage where it fits: that is written before the page is gone, a database only most times) */
export function keepNow(files: Kept['files']): void {
  const k: Kept = { id, at: Date.now(), files };
  bringBackNext();
  try { sessionStorage.setItem(BACK(), JSON.stringify(k)); } catch { /* too much for it: the database has it */ }
  if (!db) return;
  try { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(k); t.commit(); } catch { /* going */ }
}
/** ready to keep (the editor opening) */
export const ready = (): Promise<unknown> => (db ? Promise.resolve() : open());
export const forget = (which = id): Promise<unknown> => run('readwrite', (s) => s.delete(which));

/** what pages that are gone left, newest first */
export async function leftBehind(): Promise<Kept[]> {
  const all = await run('readonly', (s) => s.getAll() as IDBRequest<Kept[]>);
  if (!all.length) return all;
  const live = new Set((await navigator.locks?.query())?.held?.map((l) => l.name));
  return all.filter((k) => k.id !== id && !live.has(`${DB()}.${k.id}`)).sort((a, b) => b.at - a.at);
}

/** the next load of this tab brings this work back (none: this page's own) */
export function bringBackNext(which = id): void { try { sessionStorage.setItem(BACK(), which); } catch { /* no storage */ } }
/** only some of it wanted: the rest is let go */
export const keepOnly = (k: Kept): Promise<unknown> => run('readwrite', (s) => s.put(k));

let asked: Promise<Kept | null> | null = null;
/** the work this load was asked to bring back; from then on it is this page's own */
export function broughtBack(): Promise<Kept | null> {
  return asked ??= (async () => {
    try {
      const said = sessionStorage.getItem(BACK());
      if (!said) return null;
      const here = said.startsWith('{') ? JSON.parse(said) as Kept : null, which = here?.id ?? said;
      // (asked once: a load that fails on it is not tried again and again)
      sessionStorage.removeItem(BACK());
      const k = here ?? await run('readonly', (s) => s.get(which) as IDBRequest<Kept | undefined>);
      if (!k) return null;
      const own = id;
      id = which;
      // (the page before may be a moment letting go of it)
      for (let i = 0; i < 20; i++) { if (await hold()) return k; await new Promise((r) => setTimeout(r, 100)); }
      id = own;
    } catch (e) { console.warn('unsaved work not read', e); }
    return null;
  })();
}
