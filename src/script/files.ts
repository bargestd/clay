// A project's scripts (docs/research/studio D9): its files in projects/<id>/scripts, fetched as they are and run by the browser. A world
// says which script is on what; that name is only ever one of these files, so whoever may place things but not write scripts cannot make
// a page run anything else.
import { versionOf } from '../data/editFile';
import { project } from '../data/project';

export interface Prop { type: 'number' | 'text' | 'yes' | 'color' | 'choice' | 'thing'; start: unknown; label?: string; hint?: string; min?: number; max?: number; step?: number; unit?: string; list?: string[] }
/** a script put on something: its file, which of the file's (none: the one for things), what was set for it */
export interface On { file: string; name?: string; props?: Record<string, number | string | boolean> }
export interface Kind { props: Record<string, Prop>; /** for things: made with new; for blocks: its functions */ what: unknown }
export interface Loaded { file: string; /** the version this is */ n: number; /** as it is written, where that was read (the editor) */ text?: string; thing: Kind | null; blocks: Record<string, Kind>; bad: unknown }

export const FILE = /^[a-z0-9][a-z0-9-]{0,59}\.(js|rs)$/;
const TYPES = new Set(['number', 'text', 'yes', 'color', 'choice', 'thing']), KIND = Symbol.for('clay.kind');
const at = (file = ''): string => `${project().root}scripts${file && `/${file}`}`;

export async function listScripts(): Promise<string[]> {
  const r = await fetch(at(), { cache: 'no-store' });
  if (!r.ok) throw new Error(await r.text() || `the scripts could not be read (${r.status})`);
  return (await r.json() as string[]).filter((f) => FILE.test(f));
}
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
/** what the compiler said of a script in Rust. Built, what runs is new; not, what was built before goes on */
export async function buildScript(file: string): Promise<{ ok: boolean; wrong: { level: string; text: string; line?: number }[] }> {
  const r = await fetch(`${at(file)}/build`, { method: 'POST' });
  if (!r.ok) throw new Error(await r.text() || `not built (${r.status})`);
  return await r.json() as Awaited<ReturnType<typeof buildScript>>;
}
export const dropScript = (file: string, onto: string): Promise<void> => dropText(at(file), onto);

const propsOf = (o: unknown): Record<string, Prop> => Object.fromEntries(Object.entries((o ?? {}) as Record<string, Prop>).filter(([, p]) => p && TYPES.has(p.type)));
/** how a script is brought in: as it is. The editor puts its own here, with a count in each loop (src/editor/scripts/guard.ts; ./limit.ts). Of one in
 *  Rust: what it was built to, before it is run, and each that is made of it */
export const bring: { js(file: string, url: string): Promise<{ m: Record<string, unknown>; text?: string }>; rust?(b: ArrayBuffer): Promise<BufferSource>; made?(of: WebAssembly.Exports): void } = { js: async (_, url) => ({ m: await import(/* @vite-ignore */ url) as Record<string, unknown> }) };
const loaded = new Map<string, Promise<Loaded>>();
let made = 0;
/** a script ready to run, once a version of it; what is wrong with one that cannot be is in `bad` */
export function loadScript(file: string): Promise<Loaded> {
  let l = loaded.get(file);
  if (!l) {
    const n = ++made, out: Loaded = { file, n, thing: null, blocks: {}, bad: null };
    l = (async () => {
      try {
        if (!FILE.test(file)) throw new Error('not one of this project\'s scripts');
        if (file.endsWith('.rs')) { const { native } = await import('./native'), k = await native(file, `${at(file.replace(/rs$/, 'wasm'))}?n=${Date.now()}-${n}`); out.thing = { props: propsOf(k.props), what: k.what }; return out; }
        const { m, text } = await bring.js(file, `${at(file)}?n=${Date.now()}-${n}`);
        out.text = text;
        for (const [k, v] of Object.entries(m)) {
          const kind = (v as { [KIND]?: string } | null)?.[KIND], props = propsOf((v as { props?: unknown } | null)?.props);
          if (kind === 'thing' && k === 'default') out.thing = { props, what: v };
          else if (kind === 'block') out.blocks[k] = { props, what: v };
        }
        if (!out.thing && !Object.keys(out.blocks).length) throw new Error('nothing to run in it: it needs “export default class … extends Script” or “export const … = onBlock({ … })”');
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
export function valuesOf(kind: Kind, set: On['props']): Record<string, unknown> {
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
  const m = /\/scripts\/([a-z0-9-]+\.js)[^\s:)]*:(\d+)/.exec(e instanceof Error ? (e.stack ?? '').replace(/^\s*(at )?\$clay_*[ @].*$/gm, '') : '');
  return m && { file: m[1], line: +m[2] };
}
