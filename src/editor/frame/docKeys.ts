// The other editors' keys (a model, a vehicle, Adam, the blocks, a graph), so that Settings' keymap can change them as it
// does the city's. Each editor's own handler knows a tool by the key it came with; `docKey` stands before it and turns
// the key a person set into that one, so the handlers stay as they are. An action is added here when its editor gets it.
import { useDocs } from './docs';
import { comboOf, keyOf, keysChanged, presetNow, shown, type Preset, type Scope } from './keys';
import { DOC_ACTIONS, EVERYWHERE, type Action, type DocScope } from './keyTable';

/** the editor in front, as the keymap calls it */
export function scopeNow(): Scope {
  const f = useDocs.getState().front;
  return f === 'model' ? 'model' : f === 'vehicles' ? 'vehicle' : f === 'adam' ? 'person' : f === 'blocks' ? 'blocks' : f === 'graphs' ? 'graph' : 'world';
}

/** the key the editor's own handler takes for an action (in the model editor Blender's keys are its own too) */
const native = (scope: DocScope, a: Action, mode: Preset): string => (scope === 'model' && mode === 'blender' && a.b ? a.b : a.k);
const at = (scope: DocScope, a: Action) => (EVERYWHERE.includes(a) ? a.id : `${scope}:${a.id}`);
const actions = (scope: DocScope): Action[] => [...DOC_ACTIONS[scope], ...EVERYWHERE.filter((a) => a.inDocs)];

/** a key as an editor names it ('M', '⌘G') as it is set now: for its tooltips and its menus */
export function keyHere(key: string | undefined, scope: Scope = scopeNow()): string | undefined {
  if (!key || scope === 'world' || scope === 'all') return key;
  const a = actions(scope).find((x) => shown(x.k) === key || shown(native(scope, x, presetNow(scope))) === key);
  return a ? shown(keyOf(at(scope, a))) || undefined : key;
}

const NAMED: Record<string, [string, string]> = {
  Del: ['Delete', 'Delete'], Space: [' ', 'Space'], '⇥': ['Tab', 'Tab'], '↵': ['Enter', 'Enter'], '←': ['ArrowLeft', 'ArrowLeft'], '→': ['ArrowRight', 'ArrowRight'],
  '↑': ['ArrowUp', 'ArrowUp'], '↓': ['ArrowDown', 'ArrowDown'], '−': ['-', 'Minus'], '=': ['=', 'Equal'], '+': ['+', 'Equal'], '/': ['/', 'Slash'], '[': ['[', 'BracketLeft'], ']': [']', 'BracketRight'],
};
/** the presses that are meant for the editor's own key set though Blender's is on (./keyTable.ts Action.b) */
const OWN = new WeakSet<object>();
export const ownKey = (e: KeyboardEvent): boolean => OWN.has(e);

/** the press `e`, as if `combo` had been pressed ('': a key nothing answers to) */
function as(e: KeyboardEvent, combo: string, own: boolean): KeyboardEvent {
  const shift = combo.includes('⇧'), alt = combo.includes('⌥'), mod = combo.includes('⌘'), k = combo.replace(/[⇧⌥⌘]/g, '');
  const [key, code] = !k ? ['Unidentified', ''] : NAMED[k] ?? [/^[A-Z]$/.test(k) && !shift ? k.toLowerCase() : k, /^[A-Z]$/.test(k) ? `Key${k}` : /^\d$/.test(k) ? `Digit${k}` : k];
  const put: Record<string, unknown> = { key, code, shiftKey: shift, altKey: alt, metaKey: mod && e.metaKey, ctrlKey: mod && !e.metaKey };
  const p = new Proxy(e, { get(t, name) {
    if (typeof name === 'string' && name in put) return put[name];
    const v: unknown = Reflect.get(t, name, t);
    return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
  } });
  if (own) OWN.add(p);
  return p;
}

/** a press as the editor's handler is to hear it. With no key of its own set it is the press itself */
export function docKey(scope: DocScope, e: KeyboardEvent, mode: Preset = presetNow(scope)): KeyboardEvent {
  if (!keysChanged(scope, mode)) return e;
  const combo = comboOf(e);
  if (!combo || combo === 'Esc') return e;
  const all = actions(scope), a = all.find((x) => keyOf(at(scope, x), mode) === combo);
  if (a) {
    const n = native(scope, a, mode), own = scope === 'model' && mode === 'blender' && !a.b;
    // (⌘ on one keyboard, Ctrl on another: the press itself where nothing is to be turned)
    return n === combo && !own ? e : as(e, n, own);
  }
  // (a key taken from what it did, and given to nothing)
  return all.some((x) => native(scope, x, mode) === combo) ? as(e, '', false) : e;
}
