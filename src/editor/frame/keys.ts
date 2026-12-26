// The keymap (Kobina, 26 Dec 2026: "in our current app we don't have settings: we need it. settings for keymap"): every
// action that has a key or could have one, today's key as it came, and what a person set instead, kept in this browser.
// The hotkeys (vendor/sculptor/state/bootstrap.ts) ask it which action a press is; the toolbox, the menus and the
// tooltips show the same keys (src/editor/toolKeys.ts TOOL_KEYS is kept in step), so a key changed is changed everywhere.
import { create } from 'zustand';
import { MOD, TOOL_KEYS } from '../toolKeys';
import { allTools, familyOf, toolInfo } from './tools';

export interface Command { id: string; name: string; group: string; key: string }
/** the actions that are not tools; what each does is run by ./commands.ts */
const COMMANDS: Command[] = [
  { id: 'save', name: 'Save', group: 'Work', key: '⌘S' },
  { id: 'undo', name: 'Undo', group: 'Work', key: '⌘Z' },
  { id: 'redo', name: 'Redo', group: 'Work', key: '⇧⌘Z' },
  { id: 'duplicate', name: 'Duplicate', group: 'Work', key: '⌘D' },
  { id: 'delete', name: 'Delete', group: 'Work', key: 'Del' },
  { id: 'find', name: 'Find any tool', group: 'Getting about', key: '⌘K' },
  { id: 'list', name: 'Show or hide the list', group: 'Getting about', key: '⌘\\' },
  { id: 'settings', name: 'Settings', group: 'Getting about', key: '⌘,' },
  { id: 'assets', name: 'Assets', group: 'Getting about', key: '' },
  { id: 'sounds', name: 'Sounds', group: 'Getting about', key: '' },
  { id: 'soundview', name: 'Show sound', group: 'City', key: '⇧L' },
  { id: 'blocks', name: 'City blocks', group: 'City', key: 'G' },
  { id: 'isolate', name: 'Isolate the picked blocks', group: 'City', key: 'I' },
  { id: 'smaller', name: 'Smaller brush', group: 'City', key: '[' },
  { id: 'bigger', name: 'Bigger brush', group: 'City', key: ']' },
  { id: 'orbit', name: 'Orbit', group: 'Camera', key: 'O' },
  { id: 'pan', name: 'Pan', group: 'Camera', key: 'H' },
  { id: 'fly', name: 'Fly', group: 'Camera', key: '' },
];
/** keys held by the flight, the browser's own chords and the path tools: shown in the keymap, not for changing */
export const FIXED: { name: string; key: string }[] = [
  { name: 'Fly forward, back, left, right', key: 'W X A D' }, { name: 'Fly up, down', key: 'Space Q' }, { name: 'Fly to a place', key: '/' },
  { name: 'Join the picked nodes', key: 'J' }, { name: 'Break a line at the picked nodes', key: '⌘K' }, { name: 'Zoom in, out, all', key: '⌘+ ⌘− ⌘0' },
  { name: 'Frame what is picked', key: '⇧⌘0' }, { name: 'Let go of everything', key: 'Esc' }, { name: 'Open or close Clay', key: 'T' },
];
const HELD = new Set(['W', 'X', 'A', 'D', 'Q', 'Space', '/', 'J', '⌘+', '⌘−', '⌘0', '⇧⌘0', 'Esc', 'T', 'N']);
/** what the browser keeps for itself */
const OWN = /^(⌘[WTNQRL]|⇧⌘[TNW])$/;

const TOOL_FIRST: Record<string, string> = { ...TOOL_KEYS } as Record<string, string>;
const KEY = 'accra.keys.v1';
const read = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string>; } catch { return {}; } };
/** what was set, by action (`tool:<id>` for a tool): '' is no key */
export const useKeys = create<{ set: Record<string, string> }>(() => ({ set: read() }));

export const firstKey = (at: string): string => (at.startsWith('tool:') ? TOOL_FIRST[at.slice(5)] ?? '' : COMMANDS.find((c) => c.id === at)?.key ?? '');
export const keyOf = (at: string): string => useKeys.getState().set[at] ?? firstKey(at);
/** a key as this machine's keyboard says it */
export const shown = (k: string): string => (MOD === '⌘' ? k : k.replace(/⇧/g, 'Shift+').replace(/⌥/g, 'Alt+').replace(/⌘/g, 'Ctrl+'));

export interface Binding { at: string; name: string; group: string; icon?: string; key: string }
export function bindings(): Binding[] {
  const tools = allTools().filter((id) => id !== 'blocks').map((id) => {
    const t = toolInfo(id), f = familyOf(id);
    return { at: `tool:${id}`, name: t.name, group: f ? f.family : 'Tools', icon: t.icon, key: keyOf(`tool:${id}`) };
  });
  return [...COMMANDS.map((c) => ({ at: c.id, name: c.name, group: c.group, key: keyOf(c.id) })), ...tools];
}

let byKey = new Map<string, string>();
/** the tools' shown keys and the look-up, made again from what is set */
function apply(): void {
  byKey = new Map();
  for (const b of bindings()) {
    if (b.at.startsWith('tool:')) {
      const id = b.at.slice(5) as keyof typeof TOOL_KEYS;
      if (b.key) TOOL_KEYS[id] = shown(b.key); else delete TOOL_KEYS[id];
    }
    if (b.key && !byKey.has(b.key)) byKey.set(b.key, b.at);
  }
}
function keep(set: Record<string, string>): void {
  useKeys.setState({ set });
  apply();
  try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* private mode */ }
}
/** once the tools are registered */
export const installKeys = apply;

/** why a key cannot be given, or the actions that have it now */
export function clash(at: string, key: string): { why?: string; with: Binding[] } {
  if (OWN.test(key)) return { why: `The browser keeps ${shown(key)} for itself`, with: [] };
  if (HELD.has(key)) return { why: `${shown(key)} is held by the flight and the view`, with: [] };
  return { with: bindings().filter((b) => b.at !== at && b.key === key) };
}
export function setKey(at: string, key: string, take: readonly string[] = []): void {
  const s = { ...useKeys.getState().set };
  for (const t of take) { if (firstKey(t) === '') delete s[t]; else s[t] = ''; }
  if (key === firstKey(at)) delete s[at]; else s[at] = key;
  keep(s);
}
export const resetKeys = (): void => keep({});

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
