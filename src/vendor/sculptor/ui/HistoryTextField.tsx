/**
 * A text field whose **edit session** costs exactly ONE undo step.
 *
 * `HistorySlider` for typing, and the same two lines of wiring: `TextField`
 * already carries the boundary — `onEditStart` fires once per session, off
 * `editBoundary.ts` — and this is that prop tied to `pushHistory`.
 *
 * It exists for the reason `HistorySlider` does. The wiring is the half that
 * keeps being got wrong, and both wrong answers had shipped: the Inspector's
 * Name field pushed from nowhere, so Ctrl-Z after a rename jumped straight past
 * it to whatever the author had done before — for a freshly placed object, the
 * placement, so undo deleted the thing you had just named. Pushing from
 * `onChange` instead is no better: it is one entry per KEYSTROKE, and a
 * snapshot in this editor copies the whole heightfield against a thirty-entry
 * limit (`HISTORY_LIMIT`), so typing a name evicts the undo stack and replaces
 * it with the word, letter by letter.
 *
 * ## The write must not push
 *
 * `onChange` runs per keystroke and must leave history alone: pass `null` as the
 * label to `updateEntities` (or to `patchRoad` and friends), and let this open
 * the entry. `layerHistory.test.tsx` types into every field these panels render
 * and fails on any that costs more than one.
 *
 * ## One field per subject
 *
 * The session lives in this component instance, so a field that went on
 * rendering while the thing it edits changed underneath it could fold two
 * renames into one entry. Ordinarily nothing can: reaching another layer means
 * clicking it, and that blurs the box and closes the session first. Give the
 * field a `key` of whatever it is naming anyway — the Inspector passes the
 * selected entity's id — so the case where the selection moves with the focus
 * standing still (an undo, a shortcut) gets a fresh boundary rather than the
 * previous subject's.
 */
import { useEditor } from '@sculptor/state/store';
import { TextField } from './TextField';

export interface HistoryTextFieldProps {
  readonly label: string;
  readonly value: string;
  /**
   * Runs on every keystroke.
   *
   * Must not touch history itself — see this file's header.
   */
  readonly onChange: (value: string) => void;
  /**
   * The undo label, when it should differ from the visible one.
   *
   * Defaults to `label`, which is right for almost every field. "Name" is the
   * exception this shipped for: the label over the box says what it holds, and
   * an undo entry wants to say what the author DID — "Rename".
   */
  readonly history?: string | false;
  readonly placeholder?: string;
}

export function HistoryTextField({
  label,
  value,
  onChange,
  history,
  placeholder,
}: HistoryTextFieldProps) {
  const pushHistory = useEditor((state) => state.pushHistory);
  return (
    <TextField
      label={label}
      value={value}
      placeholder={placeholder}
      onChange={onChange}
      onEditStart={() => { if (history !== false) pushHistory(history ?? label); }}
    />
  );
}
