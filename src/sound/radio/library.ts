// The player's own songs, for the radio's "My music" (Kobina, 1 Jan 2027: "allow me (i.e a player in the game's settings) to load my locally owned ones"). Kept in
// this browser and nowhere else: a copy of each file in its database (IndexedDB), or, where the browser can, only a link to a folder on the player's own disk, which takes
// no room and is asked for again when the browser wants it. Nothing of them is ever sent: they are played from the browser's own memory of them.
//
// What is known of a song (its title, artist and length) is read once, when it is added: the tags in Rust (wasm/accra-radio tags.rs, a few kB of the file at a time), the
// length by the browser's own player, which at the same time says whether it can play the file at all. Cost: nothing a frame; the list is read when a radio is first wanted.
import { Tags } from '../../wasm/radio/accra_radio';
import { kernel, type Song } from './stations';

/** a song kept: `bytes` what it takes up here (0: a link to the player's own folder) */
export interface Own extends Song { bytes: number; name: string; added: number; linked: boolean }
interface Kept extends Own { handle?: FileSystemFileHandle }
/** what became of each file handed over */
export interface Added { added: Own[]; failed: { name: string; why: string }[]; again: number }
export interface Room { used: number; free: number | null }

const DB = 'accra.radio', KINDS = /\.(mp3|m4a|m4b|mp4|aac|ogg|oga|opus|flac|wav)$/i;
/** what the file picker shows */
export const ACCEPT = '.mp3,.m4a,.aac,.ogg,.oga,.opus,.flac,.wav,audio/*';
type Dir = FileSystemDirectoryHandle & { values(): AsyncIterable<FileSystemHandle> };
type Permitted = FileSystemHandle & { queryPermission?(o: { mode: 'read' }): Promise<PermissionState>; requestPermission?(o: { mode: 'read' }): Promise<PermissionState> };
const picks = (): ((o?: object) => Promise<Dir>) | undefined => (window as unknown as { showDirectoryPicker?: (o?: object) => Promise<Dir> }).showDirectoryPicker?.bind(window);
const full = (e: unknown): boolean => (e as DOMException | null)?.name === 'QuotaExceededError';
const asked = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export class Library {
  songs: Own[] = [];
  /** the songs of a linked folder wait for the player's word (the browser asks once a visit) */
  locked = false;
  private handles = new Map<string, FileSystemFileHandle>();
  private db: IDBDatabase | null = null;
  private opening: Promise<void> | null = null;
  private subs = new Set<() => void>();

  onChange(f: () => void): () => void { this.subs.add(f); return () => { this.subs.delete(f); }; }
  private told(): void { for (const f of this.subs) f(); }

  /** the list, read once; no database (a private window of some browsers): an empty one, and adding says why */
  open(): Promise<void> {
    return (this.opening ??= (async () => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('songs', { keyPath: 'file' }); r.result.createObjectStore('bytes'); };
      this.db = await asked(r);
      // (another tab wants a newer one: this one lets go)
      this.db.onversionchange = () => { this.db?.close(); this.db = null; };
      const rows = await asked(this.db.transaction('songs').objectStore('songs').getAll() as IDBRequest<Kept[]>);
      for (const { handle, ...s } of rows) { this.songs.push(s); if (handle) this.handles.set(s.file, handle); }
      this.songs.sort((a, b) => a.added - b.added || a.name.localeCompare(b.name, undefined, { numeric: true }));
      const h = this.handles.values().next().value as Permitted | undefined;
      if (h) this.locked = (await h.queryPermission?.({ mode: 'read' })) !== 'granted';
      this.told();
    })().catch((e) => { this.opening = null; throw e; }));
  }

  /** whether a folder can be linked to (else its songs are copied in) */
  get links(): boolean { return !!picks(); }

  /** files the player picked or dropped, copied into this browser */
  async add(files: File[], tell?: (done: number, of: number) => void): Promise<Added> { return this.take(files.map((file) => ({ file })), tell); }

  /** a folder the player points at, with those in it: linked to. Null: they thought better of it */
  async link(tell?: (done: number, of: number) => void): Promise<Added | null> {
    let dir: Dir;
    try { dir = await picks()!({ id: 'radio', mode: 'read', startIn: 'music' }); } catch (e) { if ((e as DOMException).name === 'AbortError') return null; throw e; }
    const found: { file: File; handle: FileSystemFileHandle }[] = [];
    const walk = async (d: Dir, deep: number): Promise<void> => {
      for await (const h of d.values()) {
        if (h.kind === 'directory') { if (deep < 6) await walk(h as Dir, deep + 1); } else if (KINDS.test(h.name) && found.length < 5000) found.push({ file: await (h as FileSystemFileHandle).getFile(), handle: h as FileSystemFileHandle });
      }
    };
    await walk(dir, 0);
    return this.take(found, tell);
  }

  private async take(list: { file: File; handle?: FileSystemFileHandle }[], tell?: (done: number, of: number) => void): Promise<Added> {
    const out: Added = { added: [], failed: [], again: 0 };
    await kernel();
    try { await this.open(); } catch { return { ...out, failed: list.map((l) => ({ name: l.file.name, why: 'this browser keeps no files here (a private window?)' })) }; }
    // (copies are the player's: the browser is asked not to clear them when it is short of room)
    if (list.some((l) => !l.handle)) void navigator.storage?.persist?.().catch(() => false);
    const have = new Set(this.songs.map((s) => `${s.name}/${s.seconds.toFixed(1)}`)), stamp = Date.now();
    for (const [k, { file, handle }] of list.entries()) {
      tell?.(k, list.length);
      const fail = (why: string): void => { out.failed.push({ name: file.name, why }); };
      try {
        const seconds = await plays(file);
        if (typeof seconds === 'string') { fail(seconds); continue; }
        if (have.has(`${file.name}/${seconds.toFixed(1)}`)) { out.again++; continue; }
        if (!handle) { const room = await this.room(); if (room.free !== null && file.size > room.free) { fail(`no room left for it: it is ${size(file.size)}, and ${size(room.free)} is free here`); continue; } }
        const own: Own = { file: crypto.randomUUID(), ...(await tags(file)), seconds, bytes: handle ? 0 : file.size, name: file.name, added: stamp, linked: !!handle };
        await this.write(handle ? { ...own, handle } : own, handle ? null : file);
        if (handle) this.handles.set(own.file, handle);
        have.add(`${file.name}/${seconds.toFixed(1)}`);
        this.songs.push(own); out.added.push(own);
      } catch (e) { fail(full(e) ? 'no room left for it in this browser' : 'it could not be read'); }
    }
    tell?.(list.length, list.length);
    if (out.added.length) this.told();
    return out;
  }

  private write(row: Kept, bytes: Blob | null): Promise<void> {
    return new Promise((ok, no) => {
      const t = this.db!.transaction(['songs', 'bytes'], 'readwrite');
      t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error);
      t.objectStore('songs').put(row);
      if (bytes) t.objectStore('bytes').put(bytes, row.file);
    });
  }

  /** out of this browser; the file on the player's disk is not touched */
  async remove(file: string): Promise<void> {
    await this.open();
    await this.wipe((t) => { t.objectStore('songs').delete(file); t.objectStore('bytes').delete(file); });
    this.songs = this.songs.filter((s) => s.file !== file); this.handles.delete(file);
    this.told();
  }
  async clear(): Promise<void> {
    await this.open();
    await this.wipe((t) => { t.objectStore('songs').clear(); t.objectStore('bytes').clear(); });
    this.songs = []; this.handles.clear(); this.locked = false;
    this.told();
  }
  private wipe(f: (t: IDBTransaction) => void): Promise<void> {
    return new Promise((ok, no) => { const t = this.db!.transaction(['songs', 'bytes'], 'readwrite'); t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error); f(t); });
  }

  /** what the songs take up here, and what this browser still gives the game (null: it does not say) */
  async room(): Promise<Room> {
    const e = await navigator.storage?.estimate?.().catch(() => null), used = this.songs.reduce((a, s) => a + s.bytes, 0);
    return { used, free: e?.quota ? Math.max(0, e.quota - (e.usage ?? 0)) : null };
  }

  /** the linked folder allowed again: from a click, as the browser asks the player */
  async allow(): Promise<boolean> {
    for (const h of this.handles.values() as Iterable<Permitted>) {
      if ((await h.queryPermission?.({ mode: 'read' })) === 'granted') continue;
      if ((await h.requestPermission?.({ mode: 'read' })) !== 'granted') return false;
    }
    this.locked = false;
    this.told();
    return true;
  }

  /** a song to play: the file as the browser keeps it, read as it plays. Null: it is not there any more */
  async blob(file: string): Promise<Blob | null> {
    try {
      const h = this.handles.get(file);
      if (h) return await h.getFile();
      await this.open();
      return (await asked(this.db!.transaction('bytes').objectStore('bytes').get(file) as IDBRequest<Blob | undefined>)) ?? null;
    } catch { return null; }
  }
}

/** how long a file is (s) if this browser plays it, else why not */
function plays(file: Blob & { name?: string }): Promise<number | string> {
  return new Promise((ok) => {
    const a = new Audio(), url = URL.createObjectURL(file);
    const done = (v: number | string): void => { clearTimeout(wait); a.onloadedmetadata = a.ondurationchange = a.onerror = null; a.removeAttribute('src'); a.load(); URL.revokeObjectURL(url); ok(v); };
    const wait = setTimeout(() => done('this browser could not make sense of it'), 15000);
    a.preload = 'metadata';
    a.onloadedmetadata = () => {
      if (Number.isFinite(a.duration) && a.duration > 0) return done(a.duration);
      // (a file that does not say how long it is: sent to its end, the browser finds out)
      a.ondurationchange = () => { if (Number.isFinite(a.duration) && a.duration > 0) done(a.duration); };
      a.currentTime = 1e7;
    };
    a.onerror = () => done(file.size ? 'this browser cannot play it: it is damaged, or of a kind it does not know' : 'it is empty');
    a.src = url;
  });
}

async function tags(file: File): Promise<{ title: string; artist: string }> {
  const t = new Tags(file.size, file.name);
  try {
    while (t.feed(new Uint8Array(await file.slice(t.ask_at, t.ask_at + t.ask_len).arrayBuffer())));
    return { title: t.title, artist: t.artist };
  } finally { t.free(); }
}

/** bytes in words */
export const size = (n: number): string => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} kB` : n < 1e9 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB` : `${(n / 1e9).toFixed(1)} GB`);

/** the one library of the page */
export const library = new Library();
