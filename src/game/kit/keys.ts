// The keys and the gamepad's buttons, as the player has them (docs/game/kit.md): a system says what it does and which keys do it to begin
// with (`defineKeys`), the player changes them in Settings (the part "keys" of a panel, src/ui/keys.ts), and every prompt names the one it is
// now (`keyText('{key:use}: get in')`). Kept in this browser. What is known to browsers is the place of a key on the board and not what is
// printed on it, so a French keyboard has W A S D where a hand lies; the name shown is the printed one, where the browser tells it.
//
// A system that reads many keys asks `bound`; one that was written for fixed keys keeps them, and takes what was pressed through `asKey`
// once, where it comes in: the key it was made for, or none.
//
// Two things on one key are said and can be swapped, where both can be done at the same time (`where`): R may kick on foot and right a
// vehicle on the road.
//
// Cost: nothing a frame. A key pressed is a map lookup; the maps are made anew when one is changed.
export interface KeyAct {
  id: string;
  label: string;
  /** under which heading it is listed */
  group: string;
  /** when it can be done, a word or more ("foot", "drive"); "all": always. Two that share one cannot share a key */
  where: string;
  /** up to two keys by their place (KeyboardEvent.code), or 'Mouse0' .. 'Mouse4' */
  keys: readonly string[];
  /** a button of the gamepad by its number (standard mapping), -1: none */
  pad?: number;
}
interface Kept { k?: string[]; p?: number }

const KEY = 'clay.keys';
/** the browser's or the engine's own: never one of the game's */
const FIXED = new Set(['Escape', 'F5', 'F11', 'F12']);
const acts = new Map<string, KeyAct>(), subs = new Set<() => void>();
const kept: Record<string, Kept> = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Kept>; } catch { return {}; } })();
let version = 0;

const lower = new Set<string>();
export const keyActs = (): KeyAct[] => [...acts.values()];
/** in the order they are listed in */
export const keyRows = (): KeyAct[] => [...keyActs().filter((a) => !lower.has(a.id)), ...keyActs().filter((a) => lower.has(a.id))];
export const keysVersion = (): number => version;
/** told at each change, and now */
export function onKeys(f: () => void): () => void { subs.add(f); f(); return () => { subs.delete(f); }; }
const told = (): void => { version++; cache.clear(); for (const f of subs) f(); };
/** `after`: listed below what is defined without it, whoever comes first */
export function defineKeys(list: readonly KeyAct[], after = false): void { for (const a of list) { acts.set(a.id, a); if (after) lower.add(a.id); } told(); }

/** the keys of an action as they are now */
export const bound = (id: string): readonly string[] => kept[id]?.k ?? acts.get(id)?.keys ?? [];
/** and its button on the gamepad (-1: none) */
export const boundPad = (id: string): number => kept[id]?.p ?? acts.get(id)?.pad ?? -1;
export const changed = (id?: string): boolean => (id ? !!kept[id] : Object.keys(kept).some((k) => acts.has(k)));
/** is this key one of the action's now */
export const isKey = (code: string, id: string): boolean => bound(id).includes(code);
/** the player gave this key to something it did not come with: whatever else was made for it lets it be */
export const taken = (code: string): boolean => keyActs().some((a) => !a.keys.includes(code) && bound(a.id).includes(code));
/** is it down, of the keys that are */
export function isDown(keys: ReadonlySet<string>, id: string): boolean { for (const k of bound(id)) if (k && keys.has(k)) return true; return false; }

// ---- a system with keys of its own, as it was written
const cache = new Map<string, Map<string, string>>();
/** the key `code` stands for in one of `where`'s actions, as that was first defined; '' where it does nothing there any more, itself where no action ever had it */
export function asKey(code: string, where: string): string {
  let m = cache.get(where);
  if (!m) {
    cache.set(where, (m = new Map()));
    const here = keyActs().filter((a) => a.where === where);
    for (const a of here) for (const k of a.keys) m.set(k, '');
    for (const a of here) bound(a.id).forEach((k, i) => { if (k) m!.set(k, a.keys[i] ?? a.keys[0]!); });
  }
  return m.get(code) ?? code;
}

// ---- changing them
const meets = (a: string, b: string): boolean => { const x = a.split(' '), y = b.split(' '); return x[0] === 'all' || y[0] === 'all' || x.some((w) => y.includes(w)); };
/** what else is done by this key (or this button) at the same time; two that came together to begin with are left together */
export function clashes(id: string, k: string | number): KeyAct[] {
  const me = acts.get(id);
  if (!me) return [];
  const has = (a: KeyAct, v: string | number): boolean => (typeof v === 'number' ? boundPad(a.id) === v : bound(a.id).includes(v));
  const born = (a: KeyAct): boolean => (typeof k === 'number' ? a.pad === k && me.pad === k : a.keys.includes(k) && me.keys.includes(k));
  return keyActs().filter((a) => a.id !== id && meets(a.where, me.where) && has(a, k) && !born(a));
}
function put(id: string, v: Kept): void {
  const a = acts.get(id)!, n = { ...kept[id], ...v };
  if (n.k && n.k.join() === a.keys.join()) delete n.k;
  if (n.p === (a.pad ?? -1)) delete n.p;
  if (n.k || n.p !== undefined) kept[id] = n; else delete kept[id];
}
function keep(): void { try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* a private window: until it is closed */ } told(); }
const trim = (l: string[]): string[] => { while (l.length && !l.at(-1)) l.pop(); return l; };
/** the first or the second key of an action ('' takes it away); false: it cannot be one */
export function setKeyAt(id: string, slot: 0 | 1, code: string): boolean {
  if (!acts.has(id) || FIXED.has(code)) return false;
  const l = [bound(id)[0] ?? '', bound(id)[1] ?? ''];
  // (it was its other one: they change places)
  if (code && l[1 - slot] === code) l[1 - slot] = l[slot]!;
  l[slot] = code; put(id, { k: trim(l) }); keep();
  return true;
}
export function setPad(id: string, button: number): void { if (!acts.has(id)) return; put(id, { p: button }); keep(); }
/** a key that something else has, taken: that one gets what this one had */
export function swapKey(id: string, slot: 0 | 1, code: string): boolean {
  if (!acts.has(id) || FIXED.has(code)) return false;
  const had = bound(id)[slot] ?? '';
  for (const o of clashes(id, code)) put(o.id, { k: trim(bound(o.id).map((k) => (k === code ? (clashes(o.id, had).some((c) => c.id !== id) ? '' : had) : k))) });
  return setKeyAt(id, slot, code);
}
export function swapPad(id: string, button: number): void {
  const had = boundPad(id);
  for (const o of clashes(id, button)) put(o.id, { p: had >= 0 && clashes(o.id, had).some((c) => c.id !== id) ? -1 : had });
  setPad(id, button);
}
/** as they came: one action's, or all of them */
export function resetKeys(id?: string): void { for (const k of id ? [id] : Object.keys(kept)) delete kept[k]; keep(); }

// ---- their names
const NAMES: Record<string, string> = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', Tab: 'Tab', Enter: 'Enter',
  Backspace: 'Backspace', Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down', CapsLock: 'Caps Lock', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`', Minus: '-', Equal: '=', NumpadEnter: 'Num Enter', NumpadAdd: 'Num +', NumpadSubtract: 'Num -',
  Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5' };
const MAC = typeof navigator !== 'undefined' && /Mac|iP(hone|ad)/.test(navigator.platform);
const PADS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'Left stick', 'Right stick', 'Up', 'Down', 'Left', 'Right'];
const PLAYSTATION = ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right'];
/** what is printed on the letters of this keyboard, where the browser says it */
let printed: ReadonlyMap<string, string> | null = null;
const board = typeof navigator !== 'undefined' ? (navigator as unknown as { keyboard?: { getLayoutMap?(): Promise<ReadonlyMap<string, string>> } }).keyboard : undefined;
void board?.getLayoutMap?.().then((m) => { printed = m; told(); }).catch(() => { /* in a frame of another page: the letters as an American board has them */ });
export function keyName(code: string): string {
  if (!code) return 'None';
  if (code.startsWith('Meta')) return MAC ? '⌘' : 'Windows';
  const p = NAMES[code] ? undefined : printed?.get(code);
  return NAMES[code] ?? (p ? p.toUpperCase() : /^(Key|Digit)/.test(code) ? code.replace(/^(Key|Digit)/, '') : code.replace(/^Numpad/, 'Num '));
}
export const padName = (i: number, pad = padNow): string => (i < 0 ? 'None' : (/dualsense|dualshock|054c|playstation/i.test(pad) ? PLAYSTATION : PADS)[i] ?? `Button ${i + 1}`);

/** the gamepad that was touched last, by its name ('': the keys are what is played with) */
let padNow = '';
/** whoever reads the input says which it came from, so that a prompt names a key or a button */
export function playedWith(pad: string): void { if (pad !== padNow) { padNow = pad; version++; } }
/** an action's key, by its name as it is now */
export const nameOf = (id: string): string => (padNow && boundPad(id) >= 0 ? padName(boundPad(id)) : keyName(bound(id)[0] || bound(id)[1] || ''));
/** a prompt with {key:use} in it, with the key's name */
export const keyText = (s: string): string => (s.includes('{key:') ? s.replace(/\{key:([\w.]+)\}/g, (_, id: string) => nameOf(id)) : s);

// ---- one is waited for
let waits: ((code: string | number | null) => void) | null = null;
/** the next key or button goes to `f` and to nobody else; null: nothing any more. Its own Esc gives it up (null) */
export function waitKey(f: ((code: string | number | null) => void) | null): void { waits = f; were = f ? down() : 0; }
/** the gamepads' buttons that are down, a bit each; the ones that were when it was asked for are not the answer */
const down = (): number => { let n = 0; for (const p of navigator.getGamepads?.() ?? []) p?.buttons.forEach((b, i) => { if (b.pressed) n |= 1 << i; }); return n; };
let were = 0;
/** whoever reads the gamepads for a menu (src/game/input.ts menuPad) calls this while one is waited for */
export function hearPads(): void { const now = down(), hit = now & ~were; were = now; if (hit) gotKey(31 - Math.clz32(hit & -hit)); }
export const waiting = (): boolean => waits !== null;
/** a key or a button came: true where it was waited for (src/ui/keys.ts) */
export function gotKey(code: string | number | null): boolean { const f = waits; if (!f) return false; waits = null; f(code); return true; }
