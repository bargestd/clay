// The code box's actions and their keys, as WebStorm has them (its "macOS" keymap, and the Windows and Linux one elsewhere). One table:
// what the keys do, what Find Action lists and what the keymap page shows.
import { acceptCompletion, startCompletion } from '@codemirror/autocomplete';
import { addCursorAbove, addCursorBelow, cursorMatchingBracket, copyLineDown, copyLineUp, defaultKeymap, deleteLine, history, historyKeymap, indentLess, indentMore, insertBlankLine, moveLineDown, moveLineUp, selectParentSyntax, toggleBlockComment, toggleLineComment, undoSelection } from '@codemirror/commands';
import { foldAll, foldCode, indentUnit, unfoldAll, unfoldCode } from '@codemirror/language';
import { nextDiagnostic, previousDiagnostic } from '@codemirror/lint';
import { openFind, openReplace } from './Find';
import { findNext, findPrevious, gotoLine, selectNextOccurrence, selectSelectionMatches } from '@codemirror/search';
import { EditorSelection, Prec, type EditorState } from '@codemirror/state';
import { keymap, type Command, type EditorView, type KeyBinding } from '@codemirror/view';

export const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
export type Asked = 'everywhere' | 'action' | 'recent' | 'files' | 'structure' | 'usages' | 'rename' | 'fixes' | 'surround' | 'made' | 'takes' | 'about' | 'tidy' | 'back' | 'forward' | 'text' | 'cycle';
export interface Act { id: string; name: string; mac: string; win: string; run?: Command; ask?: Asked; writes?: boolean }

const were = new WeakMap<EditorView, EditorSelection[]>();
const wider: Command = (v) => {
  const s = v.state.selection, w = s.main.empty ? v.state.wordAt(s.main.head) : null, l = were.get(v) ?? [];
  if (s.main.empty) l.length = 0;
  if (w) v.dispatch({ selection: EditorSelection.single(w.from, w.to), userEvent: 'select' }); else if (!selectParentSyntax(v)) return true;
  were.set(v, [...l, s]);
  return true;
};
const narrower: Command = (v) => { const s = were.get(v)?.pop(); if (s && s.main.to <= v.state.doc.length) v.dispatch({ selection: s, userEvent: 'select' }); return true; };
const twice: Command = (v) => {
  if (v.state.selection.main.empty) return copyLineDown(v);
  v.dispatch(v.state.changeByRange((r) => { const t = v.state.sliceDoc(r.from, r.to); return { changes: { from: r.to, insert: t }, range: EditorSelection.range(r.to, r.to + t.length) }; }), { userEvent: 'input', scrollIntoView: true });
  return true;
};
const join: Command = (v) => {
  const l = v.state.doc.lineAt(v.state.selection.main.head); if (l.to >= v.state.doc.length) return true;
  const n = v.state.doc.line(l.number + 1), a = l.from + l.text.trimEnd().length, b = n.from + /^\s*/.exec(n.text)![0].length;
  v.dispatch({ changes: { from: a, to: b, insert: n.text.trim() && l.text.trim() ? ' ' : '' }, selection: { anchor: a }, userEvent: 'delete.join' });
  return true;
};
const letters: Command = (v) => {
  v.dispatch(v.state.changeByRange((r) => { const w = r.empty ? v.state.wordAt(r.head) ?? r : r, t = v.state.sliceDoc(w.from, w.to), n = t === t.toUpperCase() ? t.toLowerCase() : t.toUpperCase(); return { changes: { from: w.from, to: w.to, insert: n }, range: r.empty ? r : EditorSelection.range(w.from, w.from + n.length) }; }), { userEvent: 'input' });
  return true;
};
const ends: Command = (v) => { const d = v.state.doc, l = v.state.selection.ranges.flatMap((r) => { const a = d.lineAt(r.from).number, b = d.lineAt(r.to), n = b.from === r.to && b.number > a ? b.number - 1 : b.number; return Array.from({ length: n - a + 1 }, (_, i) => EditorSelection.cursor(d.line(a + i).to)); }); v.dispatch({ selection: EditorSelection.create(l), userEvent: 'select' }); return true; };
const deep = (s: EditorState, at: number): string => /^\s*/.exec(s.doc.lineAt(at).text)![0];
/** to a new line under this one, wherever in it the caret is */
const below: Command = (v) => { const h = v.state.selection.main.head, l = v.state.doc.lineAt(h), t = `\n${deep(v.state, h)}${/[{([]$/.test(l.text.trimEnd()) ? '  ' : ''}`; v.dispatch({ changes: { from: l.to, insert: t }, selection: { anchor: l.to + t.length }, scrollIntoView: true, userEvent: 'input' }); return true; };
const above: Command = (v) => { const h = v.state.selection.main.head, l = v.state.doc.lineAt(h), t = deep(v.state, h); v.dispatch({ changes: { from: l.from, insert: `${t}\n` }, selection: { anchor: l.from + t.length }, scrollIntoView: true, userEvent: 'input' }); return true; };
/** the statement ended as it should be, and on to the next line */
const finish: Command = (v) => { const l = v.state.doc.lineAt(v.state.selection.main.head), t = l.text.trimEnd(); if (t.trim() && !/[;{},(:]$/.test(t) && !/^\s*(\/\/|\*)/.test(t)) v.dispatch({ changes: { from: l.from + t.length, to: l.to, insert: ';' }, userEvent: 'input' }); return below(v); };

const a = (id: string, name: string, mac: string, win: string, what: Command | Asked, writes = false): Act => ({ id, name, mac, win, writes, ...(typeof what === 'string' ? { ask: what } : { run: what }) });
export const ACTS: Act[] = [
  a('complete', 'Complete the word', 'Ctrl-Space', 'Ctrl-Space', startCompletion, true), a('statement', 'Complete the statement', 'Shift-Cmd-Enter', 'Ctrl-Shift-Enter', finish, true), a('fixes', 'Show what can be done here', 'Alt-Enter', 'Alt-Enter', 'fixes', true), a('takes', 'What this call takes', 'Cmd-p', 'Ctrl-p', 'takes'), a('about', 'What this is', 'F1', 'Ctrl-q', 'about'),
  a('made', 'Go to where it is made', 'Cmd-b', 'Ctrl-b', 'made'), a('usages', 'Find usages', 'Alt-F7', 'Alt-F7', 'usages'), a('structure', 'What is in this file', 'Cmd-F12', 'Ctrl-F12', 'structure'), a('back', 'Back', 'Cmd-[', 'Ctrl-Alt-ArrowLeft', 'back'), a('forward', 'Forward', 'Cmd-]', 'Ctrl-Alt-ArrowRight', 'forward'),
  a('everywhere', 'Search everywhere', 'Shift Shift', 'Shift Shift', 'everywhere'), a('action', 'Find action', 'Shift-Cmd-a', 'Ctrl-Shift-a', 'action'), a('recent', 'Files', 'Cmd-e', 'Ctrl-e', 'recent'), a('infiles', 'Find in all files', 'Shift-Cmd-f', 'Ctrl-Shift-f', 'files'),
  a('find', 'Find', 'Cmd-f', 'Ctrl-f', openFind), a('replace', 'Replace', 'Cmd-r', 'Ctrl-r', openReplace, true), a('next', 'Next found', 'Cmd-g', 'F3', findNext), a('prev', 'Found before', 'Shift-Cmd-g', 'Shift-F3', findPrevious), a('line', 'Go to line', 'Cmd-l', 'Ctrl-g', gotoLine),
  a('rename', 'Rename', 'Shift-F6', 'Shift-F6', 'rename', true), a('tidy', 'Reformat', 'Alt-Cmd-l', 'Ctrl-Alt-l', 'tidy', true), a('surround', 'Surround with', 'Alt-Cmd-t', 'Ctrl-Alt-t', 'surround', true),
  a('wrong', 'Next mistake', 'F2', 'F2', nextDiagnostic), a('wrongprev', 'Mistake before', 'Shift-F2', 'Shift-F2', previousDiagnostic),
  a('twice', 'Duplicate', 'Cmd-d', 'Ctrl-d', twice, true), a('drop', 'Delete the line', 'Cmd-Backspace', 'Ctrl-y', deleteLine, true), a('up', 'Move the line up', 'Shift-Alt-ArrowUp', 'Shift-Alt-ArrowUp', moveLineUp, true), a('down', 'Move the line down', 'Shift-Alt-ArrowDown', 'Shift-Alt-ArrowDown', moveLineDown, true),
  a('sup', 'Move the statement up', 'Shift-Cmd-ArrowUp', 'Ctrl-Shift-ArrowUp', moveLineUp, true), a('sdown', 'Move the statement down', 'Shift-Cmd-ArrowDown', 'Ctrl-Shift-ArrowDown', moveLineDown, true), a('join', 'Join the lines', 'Ctrl-Shift-j', 'Ctrl-Shift-j', join, true),
  a('below', 'New line under this one', 'Shift-Enter', 'Shift-Enter', below, true), a('above', 'New line over this one', 'Alt-Cmd-Enter', 'Ctrl-Alt-Enter', above, true), a('split', 'Split the line', 'Cmd-Enter', 'Ctrl-Enter', insertBlankLine, true), a('case', 'Capitals or small letters', 'Shift-Cmd-u', 'Ctrl-Shift-u', letters, true),
  a('text', 'Change the text', 'Alt-m', 'Alt-m', 'text', true), a('cycle', 'Next way of writing it', 'Cmd-u', 'Ctrl-u', 'cycle', true), a('comment', 'Comment the line', 'Cmd-/', 'Ctrl-/', toggleLineComment, true), a('block', 'Comment the block', 'Alt-Cmd-/', 'Ctrl-Shift-/', toggleBlockComment, true),
  a('wider', 'Select more', 'Alt-ArrowUp', 'Ctrl-w', wider), a('picked', 'Back to what was picked', 'Shift-Alt-m', 'Shift-Alt-m', undoSelection), a('narrower', 'Select less', 'Alt-ArrowDown', 'Ctrl-Shift-w', narrower), a('also', 'Select the next one like it', 'Ctrl-g', 'Alt-j', selectNextOccurrence), a('caretup', 'A caret on the line above too', 'Ctrl-Alt-ArrowUp', 'Ctrl-Alt-ArrowUp', addCursorAbove), a('caretdown', 'A caret on the line below too', 'Ctrl-Alt-ArrowDown', 'Ctrl-Alt-ArrowDown', addCursorBelow), a('carets', 'A caret at the end of each line picked', 'Shift-Alt-g', 'Shift-Alt-g', ends), a('all', 'Select all like it', 'Ctrl-Cmd-g', 'Ctrl-Shift-Alt-j', selectSelectionMatches), a('match', 'To the matching bracket', 'Ctrl-m', 'Ctrl-Shift-m', cursorMatchingBracket),
  a('fold', 'Fold', 'Cmd--', 'Ctrl--', foldCode), a('unfold', 'Unfold', 'Cmd-=', 'Ctrl-=', unfoldCode), a('foldall', 'Fold all', 'Shift-Cmd--', 'Ctrl-Shift--', foldAll), a('unfoldall', 'Unfold all', 'Shift-Cmd-=', 'Ctrl-Shift-=', unfoldAll),
];
const SIGN: Record<string, string> = { Cmd: '⌘', Shift: '⇧', Alt: '⌥', Ctrl: '⌃', Enter: '↩', Backspace: '⌫', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
export const keyShown = (x: Act): string => { const k = MAC ? x.mac : x.win, p = k.endsWith('--') ? [...k.slice(0, -2).split('-'), '-'] : k.split('-'); return MAC ? k === 'Shift Shift' ? '⇧ ⇧' : p.map((s) => SIGN[s] ?? s.toUpperCase()).join('') : p.map((s) => (s.length === 1 ? s.toUpperCase() : s.replace('Arrow', ''))).join('+'); };

export const keysOn = (asked: (what: Asked, v: EditorView) => void, still: (v: EditorView) => boolean) => {
  const bound = ACTS.filter((x) => x.mac !== 'Shift Shift').map((x): KeyBinding => ({ key: x.win, mac: x.mac, preventDefault: true, run: (v) => { if (x.writes && still(v)) return true; if (x.ask) { asked(x.ask, v); return true; } return x.run!(v); } }));
  return [
    history(),
    Prec.high(keymap.of([{ key: 'Tab', run: (v) => acceptCompletion(v) || (v.state.selection.main.empty && !still(v) ? (v.dispatch(v.state.replaceSelection(v.state.facet(indentUnit) === '\t' ? '\t' : ' '.repeat(v.state.tabSize - ((v.state.selection.main.head - v.state.doc.lineAt(v.state.selection.main.head).from) % v.state.tabSize))), { userEvent: 'input', scrollIntoView: true }), true) : indentMore(v)), shift: indentLess },
      ...(MAC ? [{ key: 'Cmd-ArrowDown', run: (v: EditorView) => { asked('made', v); return true; } }] : []), ...bound])),
    keymap.of([...historyKeymap, ...defaultKeymap]),
  ];
};
export { copyLineUp };
