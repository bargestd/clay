// A drag that sizes something: how far the pointer has gone since it was pressed, until it is let go.
export function drag(e: React.PointerEvent<HTMLElement>, go: (dx: number, dy: number) => void, done: () => void): void {
  if (e.button !== 0) return;
  const grip = e.currentTarget, x0 = e.clientX, y0 = e.clientY;
  e.preventDefault(); e.stopPropagation();
  let moved = false;
  grip.setPointerCapture(e.pointerId); grip.classList.add('held');
  const move = (ev: PointerEvent) => { moved = true; go(ev.clientX - x0, ev.clientY - y0); };
  const up = () => {
    grip.classList.remove('held');
    grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
    // (a press alone sizes nothing: a double-click is two of them)
    if (moved) done();
  };
  grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
}
