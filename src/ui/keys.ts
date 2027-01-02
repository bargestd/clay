// The list of a game's keys and gamepad buttons in a panel (the part "keys": src/ui/screens.ts), for the player to change: press one, then
// the new key. One that does something else at the same time is said, and can be swapped or left. Every list goes back to how it came.
//
// Cost: nothing but while it is on the screen. A button of the gamepad that is waited for comes from whoever reads the gamepads (kit/keys.ts hearPads).
import { bound, boundPad, changed, clashes, gotKey, keyActs, keyName, keyRows, keysVersion, padName, resetKeys, setKeyAt, setPad, swapKey, swapPad, waitKey, waiting, type KeyAct } from '../game/kit/keys';

const mk = (tag: string, cls: string, text = ''): HTMLElement => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };
const btn = (cls: string, text: string, go: () => void): HTMLButtonElement => { const b = mk('button', cls, text) as HTMLButtonElement; b.type = 'button'; b.addEventListener('click', go); return b; };
type Slot = 0 | 1 | 'pad';

/** whatever comes while one is waited for: before the page, the menu and the game hear it */
let hears = false;
function hear(): void {
  if (hears) return;
  hears = true;
  // (the list went while it waited, as when the game stops: the key is not its any more)
  const take = (e: Event, code: string | null): void => { if (!up?.isConnected) { if (waiting()) waitKey(null); return; } if (gotKey(code)) { e.preventDefault(); e.stopImmediatePropagation(); } };
  // (Enter held down on the button is not the answer)
  addEventListener('keydown', (e) => e.repeat ? undefined : take(e, e.code === 'Escape' ? null : e.code), true);
  addEventListener('mousedown', (e) => take(e, `Mouse${e.button}`), true);
  addEventListener('contextmenu', (e) => { if (Date.now() - took < 500) e.preventDefault(); }, true);
}
let took = 0, up: HTMLElement | null = null;

export function keyList(): { el: HTMLElement; refresh(): void } {
  hear();
  const el = mk('div', 'gs-keys'), note = mk('p', 'gs-keynote'), list = mk('div', 'gs-keylist'), all = btn('gs-button gs-keyreset', 'Back to how they came', () => { waitKey(null); want = null; resetKeys(); say(''); draw(); });
  const head = mk('div', 'gs-keyrow gs-keyhead'); head.append(mk('span', 'gs-name'), ...['Key', 'Second', 'Gamepad'].map((t) => mk('span', 'gs-keycol', t)));
  note.setAttribute('role', 'status'); el.append(note, head, list, all);
  let want: { id: string; slot: Slot; was: HTMLButtonElement } | null = null, shown = -1;
  const say = (t: string, ...more: HTMLElement[]): void => { note.replaceChildren(t || 'Press one, then the new key.', ...more); note.classList.toggle('gs-keyclash', more.length > 0); };
  const name = (a: KeyAct, s: Slot): string => (s === 'pad' ? (boundPad(a.id) < 0 ? '' : padName(boundPad(a.id))) : bound(a.id)[s] ? keyName(bound(a.id)[s]!) : '');
  const act = (id: string): KeyAct => keyActs().find((a) => a.id === id)!;
  function got(code: string | number | null): void {
    const w = want;
    took = Date.now(); want = null;
    if (!w || code === null || (w.slot === 'pad') !== (typeof code === 'number')) { say(''); draw(); return; }
    // (the delete key takes it away)
    if (code === 'Delete' || code === 'Backspace') { if (w.slot === 'pad') setPad(w.id, -1); else setKeyAt(w.id, w.slot, ''); say(''); back(w.id, w.slot); return; }
    const others = clashes(w.id, code), named = typeof code === 'number' ? padName(code) : keyName(code);
    const put = (swap: boolean): void => {
      const ok = typeof code === 'number' ? ((swap ? swapPad : setPad)(w.id, code), true) : (swap ? swapKey : setKeyAt)(w.id, w.slot as 0 | 1, code);
      say(ok ? '' : `${named} is the browser's own: take another.`); back(w.id, w.slot);
    };
    if (!others.length) { put(false); return; }
    const yes = btn('gs-button', 'Swap them', () => put(true)), no = btn('gs-button', 'Leave it', () => { say(''); back(w.id, w.slot); });
    say(`${named} is “${others.map((o) => o.label).join('” and “')}” already.`, yes, no); draw(); yes.focus();
  }
  const back = (id: string, slot: Slot): void => { draw(); list.querySelector<HTMLElement>(`[data-key="${id}:${slot}"]`)?.focus({ preventScroll: true }); };
  function ask(a: KeyAct, slot: Slot, b: HTMLButtonElement): void {
    want = { id: a.id, slot, was: b }; b.classList.add('gs-wait'); b.textContent = slot === 'pad' ? 'Press a button' : 'Press a key';
    say(`${a.label}: press the new ${slot === 'pad' ? 'button' : 'key'}. Esc leaves it, Delete takes it away.`);
    waitKey(got);
  }
  function draw(): void {
    shown = keysVersion();
    const groups = new Map<string, KeyAct[]>();
    for (const a of keyRows()) groups.set(a.group, [...(groups.get(a.group) ?? []), a]);
    const at = (document.activeElement as HTMLElement | null)?.dataset.key, scroll = list.scrollTop;
    list.replaceChildren(...[...groups].flatMap(([g, l]) => [mk('h3', 'gs-keygroup', g), ...l.map((a) => {
      const row = mk('div', `gs-keyrow ${changed(a.id) ? 'gs-changed' : ''}`);
      row.append(mk('span', 'gs-name', a.label), ...([0, 1, 'pad'] as Slot[]).map((s) => {
        const b = btn(`gs-key ${s === 'pad' ? 'gs-keypad' : ''}`, name(a, s) || '·', () => ask(a, s, b));
        b.dataset.key = `${a.id}:${s}`; b.setAttribute('aria-label', `${a.label}, ${s === 'pad' ? 'gamepad' : s ? 'second key' : 'key'}: ${name(a, s) || 'none'}`);
        return b;
      }));
      return row;
    })]));
    list.scrollTop = scroll;
    all.hidden = !changed();
    if (at) list.querySelector<HTMLElement>(`[data-key="${at}"]`)?.focus({ preventScroll: true });
  }
  say(''); draw();
  up = el;
  return { el, refresh: () => { if (!want && shown !== keysVersion()) draw(); } };
}
