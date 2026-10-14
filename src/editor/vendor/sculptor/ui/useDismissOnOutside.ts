/**
 * The dismissal half of every transient overlay in the editor — the toolbox
 * fly-out, the status drop-up, the options bar's hint popover.
 *
 * All three had (or would have grown) the same `mousedown`-on-document effect
 * copied into them; this is that effect, once. It also adds the Escape key,
 * which none of the copies had.
 *
 * ## Why Escape stops propagation
 *
 * The editor's global hotkey handler (`state/bootstrap.ts`) binds a bare Escape
 * to "clear the selection and go back to the Select tool". That is the right
 * answer when nothing is open and the wrong one when something is: dismissing a
 * fly-out should not also throw away what the author had selected. This handler
 * is on `document`, so it bubbles *before* the global one on `window`, and
 * stopping propagation there is what makes "Escape closes the top-most thing"
 * true rather than "Escape closes the top-most thing and also deselects".
 */
import { useEffect, useRef, type RefObject } from 'react';

export function useDismissOnOutside(
  open: boolean,
  /**
   * The overlay and its trigger — a click inside this subtree is not "outside".
   *
   * Several refs where the overlay does not live inside its trigger's subtree.
   * A hint's panel is portalled to `document.body` to escape the dock's scroll
   * box (see `hintPlacement.ts`), so it is not a DOM descendant of the button
   * that opened it — and with one ref, selecting a word inside the panel closed
   * the panel, which is the sort of thing that makes prose unreadable.
   */
  ref: RefObject<HTMLElement | null> | readonly RefObject<HTMLElement | null>[],
  close: () => void,
): void {
  // The callback is almost always an inline arrow, so it is a new function on
  // every render. Held in a ref, the listeners below subscribe once per opening
  // instead of once per render.
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });

  // Held in a ref for the same reason `close` is: a caller that passes an array
  // literal spells a new array on every render, and a raw dependency would
  // resubscribe both listeners each time.
  const refs = useRef(ref);
  useEffect(() => {
    refs.current = ref;
  });

  useEffect(() => {
    if (!open) return;

    // `mousedown`, not `click`: an overlay that closes on mouse-up would first
    // let the press land on whatever is underneath it.
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      const list = refs.current;
      const inside = (Array.isArray(list) ? list : [list]).some((r) => r.current?.contains(target));
      if (!inside) latest.current();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      latest.current();
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);
}
