// What a script's own values are while it plays, at the end of the lines where it sets them, as WebStorm shows them while it is debugging.
// The box asks for them five times a second while it can be seen, and only for the lines that can be; nothing is put in the script.
import { syntaxTree } from '@codemirror/language';
import { RangeSetBuilder, StateEffect, type Extension } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { bodyOf, putsIn } from './reads';

export interface Live { /** which of the file's: a block script's name */ name?: string; /** this.thing.turn: thing, turn. In words; null: not there */ of(path: string[]): string | null }
const now = StateEffect.define<Live | null>();
export const showLive = (l: Live | null) => now.of(l);

class Value extends WidgetType {
  constructor(readonly t: string) { super(); }
  override eq(o: Value): boolean { return o.t === this.t; }
  // (drawn by the style sheet from what it is given, so that it is never part of the text)
  override toDOM(): HTMLElement { const e = document.createElement('span'); e.className = 'ck-live'; e.dataset.v = this.t; return e; }
  override updateDOM(e: HTMLElement): boolean { e.dataset.v = this.t; return true; }
  override ignoreEvent(): boolean { return false; }
}
export const live = (): Extension => ViewPlugin.fromClass(class {
  decorations: DecorationSet = Decoration.none; from: Live | null = null;
  update(u: ViewUpdate): void {
    let asked = false; for (const t of u.transactions) for (const e of t.effects) if (e.is(now)) { this.from = e.value; asked = true; }
    if (!this.from) { if (asked) this.decorations = Decoration.none; return; }
    if (asked || u.docChanged || u.viewportChanged) this.decorations = this.look(u.view, this.from);
  }
  look(v: EditorView, l: Live): DecorationSet {
    const d = v.state.doc, tree = syntaxTree(v.state), cut = (a: number, b: number): string => d.sliceString(a, b), body = bodyOf(tree, cut, l.name), on = new Map<number, Map<string, string>>(), b = new RangeSetBuilder<Decoration>();
    if (body) for (const { from, to } of v.visibleRanges) for (const p of putsIn(tree, cut, body, from, to)) {
      const t = l.of(p.path), at = d.lineAt(p.at).to, k = p.path.join('.'); if (t === null) continue;
      const line = on.get(at) ?? new Map<string, string>(); on.set(at, line.set(k, `${p.path[p.path.length - 1]} = ${t}`));
    }
    for (const [at, t] of [...on].sort((x, y) => x[0] - y[0])) b.add(at, at, Decoration.widget({ widget: new Value([...t.values()].join('   ')), side: 1 }));
    return b.finish();
  }
}, { decorations: (x) => x.decorations });
