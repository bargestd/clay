// The box code is written in (docs/research/script-editor): CodeMirror drawn in a colour scheme of WebStorm's (./scheme.ts), with its keys
// (./keys.ts), and TypeScript's language server behind it (./help.ts). Fetched when the first one opens; ./Code.tsx is what windows use.
import { autocompletion, closeBrackets, closeBracketsKeymap, completionStatus } from '@codemirror/autocomplete';
import { cpp } from '@codemirror/lang-cpp';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { rust } from '@codemirror/lang-rust';
import { bracketMatching, codeFolding, foldGutter, indentOnInput, indentUnit } from '@codemirror/language';
import { forEachDiagnostic, lintGutter } from '@codemirror/lint';
import { highlightSelectionMatches, search, searchKeymap, searchPanelOpen } from '@codemirror/search';
import { Compartment, EditorState, Transaction, type Extension } from '@codemirror/state';
import { crosshairCursor, drawSelection, dropCursor, EditorView, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, keymap, lineNumbers, rectangularSelection } from '@codemirror/view';
import { useEffect, useRef, useState } from 'react';
import type { CodeProps } from './Code';
import { changesOf, editsOf, fixes, fixOf, helpOn, madeAt, offOf, outline, posOf, renameable, renamed, showFaults, shutTip, takes, tidied, usedAt, type Place, type Sym } from './help';
import { ACTS, closeSearchPanel, keyShown, keysOn, type Asked } from './keys';
import { schemeNow, useCodeSet } from './prefs';
import type { Lang } from './scheme';
import { helps, hold, paths, put, textOf, type Edits } from './talk';
import { themeOf } from './theme';
import './code.css';

const langOf = (f: string): Lang | null => (/\.(js|mjs|ts)$/.test(f) ? 'js' : /\.rs$/.test(f) ? 'rust' : /\.(cpp|cc|h|hpp)$/.test(f) ? 'cpp' : /\.json$/.test(f) ? 'json' : null);
const parserOf = (l: Lang | null): Extension => (l === 'js' ? javascript({ typescript: false }) : l === 'rust' ? rust() : l === 'cpp' ? cpp() : l === 'json' ? json() : []);
interface Row { id: string; name: string; sub?: string; key?: string; run(): void }
interface Box { v: EditorView; p: CodeProps; ask(what: Asked, v: EditorView): void }
/** what is open now, by its path: a state kept from before is not tied to the window it was in */
const boxes = new Map<string, Box>(), kept = new Map<string, { state: EditorState; top: number }>();
const look = new Compartment(), can = new Compartment();
const been: Place[] = []; let beenAt = -1, goingTo: Place | null = null;

const nameOf = (path: string): string => path.replace(/^(scripts|plugins)\//, '');
const lineOf = (path: string, n: number): string => textOf(path).split('\n')[n]?.trim().slice(0, 90) ?? '';
/** what every file is to become, the open one by its own undo */
function apply(b: Box, path: string, e: Edits | null): number {
  const all = editsOf(e);
  for (const [p, l] of all) {
    if (p === path) b.v.dispatch({ changes: changesOf(b.v.state.doc, l), userEvent: 'input.rename' });
    else { const s = EditorState.create({ doc: textOf(p) }); b.p.write?.(p, s.update({ changes: changesOf(s.doc, l) }).state.doc.toString()); }
  }
  return all.length;
}

function made(path: string, text: string): EditorState {
  const lang = langOf(path), on = (): Box | undefined => boxes.get(path), set = useCodeSet.getState();
  return EditorState.create({ doc: text, extensions: [
    look.of(themeOf(schemeNow(set), lang ?? 'js', set.size, set.joined)), can.of(EditorState.readOnly.of(false)),
    // (over everything: what is asked by a key with the mouse, and Shift twice)
    EditorView.domEventHandlers({
      mousedown(e, v) { if (!(e.metaKey || e.ctrlKey) || e.button || e.altKey || e.shiftKey || lang !== 'js') return false; const at = v.posAtCoords({ x: e.clientX, y: e.clientY }); if (at === null) return false; e.preventDefault(); v.dispatch({ selection: { anchor: at } }); on()?.ask('made', v); return true; },
    }),
    lineNumbers(), highlightActiveLineGutter(), lintGutter(), foldGutter({ openText: '⌄', closedText: '›' }), codeFolding({ placeholderText: '…' }), highlightSpecialChars(), drawSelection({ cursorBlinkRate: 1060 }), dropCursor(),
    EditorState.allowMultipleSelections.of(true), rectangularSelection(), crosshairCursor(), highlightActiveLine(), EditorState.tabSize.of(2), indentUnit.of('  '), indentOnInput(), bracketMatching(), closeBrackets(), highlightSelectionMatches({ minSelectionLength: 2 }),
    search({ top: true }), parserOf(lang), lang === 'js' ? helpOn(path) : autocompletion(),
    keymap.of(closeBracketsKeymap), keymap.of(searchKeymap.filter((k) => k.key === 'Escape' || k.key === 'F3' || k.key === 'Mod-g')), keysOn((w, v) => on()?.ask(w, v), () => on()?.p.still ?? true),
    // (Escape goes out of the box only when nothing in it is left to shut)
    keymap.of([{ key: 'Escape', run: (v) => { if (completionStatus(v.state)) return false; if (shutTip(v)) return true; if (searchPanelOpen(v.state)) return closeSearchPanel(v); if (v.state.selection.ranges.length > 1 || !v.state.selection.main.empty) { v.dispatch({ selection: { anchor: v.state.selection.main.head } }); return true; } v.contentDOM.blur(); return true; } }]),
    EditorView.updateListener.of((u) => { if (u.docChanged && !u.transactions.some((t) => t.annotation(Transaction.remote))) on()?.p.type(u.state.doc.toString()); }),
    EditorView.contentAttributes.of({ 'aria-label': nameOf(path), spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }),
  ] });
}

export default function CodeBox(p: CodeProps) {
  const at = useRef<HTMLDivElement>(null), box = useRef<Box | null>(null), set = useCodeSet(), scheme = schemeNow(set), [pop, setPop] = useState<{ title: string; rows?: Row[]; find?(q: string): Row[]; name?: string; done?(v: string): void } | null>(null);
  const [state, setState] = useState({ line: 1, col: 1, picked: 0, bad: 0, warn: 0 }), [note, setNote] = useState(''), path = p.path;
  const shut = (): void => { setPop(null); box.current?.v.focus(); };
  const said = (t: string): void => { setNote(t); setTimeout(() => setNote((n) => (n === t ? '' : n)), 3500); };

  const go = (to: Place, keep = true): void => {
    const b = box.current!;
    if (keep) { been.length = beenAt + 1; been.push({ path, from: posOf(b.v.state.doc, b.v.state.selection.main.head), to: posOf(b.v.state.doc, b.v.state.selection.main.head) }, to); beenAt = been.length - 1; }
    if (to.path === path) { const d = b.v.state.doc, a = offOf(d, to.from); b.v.dispatch({ selection: { anchor: a }, effects: EditorView.scrollIntoView(a, { y: 'center' }) }); b.v.focus(); }
    else if (p.go) { goingTo = to; p.go(to.path, to.from.line + 1); }
  };
  const rowsOf = (l: Place[]): Row[] => l.map((x, i) => ({ id: `${x.path} ${x.from.line} ${i}`, name: lineOf(x.path, x.from.line) || nameOf(x.path), sub: `${nameOf(x.path)}:${x.from.line + 1}`, run: () => go(x) }));
  const files = (): Row[] => paths().filter((x) => x !== path && x.split('/')[0] === path.split('/')[0]).map((x) => ({ id: x, name: nameOf(x), sub: 'file', run: () => go({ path: x, from: { line: 0, character: 0 }, to: { line: 0, character: 0 } }) }));
  const acts = (): Row[] => ACTS.filter((x) => !['action', 'everywhere'].includes(x.id) && !(p.still && x.writes)).map((x) => ({ id: x.id, name: x.name, key: keyShown(x), run: () => { const v = box.current!.v; v.focus(); if (x.ask) ask(x.ask, v); else x.run!(v); } }));
  const symbols = async (): Promise<Row[]> => (await outline(path)).map((s: Sym, i) => ({ id: `${i}`, name: `${'  '.repeat(s.deep ?? 0)}${s.name}`, sub: `line ${s.selectionRange.start.line + 1}`, run: () => go({ path, from: s.selectionRange.start, to: s.selectionRange.end }) }));
  const ask = (what: Asked, v: EditorView): void => {
    const pos = v.state.selection.main.head;
    // (nothing is said to be missing while the one who knows is not there yet)
    const none = (t: string): void => said(helps() ? t : 'The help for scripts is not running');
    if (what === 'made') void madeAt(v, path, pos).then((l) => { if (!l.length) none('Nothing here leads anywhere'); else if (l.some((x) => x.path === path && pos >= offOf(v.state.doc, x.from) && pos <= offOf(v.state.doc, x.to))) ask('usages', v); else if (l[0].path.startsWith('clay/')) p.go?.(l[0].path, l[0].from.line + 1); else if (l.length === 1) go(l[0]); else setPop({ title: 'Made in', rows: rowsOf(l) }); });
    else if (what === 'usages') void usedAt(v, path, pos).then((l) => { const here = l.filter((x) => !x.path.startsWith('clay/')); if (here.length) setPop({ title: `Used ${here.length} ${here.length === 1 ? 'time' : 'times'}`, rows: rowsOf(here) }); else none('It is not used'); });
    else if (what === 'structure') void symbols().then((rows) => (rows.length ? setPop({ title: 'What is in this file', rows }) : none('Nothing in this file has a name')));
    else if (what === 'recent') setPop({ title: 'Files', rows: files() });
    else if (what === 'action') setPop({ title: 'Find action', rows: acts() });
    else if (what === 'everywhere') void symbols().then((s) => setPop({ title: 'Search everywhere', rows: [...files(), ...s, ...acts()] }));
    else if (what === 'files') setPop({ title: 'Find in all files', find: (q) => (q.length < 2 ? [] : paths().flatMap((x) => textOf(x).split('\n').flatMap((t, line): Row[] => { const c = t.toLowerCase().indexOf(q.toLowerCase()); return c < 0 ? [] : [{ id: `${x} ${line}`, name: t.trim().slice(0, 90), sub: `${nameOf(x)}:${line + 1}`, run: () => go({ path: x, from: { line, character: c }, to: { line, character: c + q.length } }) }]; })).slice(0, 200)) });
    else if (what === 'fixes') void fixes(v, path).then((l) => (l.length ? setPop({ title: 'What can be done here', rows: l.map((f, i) => ({ id: `${i}`, name: f.title, run: () => void fixOf(f).then((e) => { if (!apply(box.current!, path, e)) said('Nothing was changed'); }) })) }) : none('Nothing to do here')));
    else if (what === 'rename') void renameable(v, path, pos).then((name) => (name ? setPop({ title: `Rename ${name}`, name, done: (to) => { if (to && to !== name) void renamed(v, path, pos, to).then((e) => { if (editsOf(e).some(([p2]) => p2.startsWith('clay/'))) { said('That name is Clay’s own'); return; } const n = apply(box.current!, path, e); said(n ? `Renamed in ${n} ${n === 1 ? 'file' : 'files'}` : 'It cannot be renamed'); }); } }) : none('This cannot be renamed')));
    else if (what === 'takes') void takes(v, path);
    else if (what === 'about') { const c = v.coordsAtPos(pos); if (c) v.contentDOM.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: c.left + 1, clientY: (c.top + c.bottom) / 2 })); }
    else if (what === 'tidy') void tidied(v, path).then((ok) => { if (!ok) none('It was not reformatted'); });
    else if (what === 'back' || what === 'forward') { const n = beenAt + (what === 'back' ? -1 : 1); if (been[n]) { beenAt = n; go(been[n], false); } }
    else if (what === 'surround') {
      const s = v.state, h = s.selection.main, a = s.doc.lineAt(h.from), b = s.doc.lineAt(h.to), pad = /^\s*/.exec(a.text)![0], body = s.sliceDoc(a.from, b.to).split('\n').map((l) => (l ? `  ${l}` : l)).join('\n');
      const put2 = (head: string, tail: string, sel: number): Row => ({ id: head, name: `${head.trim()} … ${tail.trim()}`, run: () => { v.dispatch({ changes: { from: a.from, to: b.to, insert: `${pad}${head}\n${body}\n${pad}${tail}` }, selection: { anchor: a.from + pad.length + sel }, userEvent: 'input' }); v.focus(); } });
      setPop({ title: 'Surround with', rows: [put2('if () {', '}', 4), put2('for (const one of ) {', '}', 18), put2('while () {', '}', 7), put2('try {', '} catch (e) {\n' + pad + '}', 5), put2('{', '}', 1), put2('this.after(1, () => {', '});', 11), put2('this.every(1, () => {', '});', 11)] });
    }
  };

  useEffect(() => {
    const let1 = hold(), was = kept.get(path), st = was && was.state.doc.toString() === p.text ? was.state : made(path, p.text), b = { p, ask } as Box;
    boxes.set(path, b); box.current = b;
    const told = (v: EditorView): void => { const s = v.state, h = s.selection.main, l = s.doc.lineAt(h.head); let bad = 0, warn = 0; forEachDiagnostic(s, (d) => { if (d.severity === 'error') bad++; else if (d.severity === 'warning') warn++; }); const n = { line: l.number, col: h.head - l.from + 1, picked: s.selection.ranges.reduce((k, r) => k + r.to - r.from, 0), bad, warn }; setState((o) => (JSON.stringify(o) === JSON.stringify(n) ? o : n)); };
    const v = b.v = new EditorView({ state: st, parent: at.current!, dispatchTransactions(trs, view) { view.update(trs); told(view); } });
    told(v);
    if (was) v.requestMeasure({ read: () => 0, write: () => { v.scrollDOM.scrollTop = was.top; } });
    if (goingTo?.path === path) { const g = goingTo; goingTo = null; const a = offOf(v.state.doc, g.from); v.dispatch({ selection: { anchor: a }, effects: EditorView.scrollIntoView(a, { y: 'center' }) }); v.focus(); }
    // (Shift twice, with nothing between)
    let up = 0, clean = false;
    const down = (e: KeyboardEvent): void => { clean = e.key === 'Shift' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey; if (!clean) up = 0; }, off = (e: KeyboardEvent): void => { if (e.key !== 'Shift' || !clean) return; const t = performance.now(); if (t - up < 350) { up = 0; box.current?.ask('everywhere', v); } else up = t; };
    const D = v.dom; D.addEventListener('keydown', down); D.addEventListener('keyup', off); D.addEventListener('pointerdown', () => { up = 0; });
    return () => { kept.set(path, { state: v.state, top: v.scrollDOM.scrollTop }); if (kept.size > 40) kept.delete(kept.keys().next().value!); boxes.delete(path); v.destroy(); let1(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);
  useEffect(() => { const b = box.current; if (b) { b.p = p; b.ask = ask; } });
  // (written by somebody else, or put back: only what differs is changed, so that the caret stays)
  useEffect(() => {
    const v = box.current?.v; if (!v) return;
    const was = v.state.doc.toString(), now = p.text;
    if (was === now) return;
    let a = 0, b = 0; const n = Math.min(was.length, now.length);
    while (a < n && was[a] === now[a]) a++;
    while (b < n - a && was[was.length - 1 - b] === now[now.length - 1 - b]) b++;
    v.dispatch({ changes: { from: a, to: was.length - b, insert: now.slice(a, now.length - b) }, annotations: Transaction.remote.of(true) });
  }, [p.text, path]);
  useEffect(() => { box.current?.v.dispatch({ effects: look.reconfigure(themeOf(scheme, langOf(path) ?? 'js', set.size, set.joined)) }); }, [scheme, set.size, set.joined, path]);
  useEffect(() => { box.current?.v.dispatch({ effects: can.reconfigure(EditorState.readOnly.of(p.still)) }); }, [p.still, path]);
  const faults = JSON.stringify(p.bad);
  useEffect(() => { box.current?.v.dispatch({ effects: showFaults(JSON.parse(faults) as CodeProps['bad']) }); }, [faults, path]);
  useEffect(() => { const l = p.to; if (l && l.path === path && box.current) go({ path, from: { line: l.line - 1, character: 0 }, to: { line: l.line - 1, character: 0 } }, false); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [p.to, path]);
  // (the project's others are told too, and one that is gone is taken away)
  useEffect(() => { const top = path.split('/')[0]; for (const [f, t] of Object.entries(p.others ?? {})) put(f, t); for (const f of paths()) if (f.split('/')[0] === top && f !== path && p.others && !(f in p.others)) put(f, null); }, [p.others, path]);

  return (
    <div className="sc-code ck-box" data-scheme={scheme.name} style={{ ['--ck-back' as string]: scheme.ui.back, ['--ck-text' as string]: scheme.ui.text, ['--ck-popup' as string]: scheme.ui.popup, ['--ck-select' as string]: scheme.ui.select, colorScheme: scheme.dark ? 'dark' : 'light' }}>
      <div className="ck-at" ref={at} />
      {pop && <Pick key={pop.title} {...pop} shut={shut} />}
      <div className="ck-foot">
        <span role="status">{note}</span><span className="push-right" />
        {(state.bad > 0 || state.warn > 0) && <button type="button" title="To the next one" onClick={() => { const v = box.current!.v; ACTS.find((x) => x.id === 'wrong')!.run!(v); v.focus(); }}>{[state.bad && `${state.bad} ${state.bad === 1 ? 'error' : 'errors'}`, state.warn && `${state.warn} ${state.warn === 1 ? 'warning' : 'warnings'}`].filter(Boolean).join(', ')}</button>}
        <span>{state.line}:{state.col}{state.picked ? ` (${state.picked} selected)` : ''}</span>
        {p.foot}
      </div>
    </div>
  );
}

/** a list to pick from by typing, over the code; or one line to fill in */
function Pick({ title, rows, find, name, done, shut }: { title: string; rows?: Row[]; find?(q: string): Row[]; name?: string; done?(v: string): void; shut(): void }) {
  const [q, setQ] = useState(name ?? ''), [on, setOn] = useState(0), list = useRef<HTMLDivElement>(null);
  const w = q.toLowerCase().split(/\s+/).filter(Boolean), l = done ? [] : find ? find(q.trim()) : (rows ?? []).filter((r) => w.every((x) => `${r.name} ${r.sub ?? ''}`.toLowerCase().includes(x))).slice(0, 200), n = Math.min(on, l.length - 1);
  useEffect(() => { list.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }, [n]);
  const take = (r?: Row): void => { if (done) { shut(); done(q.trim()); } else if (r) { shut(); r.run(); } };
  return (
    <div className="ck-pick" role="dialog" aria-label={title} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) shut(); }}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); shut(); } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); take(l[n]); } else if (e.key === 'ArrowDown') { e.preventDefault(); setOn((n + 1) % Math.max(1, l.length)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setOn((n - 1 + l.length) % Math.max(1, l.length)); } }}>
      <header>{title}</header>
      <input autoFocus value={q} aria-label={title} placeholder={done ? '' : 'Type to find'} spellCheck={false} onFocus={(e) => e.target.select()} onChange={(e) => { setQ(e.target.value); setOn(0); }} />
      {!done && <div className="su-thin" ref={list} role="listbox" aria-label={title}>{l.map((r, i) => <button type="button" role="option" aria-selected={i === n} tabIndex={-1} key={r.id} className={i === n ? 'on' : ''} onPointerMove={() => setOn(i)} onClick={() => take(r)}><span>{r.name}</span>{r.sub && <small>{r.sub}</small>}{r.key && <kbd>{r.key}</kbd>}</button>)}
        {!l.length && <p>{find && q.trim().length < 2 ? 'Two letters or more' : 'Nothing by that name'}</p>}</div>}
    </div>
  );
}
