// The name under the pointer, underlined while ⌘ (Ctrl) is held: a click goes to where it is made (./CodeBox.tsx).
import type { Extension } from '@codemirror/state';
import { Decoration, ViewPlugin, type DecorationSet, type EditorView } from '@codemirror/view';
import { MAC } from './keys';

/** the key that goes with a click to where a name is made. (On a Mac, Ctrl and a click is a right click) */
export const leads = (e: MouseEvent | KeyboardEvent): boolean => (MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey) && !e.altKey && !e.shiftKey;
const mark = Decoration.mark({ class: 'ck-link' });
export const links = (): Extension => ViewPlugin.fromClass(class {
  on: DecorationSet = Decoration.none;
  at: { x: number; y: number } | null = null;
  constructor(readonly v: EditorView) {}
  update(): void { /* the marks are put by look() */ }
  look(held: boolean): void {
    const pos = held && this.at ? this.v.posAtCoords(this.at) : null, w = pos === null ? null : this.v.state.wordAt(pos), was = this.on.iter().from;
    if (w ? this.on.size && was === w.from : !this.on.size) return;
    this.on = w && !/^\d/.test(this.v.state.sliceDoc(w.from, w.to)) ? Decoration.set(mark.range(w.from, w.to)) : Decoration.none;
    this.v.dispatch({});
  }
}, {
  decorations: (p) => p.on,
  eventHandlers: {
    mousemove(e) { this.at = { x: e.clientX, y: e.clientY }; if (this.on.size || leads(e)) this.look(leads(e)); },
    mouseleave() { this.at = null; this.look(false); },
    keydown(e) { if (e.key === 'Meta' || e.key === 'Control') this.look(leads(e)); },
    keyup(e) { if (e.key === 'Meta' || e.key === 'Control') this.look(false); },
    blur() { this.look(false); },
  },
});
