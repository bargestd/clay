// What stands round an exported game's picture (play.html): the loading screen, the full screen button, and a stick with up and down
// for fingers. The browser's own things only; the camera is told, it does the moving (src/camera).
import type { FreeCamera } from '../camera/freecam';
import type { MouseNav } from '../camera/mouseNav';

const by = (id: string): HTMLElement => document.getElementById(id)!;
const STEPS = 6;
let done = 0;
/** one more part of the loading is over */
export function step(): void { done = Math.min(done + 1, STEPS); by('bar').style.transform = `scaleX(${done / STEPS})`; by('bar').parentElement!.setAttribute('aria-valuenow', String(Math.round((done / STEPS) * 100))); }
/** the first picture is there: the loading screen goes */
export function opened(): void {
  const l = by('loading');
  by('bar').style.transform = 'none'; l.classList.add('gone');
  setTimeout(() => l.remove(), 500);
}
/** it will not start: no bar that looks as if it might */
export function failed(): void { document.querySelector<HTMLElement>('#loading [role=progressbar]')?.setAttribute('hidden', ''); }

/** the menu's button, and Esc: `go` opens it */
export function menuButton(go: () => void): void {
  const b = by('menu'); b.hidden = false; resting(b);
  b.addEventListener('click', () => { b.blur(); go(); });
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && !e.repeat && !e.defaultPrevented) go(); });
}
/** a button over the picture goes while the mouse rests, so it is not in the picture */
function resting(b: HTMLElement): void {
  let rest = 0;
  const wake = (): void => { b.classList.remove('still'); clearTimeout(rest); rest = window.setTimeout(() => b.classList.add('still'), 2500); };
  addEventListener('pointermove', wake, { passive: true }); addEventListener('pointerdown', wake, { passive: true }); wake();
}

export function fullScreen(): void {
  const b = by('full') as HTMLButtonElement;
  // (an iPhone's browser has none: there the game is put on the Home Screen, and opens without the browser's bars)
  if (!document.fullscreenEnabled) return;
  b.hidden = false;
  b.addEventListener('click', () => { b.blur(); void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => {}); });
  document.addEventListener('fullscreenchange', () => {
    const on = !!document.fullscreenElement, what = on ? 'Leave full screen' : 'Full screen';
    b.classList.toggle('on', on); b.setAttribute('aria-label', what); b.title = what;
  });
  resting(b);
}

/** the stick and its buttons, from the first finger on (or at once where fingers are all there is). A finger on the picture then looks round */
export function touch(cam: FreeCamera, nav: MouseNav): void {
  const pad = by('pad'), stick = by('stick'), knob = stick.firstElementChild as HTMLElement;
  const show = (): void => { if (!pad.hidden) return; pad.hidden = false; document.body.classList.add('fingers'); nav.touchDrag = 'look'; };
  if (matchMedia('(hover: none) and (pointer: coarse)').matches) show();
  else addEventListener('pointerdown', function first(e) { if (e.pointerType === 'touch') { show(); removeEventListener('pointerdown', first, true); } }, true);
  let id = -1, box = stick.getBoundingClientRect();
  const move = (e: PointerEvent): void => {
    if (e.pointerId !== id) return;
    const r = box.width / 2, x = (e.clientX - box.left - r) / r, y = (e.clientY - box.top - r) / r, d = Math.hypot(x, y), k = d > 1 ? 1 / d : 1;
    // (nothing in the middle, so a resting thumb does not drift)
    const go = d < 0.15 ? 0 : k;
    cam.stick.x = x * go; cam.stick.y = -y * go;
    knob.style.transform = `translate(${x * k * r * 0.6}px, ${y * k * r * 0.6}px)`;
  };
  const end = (e: PointerEvent): void => { if (e.pointerId !== id) return; id = -1; cam.stick.x = cam.stick.y = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerdown', (e) => { e.preventDefault(); if (id >= 0) return; id = e.pointerId; stick.setPointerCapture(id); box = stick.getBoundingClientRect(); cam.cancelFlight(); move(e); });
  stick.addEventListener('pointermove', move); stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end); stick.addEventListener('lostpointercapture', end);
  cam.bindTouch(by('rise'));
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
}
