// The mouse and the keys on a jet one is in: shared by the jet's own page and the terminal's. On foot the mouse looks (locked after a click); in the seat it points: a control under it is taken by a press and a
// drag, turned by the wheel, and anywhere else a drag looks round. What each does is decided in Rust (wasm/accra-flight hands.rs).
import { isKey } from '../game/kit/keys';
import { jetKey } from './keys';
import type { Flying } from './fly';

/** only words being typed keep the keys: a list or a slider that was touched last must not swallow E or W */
export const typing = (e: Event): boolean => !!(e.target as HTMLElement | null)?.closest?.('textarea,[contenteditable="true"],input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=button])');
/** `first`: before the page's own keys, which then do not hear the jet's (the game's);
 *  `get`: the jet, if there is one yet; `escape`: Esc in a seat or an outside view; `started`: Enter */
export function flyHands(canvas: HTMLCanvasElement, get: () => Flying | null, o: { escape: () => void; enter: () => void }, first = false): void {
  const on = (): Flying | null => { const f = get(); return f?.on ? f : null; };
  const release = (e: Event): void => { const t = e.target as HTMLElement | null; if (t?.matches?.('select,input[type=range],input[type=checkbox]')) t.blur(); }; addEventListener('change', release); addEventListener('pointerup', release);
  addEventListener('keydown', (e) => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return; const f = on(); if (!f) return;
    // (M is the city's map's: the page's own, and the stick let go of while one looks at it)
    if (first && isKey(e.code, 'map')) { f.let(); return; }
    const code = jetKey(e.code);
    if (first) e.stopImmediatePropagation();
    if (code === 'Enter') { if (!e.repeat && !(e.target as HTMLElement).closest('button')) { o.enter(); e.preventDefault(); } return; }
    if (e.code === 'Escape') { if (!f.walking) o.escape(); else if (!document.pointerLockElement) f.let(); return; }
    if (!(e.repeat && /Key[EGFVZ]/.test(code)) && f.key(code, true, e.shiftKey)) { e.preventDefault(); if (!f.walking && document.pointerLockElement === canvas) document.exitPointerLock(); }
  }, first);
  addEventListener('keyup', (e) => { on()?.key(jetKey(e.code), false, e.shiftKey); }); addEventListener('blur', () => { on()?.let(); });
  const place = (f: Flying, e: PointerEvent | WheelEvent): number => { const r = canvas.getBoundingClientRect(); return f.point(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2, r.width / r.height); };
  canvas.addEventListener('pointerdown', (e) => { const f = on(); if (!f || f.walking || e.button) return; place(f, e); if (f.grab()) canvas.style.cursor = 'grabbing'; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    const f = on(); if (!f || document.pointerLockElement) return; if (f.holds) { f.drag(e.movementX, e.movementY); return; }
    if (e.buttons) f.turn(e.movementX * 0.005 * (f.walking || f.view === 0 ? -1 : 1), -e.movementY * 0.004 * (f.walking || f.view === 0 ? -1 : 1)); else canvas.style.cursor = place(f, e) >= 0 ? 'grab' : '';
  });
  const up = (): void => { const f = get(); if (f?.holds) { f.drop(); canvas.style.cursor = ''; } }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { const f = on(); if (!f || f.walking) return; if (f.view === 0) place(f, e); f.roll(e.deltaY); e.preventDefault(); }, { passive: false });
  canvas.addEventListener('click', () => { const f = on(); if (f?.walking && !document.pointerLockElement) void Promise.resolve(canvas.requestPointerLock()).catch(() => {}); });
  document.addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) on()?.turn(e.movementX * 0.0021, -e.movementY * 0.0021); });
}
