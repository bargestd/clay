/**
 * One undo step per gesture, for controls that change continuously.
 *
 * A slider drag fires its `onChange` on every pointer move, and there are two
 * obvious ways to wire that to history. This editor shipped both, and both are
 * wrong:
 *
 *  - Push from `onChange`. The roads and bridges panels do this. It writes one
 *    history entry per FRAME, and a snapshot in this editor copies the entire
 *    heightfield against a thirty-entry limit — so a single drag evicts the
 *    whole undo stack and replaces it with sixty steps of one gesture.
 *  - Push from nowhere. The landmass section did this. Ctrl-Z then jumps back
 *    past the last tracked action, which for a freshly placed island was the
 *    placement — so undo deleted the island instead of moving the slider back.
 *
 * The boundary is the third option: open on the first change of a gesture,
 * close when the gesture ends. The count of undo steps matches the count of
 * things the author actually did.
 *
 * It is a separate, engine-free module rather than a hook because that is how
 * this codebase keeps things testable — the same reason `hintPlacement.ts` is
 * pure. The tests run in Node with no DOM.
 *
 * ## Lazily, not on the press
 *
 * `begin` fires before the first CHANGE, never on the press. Pressing is not an
 * edit — the same rule the coastline handles in `LandmassOutlines.tsx` already
 * follow — and on a thirty-deep stack an undo step for every accidental brush
 * against a control pushes a real one off the end.
 */

export interface EditBoundary {
  /**
   * Call immediately before applying a change.
   *
   * Invokes `onStart` the first time within a gesture and never again until
   * {@link EditBoundary.end}. Passing the callback per call rather than holding
   * it means a component can re-render with a new closure without the boundary
   * going stale.
   */
  begin(onStart?: () => void): void;
  /** Close the gesture, so the next change opens a new step. */
  end(): void;
  /** Whether a gesture is currently open. */
  readonly isOpen: boolean;
}

export function createEditBoundary(): EditBoundary {
  let open = false;
  return {
    begin(onStart) {
      if (open) return;
      open = true;
      onStart?.();
    },
    end() {
      open = false;
    },
    get isOpen() {
      return open;
    },
  };
}
