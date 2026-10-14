/**
 * The one place a menu row asks the author for a value.
 *
 * A context menu is a list of rows; it has nowhere to put a text field, and the
 * editor has no modal-dialog system to open one in. So a row whose label ends
 * in an ellipsis — *Width…*, *Rename…* — asks through `prompt`, which is the
 * only synchronous text input a page has. `ui/ContextMenu.tsx` closes the menu
 * **before** it calls `run()`, so the prompt never appears behind a menu that is
 * still up.
 *
 * Routed through here rather than called inline for three reasons:
 *
 * - **`prompt` is not always there.** The suites run in Node and the editor
 *   server-renders its markup, so `globalThis.prompt` is `undefined` in both.
 *   {@link canPrompt} lets a provider grey the row with a reason instead of
 *   throwing when the author clicks it.
 * - **A cancel is not a zero.** `prompt` returns `null` for Cancel and `''` for
 *   an emptied field, and `Number('')` is `0` — which would silently set a
 *   river's width to nothing. Both are rejected here, once, rather than in
 *   every caller.
 * - **A non-finite number is not a value.** `Number('abc')` is `NaN`, and a
 *   `NaN` reaching a node payload becomes a `NaN` in the height field — the
 *   exact failure `docs/rivers/phase-c-schema.md` opens with.
 */

/** Why a row that needs a prompt cannot run. Rendered as its tooltip. */
export const NO_PROMPT_REASON =
  'this view cannot show a text prompt — set the value from the dock panel instead';

interface Prompter {
  readonly prompt?: (message?: string, value?: string) => string | null;
}

/** Whether {@link promptForText} can actually ask. */
export const canPrompt = (): boolean =>
  typeof (globalThis as Prompter).prompt === 'function';

/** The author's answer, or `null` if they cancelled or there was no way to ask. */
export const promptForText = (message: string, current: string): string | null => {
  const ask = (globalThis as Prompter).prompt;
  if (typeof ask !== 'function') return null;
  const answer = ask(message, current);
  if (answer === null) return null;
  const trimmed = answer.trim();
  return trimmed.length === 0 ? null : trimmed;
};

/**
 * The author's answer as a finite number, or `null`.
 *
 * `current` is offered as the field's initial text, so the common gesture —
 * open the row, read what it is now, change one digit — works.
 */
export const promptForNumber = (message: string, current: number): number | null => {
  const answer = promptForText(message, formatNumber(current));
  if (answer === null) return null;
  const value = Number(answer);
  return Number.isFinite(value) ? value : null;
};

/**
 * The number as an author would type it: trailing zeros trimmed, and never in
 * exponential form, because `1e-7` pasted back into the field parses to
 * something the author did not mean to confirm.
 */
export const formatNumber = (value: number): string => {
  if (!Number.isFinite(value)) return '0';
  return String(Math.round(value * 1000) / 1000);
};
