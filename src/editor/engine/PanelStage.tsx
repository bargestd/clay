// The panel as the game draws it (src/ui/screens.ts, the same code) on a screen of a chosen size, made to fit: a click picks a part and sets nothing, a pinned one is
// dragged to its place; or tried, when every press is the panel's. And its parts as a tree, to pick and to drag.
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type Ref } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { KINDS, NARROW, onScreens, screens as screensNow, type MoveMade, type Part, type PieceFile, type Sample, type ScreenFile, type Theme } from '../../game/kit/screens';
import type { Val } from '../../game/kit/panel/formula';
import { PARAMS } from '../../game/graph/params';
import { settings } from '../../game/kit/settings';
import { saves } from '../../game/kit/saves';
import { drawScreen, type Drawn } from '../../ui/screens';
import { play } from '../../ui/panel/move';
import { Tried } from '../../ui/panel/sample';
import { HOLDS, isIn, nextTo, over, partAt, setPart, upOf } from './screenTree';

export const SIZES = [{ id: 'wide', name: 'Screen', w: 1600, h: 900 }, { id: 'small', name: 'Laptop', w: 1280, h: 720 }, { id: 'phone', name: 'Phone', w: 844, h: 390 }, { id: 'tall', name: 'Upright', w: 390, h: 844 }] as const;
export type Screen = (typeof SIZES)[number];
/** what the engine's own values are in a picture of a panel, where its sample says nothing */
const LIVE_AS: Record<string, string | number> = { speed: 48, hour: '14:20', place: 'The harbour', energy: 0.7, driving: 1 };
const boundTo = (b = ''): string => { const k = b.replace(/^\w+:/, ''); return settings().find((s) => s.key === k)?.label ?? PARAMS.find((q) => q.key === k)?.label ?? k; };
export const nameOf = (p: Part): string => p.text || p.name || (p.kind === 'list' ? p.rows : p.kind === 'piece' ? p.piece : boundTo(p.bind)) || KINDS[p.kind]?.name || p.kind;

/** a piece shown by itself: a panel with one copy of it */
const around = (f: PieceFile, sample?: Sample): ScreenFile => ({ screen: 'piece', at: 'middle', text: 18, sample, parts: [{ kind: 'piece', piece: f.piece }] });
export interface StageHands { /** a move shown on what is picked, or on all of it */ tryMove(m: MoveMade): void }
export function Stage({ doc, theme, at, pick, size, trying, state, go, moved, said, hands }: { doc: ScreenFile | PieceFile; theme: Theme; at: readonly string[]; pick(at: string, add: boolean): void; size: Screen; trying: boolean; /** the state of its look being edited: shown as if it were so */ state: string; go(screen: string): void; moved(at: string, x: number, y: number): void; said(line: string): void; hands: Ref<StageHands> }) {
  const wrap = useRef<HTMLDivElement>(null), screen = useRef<HTMLDivElement>(null), marks = useRef<HTMLDivElement>(null), drawn = useRef<Drawn | null>(null), own = useRef(new Map<string, Val>()), drag = useRef<{ at: string; x: number; y: number; px: number; py: number; on: boolean } | null>(null);
  const [k, setK] = useState(0.5), [again, setAgain] = useState(0), known = useSyncExternalStore(onScreens, screensNow), piece = 'piece' in doc, id = piece ? doc.piece : doc.screen;
  const toId = (a: string): string => (!piece ? a : a.includes('#') ? `0#${a}` : doc.parts.length === 1 && a === '0' ? '0' : `0#${a}`), fromId = (i: string): string => (!piece ? i : i === '0' ? (doc.parts.length === 1 ? '0' : '') : i.slice(2));
  useLayoutEffect(() => {
    const el = wrap.current!, fit = (): void => setK(Math.max(0.1, Math.min(1, (el.clientWidth - 40) / size.w, (el.clientHeight - 90) / size.h)));
    fit(); const o = new ResizeObserver(fit); o.observe(el); return () => o.disconnect();
  }, [size]);
  // (the page of tabs that is picked, or that what is picked is in, is the one open)
  const tabs = useMemo(() => { const out = new Map<string, Val>(); for (const a of at) for (let x = a.split('#')[0]; x; x = upOf(x)) { const up = upOf(x), t = up ? partAt(doc.parts, up) : undefined, c = partAt(doc.parts, x); if (t?.kind === 'tabs' && t.bind?.startsWith('panel.') && c?.name) out.set(t.bind.slice(6), c.name); } return out; }, [doc, at]);
  useLayoutEffect(() => {
    let s: ScreenFile = piece ? around(doc) : doc; const tried = new Tried(piece ? undefined : doc.sample, (n) => d.wake(n), (_n, action) => { if (action.startsWith('open:')) go(action.slice(5)); else if (action === 'close' || action === 'resume') { said('It closed: here it is again'); setAgain((x) => x + 1); } });
    if (!trying && state && !piece && at.length === 1 && !at[0].includes('#')) { const p = partAt(s.parts, at[0]); if (p) { const named = p.style ? theme.styles?.[p.style] : undefined, l = { ...named, ...p.look }, more = state.startsWith('if') ? p.look?.if?.[Number(state.slice(2))]?.look : { ...(named as Record<string, object> | undefined)?.[state], ...(p.look as Record<string, object> | undefined)?.[state] }; s = { ...s, parts: setPart(s.parts, at[0], over(p, { look: { ...l, ...more } })) }; } }
    const bars = new Set<string>(), look = (ps: readonly Part[]): void => ps.forEach((p) => { if (p.kind === 'bar' && p.bind) bars.add(p.bind); if (p.parts) look(p.parts); }); look(s.parts); const bare = !s.sample;
    const env = tried.env({ value: (n) => (tried.values.has(n) ? tried.values.get(n) : LIVE_AS[n] ?? (trying || !bare ? undefined : bars.has(n) ? 0.6 : n)), saves, quiet: !trying, narrow: size.w < NARROW }), press = env.press, tell = env.tell!, ask = env.ask!, last = (): void => said(tried.log.at(-1) ?? '');
    env.press = (n, a, r) => { press(n, a, r); last(); }; env.tell = (m, v, r) => { tell(m, v, r); last(); }; env.ask = (m, v, r) => { const a = ask(m, v, r); last(); return a; };
    const d: Drawn = drawn.current = drawScreen(s, theme, env, trying ? undefined : new Map([...own.current, ...tabs])); screen.current!.replaceChildren(d.el);
    if (trying) { const t = window.setInterval(() => d.poll(), 100); return () => { clearInterval(t); d.drop(); }; }
    const el = screen.current!, box = (): void => {
      const a = el.getBoundingClientRect(), q = a.width / size.w || 1;
      marks.current!.replaceChildren(...at.flatMap((i) => { let e = d.at.get(toId(i)); if (!e) return []; for (let u: HTMLElement | null = e; u && u !== el; u = u.parentElement) u.hidden = false; if (e.getBoundingClientRect().width === 0) e = (e.parentElement ?? e); const b = e.getBoundingClientRect(), m = document.createElement('div'); m.className = 'en-mark'; Object.assign(m.style, { left: `${(b.left - a.left) / q}px`, top: `${(b.top - a.top) / q}px`, width: `${b.width / q}px`, height: `${b.height / q}px` }); return [m]; }));
    };
    box(); const t = window.setTimeout(box, 60), m = marks.current; return () => { clearTimeout(t); m?.replaceChildren(); d.drop(); };
  }, [doc, theme, at, size, k, trying, state, known, again, tabs]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { own.current = new Map(); }, [id]);
  useImperativeHandle(hands, () => ({ tryMove: (m) => { const e = (at[0] && drawn.current?.at.get(toId(at[0]))) || drawn.current?.el; if (e) play(e, { how: 'this' }, 'in', { ...theme, moves: { this: m } }); }  }));
  const inside = (e: { target: EventTarget }): boolean => !trying && !!screen.current?.contains(e.target as Node);
  return (
    <div className={`en-stage ${trying ? 'trying' : ''}`} ref={wrap}
      onPointerDownCapture={(e) => {
        if (!inside(e)) return; e.preventDefault(); e.stopPropagation(); const i = fromId((e.target as HTMLElement).closest<HTMLElement>('[data-part]')?.dataset.part ?? '');
        pick(i, e.metaKey || e.ctrlKey); if (e.metaKey || e.ctrlKey || e.button) return;
        // (pinned, or in something pinned: that is what a drag takes along)
        for (let a = i.split('#')[0]; a; a = upOf(a)) { const p = partAt(doc.parts, a); if (p?.pin) { drag.current = { at: a, x: e.clientX, y: e.clientY, px: p.pin.x ?? 0, py: p.pin.y ?? 0, on: false }; e.currentTarget.setPointerCapture(e.pointerId); break; } }
      }}
      onPointerMove={(e) => { const g = drag.current; if (!g) return; const dx = (e.clientX - g.x) / k, dy = (e.clientY - g.y) / k; if (!g.on && Math.hypot(dx, dy) < 5) return; g.on = true; moved(g.at, Math.round(g.px + dx), Math.round(g.py + dy)); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
      onMouseDownCapture={(e) => { if (inside(e)) e.preventDefault(); }} onClickCapture={(e) => { if (inside(e)) { e.preventDefault(); e.stopPropagation(); } }}>
      <div className="en-screen" style={{ width: size.w, height: size.h, transform: `scale(${k})`, margin: `${(-size.h * (1 - k)) / 2}px ${(-size.w * (1 - k)) / 2}px` }}><div ref={screen} className="en-screen-in" /><div ref={marks} className="en-marks" /></div>
    </div>
  );
}

/** the rows of the tree, from the top down: the parts, what a list shows when empty, and what is inside the copy of a piece that is picked */
interface Line { at: string; p: Part; depth: number; empty?: boolean; inner?: boolean }
export function linesOf(parts: readonly Part[], pieces: readonly PieceFile[], at: readonly string[]): Line[] {
  const out: Line[] = [], go = (l: readonly Part[] | undefined, up: string, depth: number, inner = false, mark = ''): void => l?.forEach((p, i) => {
    const a = `${up}${mark}${i}`; out.push({ at: a, p, depth, empty: !!mark, inner }); go(p.parts, `${a}.`, depth + 1, inner); go(p.empty, `${a}.`, depth + 1, inner, 'e');
    if (!inner && p.kind === 'piece' && at.some((x) => x.split('#')[0] === a)) go(pieces.find((q) => q.piece === p.piece)?.parts, `${a}#`, depth + 1, true);
  });
  go(parts, '', 0); return out;
}
export function Tree({ lines, parts, at, pick, move, bad }: { lines: readonly Line[]; parts: readonly Part[]; at: readonly string[]; pick(at: string, how: 'one' | 'add' | 'run'): void; move(from: string, to: string): void; bad: ReadonlySet<string> }) {
  const [drop, setDrop] = useState<{ at: string; how: 'before' | 'in' | 'after' } | null>(null), from = useRef(''), list = useRef<HTMLDivElement>(null);
  const last = at.at(-1); useEffect(() => { list.current?.querySelector('.en-part.now')?.scrollIntoView({ block: 'nearest' }); }, [last]);
  // (over the upper part of a row: before it; the lower: after it, or into it when it holds parts)
  const spot = (e: React.DragEvent<HTMLElement>, l: Line): 'before' | 'in' | 'after' => { const r = e.currentTarget.getBoundingClientRect(), k = (e.clientY - r.top) / r.height, holds = HOLDS.has(l.p.kind); return holds ? (k < 0.4 ? 'before' : 'in') : k < 0.5 ? 'before' : 'after'; };
  return (
    <div className="en-tree" role="tree" aria-label="Its parts" aria-multiselectable="true" ref={list}>
      {lines.map((l) => (
        <button key={l.at} type="button" role="treeitem" aria-selected={at.includes(l.at)} aria-level={l.depth + 1} className={`en-part ${at.includes(l.at) ? 'on' : ''} ${l.at === last ? 'now' : ''} ${bad.has(l.at) ? 'bad' : ''} ${l.inner ? 'inner' : ''}`} style={{ paddingLeft: 12 + l.depth * 14 }} draggable={!l.inner} data-over={drop?.at === l.at ? drop.how : undefined}
          onClick={(e) => pick(l.at, e.metaKey || e.ctrlKey ? 'add' : e.shiftKey ? 'run' : 'one')} onDragStart={(e) => { from.current = l.at; e.dataTransfer.effectAllowed = 'move'; }}
          onDragOver={(e) => { if (from.current && !l.inner && !isIn(l.at, from.current)) { e.preventDefault(); setDrop({ at: l.at, how: spot(e, l) }); } }} onDragLeave={() => setDrop(null)} onDragEnd={() => { from.current = ''; setDrop(null); }}
          onDrop={(e) => { e.preventDefault(); const h = spot(e, l), f = from.current; setDrop(null); from.current = ''; if (f) move(f, h === 'before' ? l.at : h === 'after' ? nextTo(l.at, 1) : `${l.at}.0`); }}>
          <Icon name={KINDS[l.p.kind]?.icon ?? 'sc.box'} size={14} /><span>{nameOf(l.p)}</span>{!!l.p.logic?.length && <i className="en-has" title="It has rules" />}<small>{l.empty ? 'when empty' : KINDS[l.p.kind]?.name}</small>
        </button>
      ))}
      {!parts.length && <p className="hint">Nothing in it yet: add a part from the toolbox.</p>}
    </div>
  );
}
