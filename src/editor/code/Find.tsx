// Find and Replace over the code, laid out as WebStorm's (after Kobina's own, 31 Dec 2026): what is looked for and what it becomes on the
// left, what to do with it on the right. The search itself is CodeMirror's; the limits (where to look, what is left out) are kept here.
import { syntaxTree } from '@codemirror/language';
import { closeSearchPanel, findNext, findPrevious, getSearchQuery, openSearchPanel, search, SearchQuery, selectMatches, setSearchQuery } from '@codemirror/search';
import { type ChangeDesc, type EditorState, type Extension, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, type Panel, type ViewUpdate } from '@codemirror/view';
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { drawn } from '../frame/drawn';

type Span = { from: number; to: number };
interface Limits { /** what was left out by hand */ out: Span[]; /** nowhere but here */ only: Span | null }
const limit = StateEffect.define<Partial<Limits>>(), NONE: Limits = { out: [], only: null };
const moved = (s: Span, c: ChangeDesc): Span => ({ from: c.mapPos(s.from, 1), to: c.mapPos(s.to, -1) });
const limits = StateField.define<Limits>({
  create: () => NONE,
  update(v, tr) {
    if (tr.docChanged && v !== NONE) v = { out: v.out.map((s) => moved(s, tr.changes)).filter((s) => s.to > s.from), only: v.only && moved(v.only, tr.changes) };
    for (const e of tr.effects) if (e.is(limit)) v = { ...v, ...e.value };
    return v;
  },
  provide: (f) => EditorView.decorations.from(f, (v) => Decoration.set([...v.out.map((s) => Decoration.mark({ class: 'ck-out' }).range(s.from, s.to)), ...(v.only && v.only.to > v.only.from ? [Decoration.mark({ class: 'ck-only' }).range(v.only.from, v.only.to)] : [])], true)),
});

const WHERE = { all: 'Anywhere', comments: 'Only in comments', strings: 'Only in texts', nocomments: 'Not in comments', nostrings: 'Not in texts', code: 'Neither in comments nor in texts' } as const;
type Where = keyof typeof WHERE;
interface Way { caps: boolean; word: boolean; re: boolean; keep: boolean; where: Where }
/** how it was last searched: the next file starts the same way */
let way: Way = { caps: false, word: false, re: false, keep: false, where: 'all' }, becomes = '';
const been = { find: [] as string[], replace: [] as string[] };
const note = (k: keyof typeof been, t: string): void => { if (t) been[k] = [t, ...been[k].filter((x) => x !== t)].slice(0, 12); };

function fits(w: Where) {
  return (_: string, s: EditorState, from: number, to: number): boolean => {
    const l = s.field(limits);
    if (l.only && (from < l.only.from || to > l.only.to) || l.out.some((o) => o.from === from && o.to === to)) return false;
    if (w === 'all') return true;
    let com = false, str = false;
    for (let n: ReturnType<ReturnType<typeof syntaxTree>['resolveInner']> | null = syntaxTree(s).resolveInner(from, 1); n; n = n.parent) { if (/Comment/.test(n.name)) com = true; else if (/String|CharLiteral/.test(n.name)) str = true; }
    return w === 'comments' ? com : w === 'strings' ? str : w === 'nocomments' ? !com : w === 'nostrings' ? !str : !com && !str;
  };
}
const queryOf = (text: string, w: Way): SearchQuery => new SearchQuery({ search: text, replace: becomes, literal: true, caseSensitive: w.caps, wholeWord: w.word, regexp: w.re, test: fits(w.where) });
type Hit = Span & { match?: RegExpExecArray };
const MOST = 9999;
function hits(s: EditorState): Hit[] {
  const q = getSearchQuery(s), out: Hit[] = [];
  if (!q.valid) return out;
  for (const c = q.getCursor(s) as Iterator<Hit>; out.length < MOST;) { const n = c.next(); if (n.done) break; out.push({ from: n.value.from, to: n.value.to, match: n.value.match }); }
  return out;
}
/** what a found piece becomes: $1 and $& with a pattern, and its capitals kept if asked */
function turned(s: EditorState, h: Hit, w: Way): string {
  const was = s.sliceDoc(h.from, h.to), m = h.match;
  let t = w.re && m ? becomes.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\$(\$|&|\d{1,2})/g, (all, k: string) => (k === '$' ? '$' : k === '&' ? m[0] : +k > 0 && +k < m.length ? m[+k] ?? '' : all)) : becomes;
  if (w.keep && was.toLowerCase() !== was.toUpperCase()) t = was === was.toUpperCase() && was.length > 1 ? t.toUpperCase() : was === was.toLowerCase() ? t.toLowerCase() : was[0] === was[0].toUpperCase() ? t.charAt(0).toUpperCase() + t.slice(1) : t;
  return t;
}
const show = (v: EditorView, h: Span): void => v.dispatch({ selection: { anchor: h.from, head: h.to }, effects: EditorView.scrollIntoView(h.from, { y: 'center' }), userEvent: 'select.search' });

const Glass = drawn(['M10 4.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 0 0 0-11z', 'M14 14l4 4', 'M17.5 9l2 2l2-2']), Return = drawn(['M19 6.5v5.5H5.5', 'M9.5 8L5.5 12l4 4']), Words = drawn(['M4 11v4h16v-4']), Up = drawn(['M12 19V5.5', 'M6.5 11L12 5.5l5.5 5.5']), Down = drawn(['M12 5v13.5', 'M6.5 13l5.5 5.5l5.5-5.5']);
const Funnel = drawn(['M4 5h16l-6.2 7.5V19l-3.6-2v-4.5z']), Dots = drawn([5.5, 12, 18.5].map((y) => ({ d: `M10.8 ${y}a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0 -2.4 0z`, fill: 'currentColor', line: null }))), Shut = drawn(['M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 0 0 0-17z', 'M9 9l6 6M15 9l-6 6']);

interface Pick { name: string; on?: boolean; off?: boolean; run(): void }
/** a button and its list */
function Drop({ label, icon, lit, rows, none }: { label: string; icon: ReactNode; lit?: boolean; rows: Pick[]; none?: string }) {
  const [open, setOpen] = useState(false), at = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (open) at.current?.querySelector<HTMLElement>('.ck-menu button:not(:disabled)')?.focus(); }, [open]);
  const step = (e: KeyboardEvent): void => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); at.current?.querySelector('button')?.focus(); }
    const l = [...at.current!.querySelectorAll<HTMLElement>('.ck-menu button:not(:disabled)')], d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (d && l.length) { e.preventDefault(); l[(l.indexOf(document.activeElement as HTMLElement) + d + l.length) % l.length].focus(); }
  };
  return (
    <span className="ck-drop" ref={at} onKeyDown={step} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button type="button" className={lit ? 'on' : ''} aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{icon}</button>
      {open && <span className="ck-menu" role="menu" aria-label={label}>
        {rows.map((r, i) => <button type="button" role={r.on === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={r.on} disabled={r.off} key={i} className={r.on ? 'on' : ''} onClick={() => { setOpen(false); r.run(); }}>{r.name}</button>)}
        {!rows.length && <em>{none}</em>}
      </span>}
    </span>
  );
}

function Bar({ v, box }: { v: EditorView; box: Live }) {
  useSyncExternalStore(box.on, () => box.n);
  const [text, setText] = useState(() => getSearchQuery(v.state).search), [to, setTo] = useState(becomes), [w, setW] = useState(way), find = useRef<HTMLTextAreaElement>(null), rep = useRef<HTMLTextAreaElement>(null), first = useRef(true);
  const s = v.state, still = s.readOnly, both = box.both && !still, lim = s.field(limits), now = getSearchQuery(s);
  // (Find asked for again with something picked: that is what is looked for)
  useEffect(() => { const q = box.asked; if (q !== null) { box.asked = null; setText(q); } });
  useEffect(() => {
    way = w; becomes = to; v.dispatch({ effects: setSearchQuery.of(queryOf(text, w)) });
    if (first.current) { first.current = false; return; }
    const at = v.state.selection.main, l = hits(v.state); if (text && l.length && !l.some((h) => h.from === at.from && h.to === at.to)) show(v, l.find((h) => h.from >= at.from) ?? l[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, w, v]);
  useEffect(() => { becomes = to; }, [to]);
  useEffect(() => { if (box.focus) { const el = box.focus === 'replace' && both ? rep.current : find.current; box.focus = ''; el?.focus(); el?.select(); } });
  const l = now.search ? hits(s) : [], sel = s.selection.main, at = l.findIndex((h) => h.from === sel.from && h.to === sel.to), broken = !!text && w.re && !now.valid;
  const next = (back = false): void => { note('find', text); (back ? findPrevious : findNext)(v); };
  const one = (): void => {
    note('find', text); note('replace', to); becomes = to;
    if (at < 0) { findNext(v); return; }
    const t = turned(s, l[at], w); v.dispatch({ changes: { ...l[at], insert: t }, selection: { anchor: l[at].from + t.length }, userEvent: 'input.replace' }); findNext(v);
  };
  const all = (): void => { note('find', text); note('replace', to); becomes = to; if (l.length) v.dispatch({ changes: l.map((h) => ({ from: h.from, to: h.to, insert: turned(s, h, w) })), userEvent: 'input.replace.all' }); };
  // (the search is asked again, as what it may find is other now)
  const bound = (p: Partial<Limits>): void => v.dispatch({ effects: [limit.of(p), setSearchQuery.of(queryOf(text, w))] });
  const leave = (): void => { if (at < 0) { findNext(v); return; } bound({ out: [...lim.out, { from: l[at].from, to: l[at].to }] }); findNext(v); };
  const shut = (): void => { shutFind(v); v.focus(); };
  const line = (el: HTMLTextAreaElement | null, set: (t: string) => void): void => { if (!el) return; el.setRangeText('\n', el.selectionStart, el.selectionEnd, 'end'); set(el.value); el.focus(); };
  const flag = (k: 'caps' | 'word' | 're' | 'keep', label: string, icon: ReactNode): ReactNode => <button type="button" className={w[k] ? 'on' : ''} aria-pressed={w[k]} aria-label={label} title={label} onClick={() => setW({ ...w, [k]: !w[k] })}>{icon}</button>;
  const keys = (e: KeyboardEvent): void => {
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), F = e.target instanceof HTMLTextAreaElement;
    if (e.key === 'Escape') shut();
    else if (e.key === 'Enter' && F && !e.nativeEvent.isComposing && !e.altKey) { if (e.target === rep.current && !mod) one(); else next(e.shiftKey); }
    else if (e.key === 'F3' || mod && k === 'g') next(e.shiftKey);
    else if (mod && (k === 'f' || k === 'r') && !e.shiftKey && !e.altKey) { box.focus = k === 'r' ? 'replace' : 'find'; if (k === 'r') box.both = true; box.tell(); }
    else { e.stopPropagation(); return; }
    e.preventDefault(); e.stopPropagation();
  };
  const rows = (t: string): number => Math.min(6, t.split('\n').length), field = { spellCheck: false, autoCapitalize: 'off', autoCorrect: 'off', autoComplete: 'off' } as const;
  return (
    <div className="ck-find" role="search" onKeyDown={keys}>
      <div className="ck-fl">
        <div className={broken ? 'bad' : ''}>
          <Drop label="Searched before" icon={<Glass size={16} />} rows={been.find.map((t) => ({ name: t, run: () => { setText(t); find.current?.focus(); } }))} none="Nothing yet" />
          <textarea ref={find} name="search" {...{ 'main-field': 'true' }} {...field} rows={rows(text)} value={text} placeholder="Search" aria-label="Search" onChange={(e) => setText(e.target.value)} />
          <button type="button" aria-label="A new line in it" title="A new line in it" onClick={() => line(find.current, setText)}><Return size={16} /></button>
          {flag('caps', 'Capitals matter', <b>Aa</b>)}{flag('word', 'Whole words', <Words size={16} />)}{flag('re', 'As a pattern (regular expression)', <b>(.*)</b>)}
        </div>
        {both && <div>
          <Drop label="Put in before" icon={<Glass size={16} />} rows={been.replace.map((t) => ({ name: t, run: () => { setTo(t); rep.current?.focus(); } }))} none="Nothing yet" />
          <textarea ref={rep} name="replace" {...field} rows={rows(to)} value={to} placeholder="Replace" aria-label="Replace" onChange={(e) => setTo(e.target.value)} />
          <button type="button" aria-label="A new line in what is put in" title="A new line in it" onClick={() => line(rep.current, setTo)}><Return size={16} /></button>
          {flag('keep', 'Keep the capitals of what was there', <b className="abc">ABC</b>)}
        </div>}
      </div>
      <div className="ck-fr">
        <div>
          <span className="ck-n" role="status">{broken ? 'Not a pattern' : !text ? '' : at >= 0 ? `${at + 1}/${l.length}` : `${l.length}${l.length === MOST ? '+' : ''} ${l.length === 1 ? 'result' : 'results'}`}</span>
          <button type="button" aria-label="The one before" title="The one before (Shift Enter)" disabled={!l.length} onClick={() => next(true)}><Up size={16} /></button>
          <button type="button" aria-label="The next one" title="The next one (Enter)" disabled={!l.length} onClick={() => next()}><Down size={16} /></button>
          <Drop label="Where to look" icon={<Funnel size={16} />} lit={w.where !== 'all'} rows={(Object.keys(WHERE) as Where[]).map((k) => ({ name: WHERE[k], on: w.where === k, run: () => setW({ ...w, where: k }) }))} />
          <Drop label="More" icon={<Dots size={16} />} lit={!!lim.only} rows={[
            { name: 'Pick all that is found', off: !l.length, run: () => { selectMatches(v); v.focus(); } },
            lim.only ? { name: 'Look in the whole file again', run: () => bound({ only: null }) } : { name: 'Look only in what is picked', off: sel.empty, run: () => bound({ only: { from: sel.from, to: sel.to } }) },
            { name: `Take back what was excluded${lim.out.length ? ` (${lim.out.length})` : ''}`, off: !lim.out.length, run: () => bound({ out: [] }) },
          ]} />
          <button type="button" className="shut" aria-label="Shut" title="Shut (Escape)" onClick={shut}><Shut size={18} /></button>
        </div>
        {both && <div>
          <button type="button" className="do" disabled={!l.length} onClick={one}>Replace</button>
          <button type="button" className="do" disabled={!l.length} onClick={all}>Replace all</button>
          <button type="button" className="do" title="Leave this one out" disabled={!l.length} onClick={leave}>Exclude</button>
        </div>}
      </div>
    </div>
  );
}

/** what the box's own events tell the bar */
interface Live { n: number; asked: string | null; both: boolean; focus: '' | 'find' | 'replace'; tell(): void; on(f: () => void): () => void }
const lives = new WeakMap<EditorView, Live>();
let wants = false;
function panel(v: EditorView): Panel {
  const dom = document.createElement('div'), l = new Set<() => void>(), root = createRoot(dom);
  const live: Live = { n: 0, asked: null, both: wants, focus: '', tell() { live.n++; for (const f of l) f(); }, on: (f) => { l.add(f); return () => l.delete(f); } };
  wants = false; lives.set(v, live); dom.className = 'ck-search';
  root.render(<Bar v={v} box={live} />);
  return {
    dom, top: true,
    mount() { live.focus ||= live.both ? 'replace' : 'find'; live.tell(); },
    update(u: ViewUpdate) {
      for (const t of u.transactions) for (const e of t.effects) if (e.is(setSearchQuery) && !e.value.test) live.asked = e.value.search;
      if (u.docChanged || u.selectionSet || live.asked !== null || u.transactions.some((t) => t.effects.length)) queueMicrotask(live.tell);
    },
    // (not while it is being drawn by the same press)
    destroy() { lives.delete(v); queueMicrotask(() => root.unmount()); },
  };
}
export const findBar = (): Extension => [limits, search({ top: true, createPanel: panel })];
function open(v: EditorView, both: boolean): boolean {
  const l = lives.get(v), m = v.state.selection.main, picked = v.state.sliceDoc(m.from, m.to);
  if (l) { l.both = both || l.both; l.focus = both ? 'replace' : 'find'; if (picked && picked.length < 200) l.asked = picked; l.tell(); return true; }
  wants = both; return openSearchPanel(v);
}
export const openFind = (v: EditorView): boolean => open(v, false);
export const openReplace = (v: EditorView): boolean => open(v, true);
/** shut, and nothing stays marked of it */
export const shutFind = (v: EditorView): boolean => { v.dispatch({ effects: limit.of(NONE) }); return closeSearchPanel(v); };
