// The keymap (Kobina, 26 Dec 2026: "in our current app we don't have settings: we need it. settings for keymap"): every
// action that has a key or could have one (./keyTable.ts; the city's tools, ./tools.ts), today's key as it came, and what a person set instead, kept in this browser.
// The hotkeys (vendor/sculptor/state/bootstrap.ts) ask it which action a press is; the toolbox, the menus and the
// tooltips show the same keys (src/editor/toolKeys.ts TOOL_KEYS is kept in step), so a key changed is changed everywhere.
// The other editors' own keys are changed here too, and heard through ./docKeys.ts.
import { create } from 'zustand';
import { MOD, TOOL_KEYS } from '../toolKeys';
import { CITY_ACTIONS, CITY_BLENDER, DOC_ACTIONS, EVERYWHERE, FIXED, type Action, type DocScope } from './keyTable';
import { allTools, familyOf, toolInfo } from './tools';

/** the set the keys start from */
export type Preset = 'clay' | 'blender';
/** where an action works: everywhere, in the city, in one of the other editors */
export type Scope = 'all' | 'world' | DocScope;
export const SCOPES: Record<Exclude<Scope, 'all'>, string> = { world: 'City', model: 'Model', vehicle: 'Vehicle', person: 'Person', blocks: 'City blocks', graph: 'Graph' };
/** whether two places' keys can meet */
export const near = (a: Scope, b: Scope): boolean => a === b || a === 'all' || b === 'all';

const HELD = new Set(['W', 'X', 'A', 'D', 'Q', 'Space', '/', 'J', '⌘+', '⌘−', '⌘0', '⇧⌘0', 'T', 'N']);
/** what the browser keeps for itself */
const OWN = /^(⌘[WTNQR]|⇧⌘[TNW])$/;

const TOOL_FIRST: Record<string, string> = { ...TOOL_KEYS } as Record<string, string>;
const KEY = 'accra.keys.v1', FROM = 'accra.keys.from.v1';
const stored = <T,>(k: string, or: T): T => { try { return (JSON.parse(localStorage.getItem(k) ?? 'null') as T | null) ?? or; } catch { return or; } };
/** what was set, by action (`tool:<id>` a tool of the city's, `model:<id>` one of the model editor's…; '' is no key), and
 *  the set the rest come from: `model` the model editor's own choice of it, which its options bar has too */
export const useKeys = create<{ set: Record<string, string>; preset: Preset; model: Preset }>(() => ({ set: stored(KEY, {}), ...stored(FROM, { preset: 'clay' as Preset, model: 'clay' as Preset }) }));

const docAt = (at: string): [DocScope, string] | null => { const i = at.indexOf(':'), s = at.slice(0, i); return i > 0 && s in DOC_ACTIONS ? [s as DocScope, at.slice(i + 1)] : null; };
export const presetNow = (scope: Scope): Preset => { const s = useKeys.getState(); return scope === 'model' ? s.model : s.preset; };
const came = (a: Action | undefined, mode: Preset): string => (a ? (mode === 'blender' ? a.b : undefined) ?? a.k : '');
/** the key an action came with, in the set in use */
export function firstKey(at: string, mode?: Preset): string {
  const d = docAt(at);
  if (d) return came(DOC_ACTIONS[d[0]].find((a) => a.id === d[1]), mode ?? presetNow(d[0]));
  const m = mode ?? presetNow('world');
  if (at.startsWith('tool:')) return (m === 'blender' ? CITY_BLENDER[at] : undefined) ?? TOOL_FIRST[at.slice(5)] ?? '';
  return came(EVERYWHERE.find((a) => a.id === at) ?? CITY_ACTIONS.find((a) => a.id === at), m);
}
export const keyOf = (at: string, mode?: Preset): string => useKeys.getState().set[at] ?? firstKey(at, mode);
/** whether an editor's keys are other than its own handler has them */
export function keysChanged(scope: DocScope, mode: Preset): boolean {
  const set = useKeys.getState().set;
  // (the model editor has Blender's keys of its own)
  if (scope !== 'model' && mode === 'blender' && DOC_ACTIONS[scope].some((a) => a.b !== undefined)) return true;
  for (const k in set) if (k.startsWith(`${scope}:`) || EVERYWHERE.some((a) => a.inDocs && a.id === k)) return true;
  return false;
}
/** a key as this machine's keyboard says it */
export const shown = (k: string): string => (MOD === '⌘' ? k : k.replace(/⇧/g, 'Shift+').replace(/⌥/g, 'Alt+').replace(/⌘/g, 'Ctrl+'));

export interface Binding { at: string; name: string; scope: Scope; group: string; icon?: string; key: string }
export function bindings(): Binding[] {
  const row = (scope: Scope, pre = '') => (a: Action): Binding => ({ at: pre + a.id, name: a.name, scope, group: a.group, icon: a.icon, key: keyOf(pre + a.id) });
  const tools = allTools().filter((id) => id !== 'blocks').map((id): Binding => {
    const t = toolInfo(id), f = familyOf(id);
    return { at: `tool:${id}`, name: t.name, scope: 'world', group: f ? f.family : 'Tools', icon: t.icon, key: keyOf(`tool:${id}`) };
  });
  return [...EVERYWHERE.map(row('all')), ...CITY_ACTIONS.map(row('world')), ...tools,
    ...(Object.keys(DOC_ACTIONS) as DocScope[]).flatMap((s) => DOC_ACTIONS[s].map(row(s, `${s}:`)))];
}

let byKey = new Map<string, string>();
/** the city's tools' shown keys and the look-up, made again from what is set */
function apply(): void {
  byKey = new Map();
  for (const b of bindings()) {
    if (b.scope !== 'all' && b.scope !== 'world') continue;
    if (b.at.startsWith('tool:')) {
      const id = b.at.slice(5) as keyof typeof TOOL_KEYS;
      if (b.key) TOOL_KEYS[id] = shown(b.key); else delete TOOL_KEYS[id];
    }
    if (b.key && !byKey.has(b.key)) byKey.set(b.key, b.at);
  }
}
function keep(p: Partial<{ set: Record<string, string>; preset: Preset; model: Preset }>): void {
  // (a new object each time: what shows a key looks at `set`)
  useKeys.setState({ set: { ...useKeys.getState().set }, ...p });
  apply();
  const s = useKeys.getState();
  try { localStorage.setItem(KEY, JSON.stringify(s.set)); localStorage.setItem(FROM, JSON.stringify({ preset: s.preset, model: s.model })); } catch { /* private mode */ }
}
/** once the tools are registered */
export const installKeys = apply;

/** why a key cannot be given, or the actions that have it now */
export function clash(at: string, key: string): { why?: string; with: Binding[] } {
  const all = bindings(), scope = all.find((b) => b.at === at)?.scope ?? 'world';
  if (OWN.test(key)) return { why: `The browser keeps ${shown(key)} for itself`, with: [] };
  if (HELD.has(key) && near(scope, 'world')) return { why: `${shown(key)} is held by the flight and the view`, with: [] };
  const fixed = near(scope, 'world') ? undefined : FIXED[scope as DocScope].find((f) => f[1].includes(key));
  if (fixed) return { why: `${shown(key)} is ${fixed[0]}`, with: [] };
  return { with: all.filter((b) => b.at !== at && b.key === key && near(b.scope, scope)) };
}
const put = (s: Record<string, string>, at: string, key: string): void => { if (key === firstKey(at)) delete s[at]; else s[at] = key; };
export function setKey(at: string, key: string, take: readonly string[] = []): void {
  const s = { ...useKeys.getState().set };
  for (const t of take) put(s, t, '');
  put(s, at, key);
  keep({ set: s });
}
export const resetKeys = (): void => keep({ set: {} });
/** the set the keys start from, everywhere; what a person set stays */
export const setPreset = (preset: Preset): void => keep({ preset, model: preset });
/** the model editor's alone (its options bar) */
export const setModelPreset = (model: Preset): void => keep({ model });

/** the keymap as a file, and one read back (why not, where it is not one) */
export const keysFile = (): string => { const s = useKeys.getState(); return JSON.stringify({ clayKeymap: 1, preset: s.preset, model: s.model, keys: s.set }, null, 2); };
export function readKeysFile(text: string): string | null {
  let f: { clayKeymap?: unknown; preset?: unknown; model?: unknown; keys?: unknown };
  try { f = JSON.parse(text) as typeof f; } catch { return 'That file is not a keymap'; }
  if (f?.clayKeymap !== 1 || !f.keys || typeof f.keys !== 'object') return 'That file is not a keymap';
  const known = new Set(bindings().map((b) => b.at)), preset = (x: unknown): Preset => (x === 'blender' ? 'blender' : 'clay');
  keep({ set: Object.fromEntries(Object.entries(f.keys).filter(([k, v]) => known.has(k) && typeof v === 'string')) as Record<string, string>, preset: preset(f.preset), model: preset(f.model) });
  return null;
}

/** a press, as the keymap writes it ('⇧⌘Z', 'P', 'Del'): '' for a modifier alone */
export function comboOf(e: { key: string; code: string; altKey: boolean; shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }): string {
  if (/^(Shift|Control|Alt|Meta|CapsLock|Dead)$/.test(e.key)) return '';
  const named: Record<string, string> = { Delete: 'Del', Backspace: 'Del', ' ': 'Space', Enter: '↵', Tab: '⇥', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', '-': '−', Escape: 'Esc' };
  // (with Alt held a Mac types another letter: the key itself is what counts)
  const k = /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : e.altKey && /^Key/.test(e.code) ? e.code[3] : named[e.key] ?? e.key;
  const sign = k.length === 1 && /[^A-Z0-9]/.test(k);
  return (e.altKey ? '⌥' : '') + (e.shiftKey && !sign ? '⇧' : '') + (e.metaKey || e.ctrlKey ? '⌘' : '') + k;
}
export const actionOf = (combo: string): string | undefined => byKey.get(combo) ?? (combo === '⌘Y' ? 'redo' : undefined);
