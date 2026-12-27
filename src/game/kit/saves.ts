// Saved games, kept in this browser under a slot's name. What is in one: the player, the vehicles of the game, each
// graph's variables marked "save" (what the worker has: protocol.ts SaveState), and what a system of the page adds with
// `savesToo` (the hour and the weather: src/main.ts). "auto" is the slot the game writes by itself.
//
// A record has a version. When what is kept changes shape, SAVE_V goes up by one and `UP` gets the step that turns the
// last version into the new one, so an old save still loads.
import type { SaveState } from './protocol';

export const SAVE_V = 1, AUTO = 'auto';
export interface SaveFile {
  v: number; slot: string;
  /** when, where (as the map calls it) */
  at: number; place: string;
  state: SaveState;
  /** what each system of the page added, under its name */
  page: Record<string, unknown>;
}
const UP: Record<number, (s: SaveFile) => SaveFile> = {
  // 1: (s) => ({ ...s, v: 2, ... })
};
const KEY = 'accra.save.';

/** a system of the page with something to keep: `take` gives it, `put` gets it back */
const more = new Map<string, { take(): unknown; put(v: unknown): void }>();
export function savesToo(name: string, take: () => unknown, put: (v: never) => void): void { more.set(name, { take, put: put as (v: unknown) => void }); }
export const pageState = (): Record<string, unknown> => Object.fromEntries([...more].map(([k, m]) => [k, m.take()]));
export function putPage(p: Record<string, unknown>): void { for (const [k, v] of Object.entries(p)) more.get(k)?.put(v); }

export function readSave(slot: string): SaveFile | null {
  try {
    let s = JSON.parse(localStorage.getItem(KEY + slot) ?? 'null') as SaveFile | null;
    // (one from a newer build than this: left alone, not guessed at)
    if (!s || !(s.v >= 1) || s.v > SAVE_V) return null;
    while (s.v < SAVE_V) { const up: ((s: SaveFile) => SaveFile) | undefined = UP[s.v]; if (!up) return null; s = up(s); }
    return s;
  } catch { return null; }
}
export function saves(): SaveFile[] {
  const out: SaveFile[] = [];
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith(KEY)) { const s = readSave(k.slice(KEY.length)); if (s) out.push(s); } } } catch { /* private window */ }
  return out.sort((a, b) => b.at - a.at);
}
const subs = new Set<() => void>();
export function onSaves(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; }
/** why it could not be kept, or null */
export function writeSave(s: SaveFile): string | null {
  try { localStorage.setItem(KEY + s.slot, JSON.stringify(s)); } catch { return 'this browser would not keep it (its storage is full, or this is a private window)'; }
  for (const f of subs) f();
  return null;
}
export function dropSave(slot: string): void { try { localStorage.removeItem(KEY + slot); } catch { /* private window */ } for (const f of subs) f(); }
export const slotName = (slot: string): string => (slot === AUTO ? 'Saved by itself' : slot);
