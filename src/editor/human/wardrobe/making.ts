// The garment in Make's hand and undo (Kobina, 26 Nov: "I can't seem to undo/redo", then "Yes, do it" for Make's shape
// too). Clay's undo puts back the editor's rows (its store's `entities`), and Make's garment was its own stores' alone:
// its recipe (MakePanel.tsx useMake) and its cloth (live.ts useMadeCloth). Both are kept in the humans row as well, its
// `making` (not a character, and not saved: model.ts META), written after each change. So an undo or a redo puts back
// the garment in hand as it was then, its shape and its cloth together, or none in hand.
//
// A change is one undo step, opened before the row is written (the row as it was is the step's):
// - a slider's drag is one: Clay's sliders and scrub fields open it as the drag starts, so `null` here (into it);
// - a handle's drag is one (MakePanel.tsx editHandles: its first move opens it);
// - a colour picker's drag is one (`coalesce`: the same step while it keeps changing).
import { useEditor } from '@sculptor/state/store';
import type { Recipe } from '../../../human/wardrobe/bespoke/recipe';
import { HUMANS } from '../model';
import { useMadeCloth, type MadeCloth } from './live';

interface Making { recipe: Recipe | null; cloth: MadeCloth }

/** Make's side (MakePanel.tsx): its recipe in hand now, and one put back by an undo or a redo (null: none in hand) */
let make: { now(): Recipe | null; back(r: Recipe | null): void } | null = null;
export function makingFrom(m: NonNullable<typeof make>): void { make = m; }

/** what this module last wrote to the row (its own writes are not put back), and the step it last opened */
let written: unknown = undefined;
let last: { label: string; at: number; step: unknown } = { label: '', at: 0, step: null };
/** how long a colour picker's changes stay one step (ms since its last) */
const COALESCE_MS = 1000;

/** the garment in hand kept in the row after a change: one undo step `label` (null: into the step open; `coalesce`:
 *  the same step as the last one of this label while it keeps changing and no other step came between) */
export function keepMaking(label: string | null, coalesce = false): void {
  const st = useEditor.getState();
  if (!st.entities[HUMANS]) return;
  if (label !== null) {
    const now = performance.now(), top = st.past[st.past.length - 1];
    if (!(coalesce && last.label === label && now - last.at < COALESCE_MS && top === last.step)) st.pushHistory(label);
    const past = useEditor.getState().past;
    last = { label, at: now, step: past[past.length - 1] };
  }
  const row = useEditor.getState().entities[HUMANS]!;
  written = JSON.stringify({ recipe: make?.now() ?? null, cloth: useMadeCloth.getState() } satisfies Making);
  useEditor.getState().updateEntity(HUMANS, { data: { ...row.data, making: written } });
}

/** an edit of the garment in hand's cloth (the Garment tab's Physics): one undo step `label`; null into the step a
 *  slider's drag opened */
export function putMadeCloth(patch: Partial<MadeCloth>, label: string | null): void {
  useMadeCloth.setState(patch);
  keepMaking(label);
}

// an undo or a redo: the garment in hand as the row has it (none, if the row had none then)
useEditor.subscribe((s, prev) => {
  const t = s.entities[HUMANS]?.data?.making, was = prev.entities[HUMANS]?.data?.making;
  if (t === was || t === written) return;
  written = t;
  let m: Making = { recipe: null, cloth: {} };
  if (typeof t === 'string') {
    try { m = JSON.parse(t) as Making; } catch { return; }
  } else if (typeof was !== 'string') return;
  useMadeCloth.setState(m.cloth ?? {}, true);
  make?.back(m.recipe ?? null);
});
