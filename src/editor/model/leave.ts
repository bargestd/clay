// A model in hand is one at a time, and since 26 Dec 2026 it is a tab beside the city, so another can be asked for (from
// a landmark's properties, the assets, Adam's garments) while it has changes not saved: it comes to the front and asks
// what to do with them first, as closing it does (the question is drawn by ModelEditor.tsx).
import { create } from 'zustand';
import { bringFront } from '../frame/docs';
import { isDirty, useModel } from './doc';

export const MODEL = 'model';
/** what waits on the answer: closing it, or opening another */
export const useLeaving = create<{ then: (() => void) | null }>(() => ({ then: null }));
let free = false;
export function leaving(then: () => void): void {
  const s = useModel.getState();
  if (free || !s.open || !s.doc || !isDirty(s)) { then(); return; }
  bringFront(MODEL);
  useLeaving.setState({ then });
}
/** answered: `go` does what waited, whatever is not saved */
export function answered(go: boolean): void {
  const { then } = useLeaving.getState();
  useLeaving.setState({ then: null });
  if (!go || !then) return;
  free = true;
  try { then(); } finally { free = false; }
}
