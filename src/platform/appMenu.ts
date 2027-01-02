// The menu bar of the desktop apps. The apps have the places (apps/desktop/menu.json: which menus there are, and each system's own rows); a
// page says what goes in them, as plain rows, and is told which one was chosen. The editor's are in src/editor/frame/appMenu.ts; the start
// page says nothing and has the system's own. In a browser there is no menu bar and nothing here runs.
export interface Row {
  kind: 'do' | 'tick' | 'menu' | 'line';
  id?: string; label?: string;
  /** its key as Clay writes it ('⇧⌘Z', 'M'): shown, never taken from the page */
  key?: string;
  on?: boolean;
  /** why it cannot be chosen now: there only when it cannot */
  off?: string;
  items?: Row[];
}
export type Slots = Record<string, Row[]>;
interface Shell { __clayMenu?: (slots: Slots) => void }
const shell = globalThis as unknown as Shell;
/** this page is in an app with a menu bar */
export const hasMenuBar = (): boolean => !!shell.__clayMenu;

/** a field one types in, where the keys are the text's */
export const inText = (t: Element | null = document.activeElement): t is HTMLElement => t instanceof HTMLElement && (t.isContentEditable || t instanceof HTMLTextAreaElement
  || (t instanceof HTMLInputElement && !/^(range|checkbox|radio|color|button|file)$/.test(t.type)));
/** one with a history of its own, which has its keys itself (src/editor/code) */
const inCode = (t: Element | null = document.activeElement): boolean => !!t?.closest('.cm-editor');

const NAMED: Record<string, [string, string]> = { Del: ['Delete', 'Delete'], Space: [' ', 'Space'], '⇥': ['Tab', 'Tab'], '↵': ['Enter', 'Enter'], '←': ['ArrowLeft', 'ArrowLeft'], '→': ['ArrowRight', 'ArrowRight'], '↑': ['ArrowUp', 'ArrowUp'],
  '↓': ['ArrowDown', 'ArrowDown'], '−': ['-', 'Minus'], '=': ['=', 'Equal'], '+': ['+', 'Equal'], '/': ['/', 'Slash'], '[': ['[', 'BracketLeft'], ']': [']', 'BracketRight'], ',': [',', 'Comma'], '\\': ['\\', 'Backslash'] };
/** a key as if it had been pressed in the page: what a row does whose meaning is the editor's in front */
export function press(combo: string): void {
  const shift = combo.includes('⇧'), alt = combo.includes('⌥'), mod = combo.includes('⌘'), k = combo.replace(/[⇧⌥⌘]/g, ''), mac = /Mac/.test(navigator.platform);
  const [key, code] = NAMED[k] ?? [/^[A-Z]$/.test(k) && !shift ? k.toLowerCase() : k, /^[A-Z]$/.test(k) ? `Key${k}` : /^\d$/.test(k) ? `Digit${k}` : k];
  // (a key with ⌘ goes where one is typing, as it would; a plain one is never typed into a field)
  const to = mod && document.activeElement ? document.activeElement : document.body, o = { key, code, shiftKey: shift, altKey: alt, metaKey: mod && mac, ctrlKey: mod && !mac, bubbles: true, cancelable: true };
  to.dispatchEvent(new KeyboardEvent('keydown', o)); to.dispatchEvent(new KeyboardEvent('keyup', o));
}
/** undo, redo and delete are the text's own while one types */
const TEXT: Record<string, string> = { undo: 'undo', redo: 'redo', del: 'delete' };

/** the menu bar kept as `rows` says: asked again a moment after anything was done, and sent only when something in it is other. `run` does
 *  the one chosen, `combo` says a press as the rows write keys. Gives what to call when something else has changed */
export function keepMenu(rows: () => Slots, run: (id: string) => void, combo: (e: KeyboardEvent) => string): () => void {
  const send = shell.__clayMenu;
  if (!send) return () => {};
  let was = '', waits = 0, keys = new Map<string, string>(), last = '', when = -1e9;
  const say = (again = false): void => {
    waits = 0;
    const s = rows(), t = JSON.stringify(s);
    if (t === was && !again) return;
    was = t; keys = new Map();
    const walk = (l: Row[]): void => { for (const r of l) { if (r.id && r.key) keys.set(r.id, r.key); if (r.items) walk(r.items); } };
    for (const l of Object.values(s)) walk(l);
    send(s);
  };
  const soon = (): void => { waits ||= window.setTimeout(say, 150); };
  addEventListener('keydown', (e) => { if (e.isTrusted) { last = combo(e); when = performance.now(); } }, true);
  addEventListener('clay-menu', (e) => {
    const id = String((e as CustomEvent).detail), own = TEXT[id.slice(id.lastIndexOf('/') + 1)];
    // (a Mac offers a press to the page first, and to the menu when the page did not take it: one the page has seen is not done twice)
    const seen = performance.now() - when < 500 && keys.get(id) === last;
    if (own && inText() && !inCode()) document.execCommand(own);
    else if (own && inCode()) { if (!seen && keys.get(id)) press(keys.get(id)!); }
    else if (!seen) run(id);
    // (the system turns a tick over by itself: put right, whatever came of it)
    window.setTimeout(() => say(true), 60);
  });
  for (const k of ['pointerup', 'keyup', 'focusin', 'focusout', 'change']) addEventListener(k, soon, true);
  say();
  return soon;
}
