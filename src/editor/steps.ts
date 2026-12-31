// Which step of whose an edit belongs to: every edit of the world is kept as an operation with a name on it (src/data/editFile.ts,
// wasm/clay-doc). A step is one entry of the undo list; an undo and a redo are steps of their own. (Installed before
// src/editor/sync.ts, which hands the changed rows to the modules that write them.)
import { useEditor } from '@sculptor/state/store';
import { editing } from '../data/editFile';
import { host } from './host';

let installed = false;
export function installSteps(): void {
  if (installed) return;
  installed = true;
  useEditor.subscribe((s, was) => {
    if (s.past === was.past && s.future === was.future) return;
    // (what was changed up to now belongs to the step before)
    host().worldEdits.file.tell(); host().cityEdits.file.tell();
    const back = s.future.length > was.future.length, again = !back && s.future.length > 0 && s.future.length < was.future.length;
    editing.step++;
    editing.label = back ? `Undo ${s.future[0].label}` : again ? `Redo ${s.past[s.past.length - 1]?.label ?? ''}` : s.past[s.past.length - 1]?.label ?? '';
  });
}
