/**
 * "Is a selection modifier held right now?" — the one piece of state that lets
 * ctrl/cmd-click extend a selection **in the viewport**.
 *
 * Accra Flight (Kobina, 6 Nov 2026): Ctrl or Cmd only. Shift never adds to a
 * selection anywhere in the editor; it picks a range where things have an order
 * (rows in Entities, nodes along a path, blocks), and nothing in the view
 * (CLAUDE.md "Editor input").
 *
 * ## Why this exists rather than a parameter
 *
 * `select(ids, additive)` already takes the flag, and the Layers panel passes it
 * from the click event it handled. The viewport cannot: a dozen module scene
 * components (`RoadsScene`, `BuildingsModule`, `RocksModule`, …) each call
 * `select([id])` from their own R3F pointer handler, and they are owned by the
 * modules, not by selection. Threading a flag through all of them would make
 * every module responsible for a policy that is not theirs, and would leave the
 * next module to be written silently unable to multi-select.
 *
 * So the modifier is read from the input device instead of from the call site.
 * The listeners run in the **capture** phase on `window`, which is strictly before
 * any React or R3F handler for the same event, so by the time a module calls
 * `select` the flag already describes the click that is being handled.
 *
 * Deliberately *not* zustand state: it changes on every keystroke and every
 * pointer move-adjacent event, and a store write per keypress would re-render the
 * whole editor. Nothing renders from it — it is read once, inside an action.
 */

let held = false;

/** True when the click currently being handled carries ctrl/cmd. */
export const additiveModifierHeld = (): boolean => held;

/** Test seam: force the flag. Returns a restore function. */
export const setAdditiveModifierForTest = (value: boolean): (() => void) => {
  const previous = held;
  held = value;
  return () => {
    held = previous;
  };
};

type ModifierEvent = Pick<KeyboardEvent, 'ctrlKey' | 'metaKey'>;

/** Exported for the test suite: the same reducer the listeners run. */
export const readModifiers = (event: ModifierEvent): void => {
  held = event.ctrlKey || event.metaKey;
};

const record = (event: Event) => readModifiers(event as unknown as ModifierEvent);

let installed = false;

/**
 * Track the modifier keys on this window. Idempotent, so React StrictMode's
 * double-invoked effects and a hot reload cannot stack listeners.
 */
export const installSelectionModifierTracking = (): void => {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  // `pointerdown` is the one that matters (it precedes the click that selects);
  // the key events keep the flag honest when a modifier is pressed or released
  // without the pointer moving, and `pointerup` clears it after a plain click.
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'keyup'] as const) {
    window.addEventListener(type, record, true);
  }
};

installSelectionModifierTracking();
