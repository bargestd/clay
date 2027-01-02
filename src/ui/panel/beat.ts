// When the panels on the screen do anything at all: once before the next picture, for those with something changed (`soon`), and at every picture only
// while something on one moves (`frames`: a dial on its way, a number counting up). With nothing changed and nothing moving, nothing runs.
const todo = new Set<() => void>(), moving = new Set<(dt: number) => boolean>();
let asked = 0, last = 0;
const go = (): void => {
  asked = 0;
  const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000); last = t;
  // (what one changes another shows is for this picture too, but not for ever: two that change each other go on at the next)
  for (let k = 0; k < 8 && todo.size; k++) { const now = [...todo]; todo.clear(); for (const f of now) f(); }
  for (const f of moving) if (!f(dt)) moving.delete(f);
  if (moving.size || todo.size) ask();
};
// core: it is asked for only when a panel changed or moves, by pages that have no game and no frame of their own too (the editor, an exported game's menu)
const ask = (): void => { if (!asked) { if (!moving.size) last = performance.now(); asked = document.hidden ? window.setTimeout(go, 16) : requestAnimationFrame(go); } }; // core: see above
/** once, before the next picture */
export function soon(f: () => void): void { todo.add(f); ask(); }
/** at every picture until it says it is there */
export function frames(f: (dt: number) => boolean): void { moving.add(f); ask(); }
export function unframed(f: (dt: number) => boolean): void { moving.delete(f); }
/** for the checks: how many pictures were asked for is not what is counted, but whether one is now */
export const busy = (): boolean => asked !== 0;
// (a picture asked for just before the page is hidden never comes)
document.addEventListener('visibilitychange', () => { if (asked && document.hidden) { asked = window.setTimeout(go, 16); } });
export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
