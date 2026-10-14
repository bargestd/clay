/**
 * A single-line text field, with the same edit boundary a slider has.
 *
 * Typing is a continuous gesture in exactly the way a drag is: "Cathedral" is
 * ten `onChange`s and **one** edit. A field that pushed history per change would
 * spend ten of the thirty slots in `HISTORY_LIMIT` on one word and leave an undo
 * that walks back a letter at a time; one that pushed from nowhere — which is
 * what the Inspector's Name field shipped as — leaves Ctrl-Z jumping past the
 * rename to whatever the author did before it. `editBoundary.ts` has the full
 * account, and `RangeSlider` holds the identical object for the identical
 * reason. This sits beside it for the same reason it is a file of its own: the
 * primitive owns the boundary, and the thin wrappers above it (`Slider`,
 * `HistorySlider`; `HistoryTextField`) only wire it up.
 *
 * The session closes on blur and on Enter, so a name typed, tabbed away from and
 * typed again is two entries.
 *
 * There is deliberately **no Escape-to-revert**. It would have to either leave
 * the entry the session already opened standing — a slot spent on an undo that
 * visibly does nothing — or reach into the stack and pop it, and nothing else in
 * this editor may do that. Ctrl-Z is the revert, and after this field it is
 * exact.
 */
import { useRef } from 'react';
import { Field } from './controls';
import { createEditBoundary } from './editBoundary';

export interface TextFieldProps {
  readonly label: string;
  readonly value: string;
  /**
   * Runs on every keystroke.
   *
   * Must not touch history itself — see this file's header, and
   * `ui/HistoryTextField.tsx` for the wiring that does.
   */
  readonly onChange: (value: string) => void;
  /** Called once per edit session, before the first change — the undo hook. */
  readonly onEditStart?: () => void;
  /** Called when that session ends. */
  readonly onEditEnd?: () => void;
  readonly placeholder?: string;
}

export function TextField({
  label,
  value,
  onChange,
  onEditStart,
  onEditEnd,
  placeholder,
}: TextFieldProps) {
  const boundary = useRef(createEditBoundary()).current;

  const change = (next: string) => {
    // A "change" to the value already shown is not one, and is dropped before
    // the boundary opens — the same rule `RangeSlider.change` follows, and what
    // keeps a focus-and-blur with no typing free of an undo step.
    if (next === value) return;
    boundary.begin(onEditStart);
    onChange(next);
  };
  const end = () => {
    // Only report a session that had actually begun — a focus and blur that
    // typed nothing must not trigger whatever tail `onEditEnd` carries.
    const wasOpen = boundary.isOpen;
    boundary.end();
    if (wasOpen) onEditEnd?.();
  };

  return (
    <Field label={label}>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => change(e.target.value)}
        onBlur={end}
        onKeyDown={(e) => {
          if (e.key === 'Enter') end();
        }}
      />
    </Field>
  );
}
