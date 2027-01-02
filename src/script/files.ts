// A project's scripts (docs/research/studio D9): its files in projects/<id>/scripts (the city's in public/edits/scripts), fetched as they are and run by the browser. A world
// says which script is on what; that name is only ever one of these files, so whoever may place things but not write scripts cannot make
// a page run anything else.
import { versionOf } from '../data/editFile';
import { project } from '../data/project';

export interface Prop { type: 'number' | 'text' | 'yes' | 'color' | 'choice' | 'thing'; start: unknown; label?: string; hint?: string; min?: number; max?: number; step?: number; unit?: string; list?: string[] }
/** a script put on something: its file, which of the file's (none: the one for things), what was set for it */
export interface On { file: string; name?: string; props?: Record<string, number | string | boolean> }
export interface Kind { /** what it is put on */ for: 'thing' | 'block' | 'area' | 'game'; props: Record<string, Prop>; /** for things: made with new; for the rest: its functions */ what: unknown }
export interface Loaded { file: string; /** the version this is */ n: number; /** as it is written, where that was read (the editor) */ text?: string; thing: Kind | null; blocks: Record<string, Kind>; /** systems of its own for the engine (src/systems), by their names: which door each is for */ systems: Record<string, { for: string; props: Record<string, Prop>; what: unknown }>; bad: unknown }
/** what a script may make one of its own of */
export const SYSTEMS = new Set(['sky', 'clouds', 'weather']);

/** a script's name is its path from the folder of scripts: move.js, or enemies/move.js */
export const FILE = /^(?:[a-z0-9][a-z0-9-]{0,59}\/){0,7}[a-z0-9][a-z0-9-]{0,59}\.(js|rs|zig|cpp)$/;
export const FOLDER = /^(?:[a-z0-9][a-z0-9-]{0,59}\/){0,6}[a-z0-9][a-z0-9-]{0,59}$/;
/** without the folders it is in; and those folders, with a stroke at the end ('' where it is in none) */
export const lastOf = (file: string): string => file.slice(file.lastIndexOf('/') + 1);
export const folderOf = (file: string): string => file.slice(0, file.lastIndexOf('/') + 1);
/** where the folder of scripts itself is, for what a script takes in */
export const scriptsAt = (): string => new URL(`${at()}/`, location.href).pathname;
/** it is not run as it is written: it is built (clay-host's native.rs), and what it was built to lies beside it */
export const isBuilt = (file: string): boolean => /\.(rs|zig|cpp)$/.test(file);
export const wasmOf = (file: string): string => file.replace(/\.\w+$/, '.wasm');
/** of a file that is built, what it is called where that is said */
export const langName = (file: string): string => (file.endsWith('.rs') ? 'Rust' : file.endsWith('.zig') ? 'Zig' : file.endsWith('.cpp') ? 'C++' : 'JavaScript');
const TYPES = new Set(['number', 'text', 'yes', 'color', 'choice', 'thing']), KIND = Symbol.for('clay.kind');
const at = (file = ''): string => `${project().scripts}${file && `/${file}`}`;

/** the scripts, and the folders they can be in */
export async function listAll(): Promise<{ files: string[]; folders: string[] }> {
  const r = await fetch(at(), { cache: 'no-store' });
  if (!r.ok) throw new Error(await r.text() || `the scripts could not be read (${r.status})`);
  const l = await r.json() as string[];
  return { files: l.filter((f) => FILE.test(f)), folders: l.filter((f) => f.endsWith('/')).map((f) => f.slice(0, -1)).filter((f) => FOLDER.test(f)) };
}
export const listScripts = async (): Promise<string[]> => (await listAll()).files;
const folders = async (what: object): Promise<void> => { const r = await fetch(at(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(what) }); if (!r.ok) throw new Error(await r.text() || `not done (${r.status})`); };
export const makeFolder = (folder: string): Promise<void> => folders({ folder });
/** only once nothing is in it */
export const dropFolder = (drop: string): Promise<void> => folders({ drop });
/** a script or a folder, to another name or another folder; never over one that is there */
export const moveOnDisk = (move: string, to: string): Promise<void> => folders({ move, to });
/** a file's text, and the version that is; null: there is none */
export async function readText(url: string): Promise<{ text: string; v: string } | null> {
  const r = await fetch(url, { cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(await r.text());
  const text = await r.text();
  return { text, v: await versionOf(text) };
}
export class Newer extends Error {}
/** kept onto the version it was read at (none: a new one); the version it is now */
export async function writeText(url: string, text: string, onto: string): Promise<string> {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain', 'x-onto': onto }, body: text });
  if (r.status === 409) throw new Newer('Somebody else changed it since');
  if (!r.ok) throw new Error(await r.text() || `not saved (${r.status})`);
  return versionOf(text);
}
export async function dropText(url: string, onto: string): Promise<void> {
  const r = await fetch(url, { method: 'DELETE', headers: { 'x-onto': onto } });
  if (r.status === 409) throw new Newer('Somebody else changed it since');
  if (!r.ok && r.status !== 404) throw new Error(await r.text() || `not deleted (${r.status})`);
}
export async function readScript(file: string): Promise<{ text: string; v: string }> {
  const t = await readText(at(file));
  if (!t) throw new Error(`There is no ${file} any more`);
  return t;
}
export const writeScript = (file: string, text: string, onto: string): Promise<string> => writeText(at(file), text, onto);
/** what the compiler said of a script that is built. Built, what runs is new; not, what was built before goes on */
export async function buildScript(file: string): Promise<{ ok: boolean; wrong: { level: string; text: string; line?: number }[] }> {
  const r = await fetch(`${at(file)}/build`, { method: 'POST' });
  if (!r.ok) throw new Error(await r.text() || `not built (${r.status})`);
  return await r.json() as Awaited<ReturnType<typeof buildScript>>;
}
/** the programs of the computer this runs on that a script can be opened in; null: whoever asks is not at it */
export async function appsHere(): Promise<string[] | null> {
  try { const r = await fetch(`${import.meta.env.BASE_URL}__apps`, { cache: 'no-store' }); return r.ok && /json/.test(r.headers.get('content-type') ?? '') ? await r.json() as string[] : null; } catch { return null; }
}
const away = async (url: string, body: string): Promise<void> => { const r = await fetch(url, { method: 'POST', body }); if (!r.ok) throw new Error(await r.text() || `not opened (${r.status})`); };
/** in another program (none named: the one this computer has for text) */
export const openIn = (file: string, app: string): Promise<void> => away(`${at(file)}/open`, app);
export const showFolder = (file: string): Promise<void> => away(`${at(file)}/folder`, '');
export const dropScript = (file: string, onto: string): Promise<void> => dropText(at(file), onto);

const propsOf = (o: unknown): Record<string, Prop> => Object.fromEntries(Object.entries((o ?? {}) as Record<string, Prop>).filter(([, p]) => p && TYPES.has(p.type)));
/** how a script is brought in: as it is. The editor puts its own here, with a count in each loop (src/editor/scripts/guard.ts; ./limit.ts). Of one that
 *  is built: what it was built to, before it is run, each that is made of it, and the line of the script a fall in it was at (0: not known) */
export const bring: { js(file: string, url: string): Promise<{ m: Record<string, unknown>; text?: string }>; built?(b: ArrayBuffer): Promise<BufferSource>; made?(of: WebAssembly.Exports): void; line?(of: WebAssembly.Module, stack: string): number } = { js: async (_, url) => ({ m: await import(/* @vite-ignore */ url) as Record<string, unknown> }) };
const loaded = new Map<string, Promise<Loaded>>();
let made = 0;
/** a script ready to run, once a version of it; what is wrong with one that cannot be is in `bad` */
export function loadScript(file: string): Promise<Loaded> {
  let l = loaded.get(file);
  if (!l) {
    const n = ++made, out: Loaded = { file, n, thing: null, blocks: {}, systems: {}, bad: null };
    l = (async () => {
      try {
        if (!FILE.test(file)) throw new Error('not one of this project\'s scripts');
        if (isBuilt(file)) { const { native } = await import('./native'), k = await native(file, `${at(wasmOf(file))}?n=${Date.now()}-${n}`), kind: Kind = { for: k.block ? k.for ?? 'block' : 'thing', props: propsOf(k.props), what: k.what }; if (k.block) out.blocks[k.block] = kind; else out.thing = kind; return out; }
        const { m, text } = await bring.js(file, `${at(file)}?n=${Date.now()}-${n}`);
        out.text = text;
        for (const [k, v] of Object.entries(m)) {
          const kind = (v as { [KIND]?: string } | null)?.[KIND], props = propsOf((v as { props?: unknown } | null)?.props);
          if (kind === 'thing' && k === 'default') out.thing = { for: kind, props, what: v };
          else if (kind === 'block' || kind === 'area' || kind === 'game') out.blocks[k] = { for: kind, props, what: v };
          else if (kind && SYSTEMS.has(kind)) out.systems[k] = { for: kind, props, what: v };
        }
        if (!out.thing && !Object.keys(out.blocks).length && !Object.keys(out.systems).length) throw new Error('nothing to run in it: it needs “export default class … extends Script” or “export const … = onGame({ … })” (or onArea, onBlock)');
      } catch (e) { out.bad = e; }
      return out;
    })();
    loaded.set(file, l);
  }
  return l;
}
export const forgetScript = (file: string): void => { loaded.delete(file); };
export const kindOf = (l: Loaded, on: On): Kind | null => (on.name ? (Object.hasOwn(l.blocks, on.name) ? l.blocks[on.name] : null) : l.thing);
/** what a script is given for its props: what was set where it fits, what the script says otherwise */
export function valuesOf(kind: Pick<Kind, 'props'>, set: On['props']): Record<string, unknown> {
  return Object.fromEntries(Object.entries(kind.props).map(([k, p]) => {
    const v = set && Object.hasOwn(set, k) ? set[k] : undefined;
    const fits = p.type === 'number' ? typeof v === 'number' && Number.isFinite(v) : p.type === 'yes' ? typeof v === 'boolean' : p.type === 'choice' ? !!p.list?.includes(v as string) : typeof v === 'string';
    return [k, fits ? v : p.start];
  }));
}
/** wrong in a script that is not JavaScript, which knows its own line */
export class Placed extends Error { constructor(readonly file: string, readonly line: number, text: string) { super(text); } }
let saying: { file: string; line: number } | null = null;
/** a line for the console, from there */
export function sayFrom(file: string, line: number, text: string): void { saying = { file, line }; try { console.log(text); } finally { saying = null; } }
/** where in the script something went wrong, if that can be told: its file and line */
export function placeOf(e: unknown): { file: string; line: number } | null {
  if (e instanceof Placed) return e.line ? { file: e.file, line: e.line } : null;
  if (saying) return saying;
  // (not where the count of its loops is asked, which is put before its first line: wasm/clay-guard)
  const m = /\/scripts\/((?:[a-z0-9-]+\/)*[a-z0-9-]+\.js)[^\s:)]*:(\d+)/.exec(e instanceof Error ? (e.stack ?? '').replace(/^\s*(at )?\$clay_*[ @].*$/gm, '') : '');
  return m && { file: m[1], line: +m[2] };
}
