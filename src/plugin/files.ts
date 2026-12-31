// A project's plugins (docs/research/studio D10): projects/<id>/plugins/<who.what>/plugin.json and main.js, and allowed.json, in which an
// admin or an owner says which run, whether one is trusted, and what each was allowed. Allowed is what was asked for then: a plugin that
// asks for more later waits until that is allowed too.
import { project } from '../data/project';
import { dropText, readText, writeText } from '../script/files';

export const API = 1;
export const MAY = { 'world:read': 'See what is placed in the world', 'world:edit': 'Add, change and remove things in the world', 'assets:add': 'Add models to the project' } as const;
export type May = keyof typeof MAY;
export interface PluginFile { id: string; name: string; version: string; about: string; permissions: May[]; network: string[] }
export interface Allowed { on: boolean; trusted?: boolean; may: string[]; network: string[] }
export type AllowedList = Record<string, Allowed>;

const PART = '[a-z0-9][a-z0-9-]{0,39}';
export const PLUGIN = new RegExp(`^${PART}\\.${PART}$`);
const HOST = /^(?=.{4,100}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;
/** not a machine on somebody's own network, whatever it is called */
const INSIDE = /(^|\.)(local|localhost|internal|lan|home|test)$/;

/** what plugin.json says, or why it cannot be used */
export function readManifest(text: string, id: string): PluginFile {
  let j: Record<string, unknown>;
  try { j = JSON.parse(text) as Record<string, unknown>; } catch (e) { throw new Error(`plugin.json cannot be read: ${(e as Error).message}`); }
  if (!j || typeof j !== 'object') throw new Error('plugin.json is not an object');
  const str = (k: string, most: number): string => { const v = j[k]; if (typeof v !== 'string' || !v.trim() || v.length > most) throw new Error(`plugin.json needs “${k}”, up to ${most} letters`); return v.trim(); };
  const list = (k: string): string[] => { const v = j[k] ?? []; if (!Array.isArray(v) || v.length > 20 || v.some((x) => typeof x !== 'string')) throw new Error(`“${k}” in plugin.json is a list of texts`); return [...new Set(v as string[])]; };
  if (str('id', 81) !== id) throw new Error(`plugin.json says it is ${String(j.id)}, and its folder says ${id}`);
  if (String(j.api) !== String(API)) throw new Error(`it is made for version ${String(j.api)} of what plugins can do, and this Clay has ${API}`);
  const version = str('version', 30), permissions = list('permissions'), network = list('network');
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('“version” in plugin.json is three numbers: 1.0.0');
  for (const p of permissions) if (!Object.hasOwn(MAY, p)) throw new Error(`there is no permission “${p}”: ${Object.keys(MAY).join(', ')}`);
  for (const h of network) if (!HOST.test(h) || INSIDE.test(h)) throw new Error(`“${h}” is not the name of a site: write it as api.example.com`);
  return { id, name: str('name', 60), version, about: typeof j.about === 'string' ? j.about.slice(0, 300) : '', permissions: permissions as May[], network };
}
/** all it asks for was allowed */
export const covers = (a: Allowed | undefined, m: PluginFile): boolean => !!a && m.permissions.every((p) => a.may.includes(p)) && m.network.every((h) => a.network.includes(h));

export const at = (path = ''): string => `/__projects/${project().id}/plugins${path && `/${path}`}`;
export async function listPlugins(): Promise<string[]> {
  const r = await fetch(at(), { cache: 'no-store' });
  if (!r.ok) throw new Error(await r.text() || `the plugins could not be read (${r.status})`);
  return (await r.json() as string[]).filter((x) => PLUGIN.test(x));
}
export const readPart = (path: string): Promise<{ text: string; v: string } | null> => readText(at(path));
export const writePart = (path: string, text: string, onto: string): Promise<string> => writeText(at(path), text, onto);
export const dropPart = (path: string, onto: string): Promise<void> => dropText(at(path), onto);

export async function readAllowed(): Promise<{ list: AllowedList; v: string }> {
  const f = await readPart('allowed.json');
  if (!f) return { list: {}, v: '' };
  const j = JSON.parse(f.text) as Record<string, Partial<Allowed>>, texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return { v: f.v, list: Object.fromEntries(Object.entries(j).filter(([k]) => PLUGIN.test(k)).map(([k, a]) => [k, { on: a.on === true, trusted: a.trusted === true, may: texts(a.may), network: texts(a.network) }])) };
}
