// What changed, in the code's own colours (Kobina, 2 Jan 2027: "the diff view should use the same syntax highlighting and have both unified and split
// view (with change area ribbons, check the document diff project to see how we did it)"). Split: the two versions beside each other, each without gaps,
// scrolling against each other so that what is in the middle of the screen belongs together, and a ribbon from each change to what came of it; how they
// scroll and a ribbon's outline are his document diff's own (src/vendor/document-diff). Unified: one under the other. Only the lines on the screen are drawn.
import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type UIEvent } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { alignLines, bandPath, columnOffsets } from '../../vendor/document-diff/elastic';
import { iconOf } from '../code/fileIcons';
import { inkCss, inkLines, inkOf } from '../code/Ink';
import { schemeNow, useCodeSet } from '../code/prefs';
import { folded, type Block, type Changed, type Ln } from './changes';

const LH = 20, FILE = 34, BAR = 26, END = 40, NUM = 46, GAP = 34;
type Kind = 'del' | 'add' | 'mod' | 'same';
const high = (c: Block, side: 'a' | 'b'): number => (c.t === 'pad' ? c[side] : c.t === 'same' ? c.lines.length * LH : c.t === 'change' ? (side === 'a' ? c.dels : c.adds).length * LH : c.t === 'file' ? FILE : BAR);
const sums = (l: readonly number[]): Float64Array => { const o = new Float64Array(l.length + 1); l.forEach((h, i) => { o[i + 1] = o[i] + h; }); return o; };
const kindOf = (c: Block & { t: 'change' }): Kind => (!c.dels.length ? 'add' : !c.adds.length ? 'del' : 'mod');

const Row = memo(function Row({ top, ink, words, mark, kind, nums }: { top: number; ink: string; words: ReactNode; mark?: [number, number]; kind: Kind; nums?: [number | undefined, number | undefined] }) {
  return <div className={`gd-row ${kind}`} style={{ top }}>{nums && <><i>{nums[0]}</i><i>{nums[1]}</i></>}<code className={ink}>{mark && <u style={{ left: `calc(12px + ${mark[0]}ch)`, width: `${mark[1]}ch` }} />}<span>{words}</span></code></div>;
});

export interface DiffProps { of: Changed; /** the file it is all about, or none: a commit's many */ split: boolean; /** the change to go to: its number, and how often it was asked */ to: { n: number; k: number }; seen(n: number): void; whole: boolean }
export default function GitDiff({ of, split, to, seen, whole }: DiffProps) {
  const set = useCodeSet(), s = schemeNow(set), [open, setOpen] = useState<ReadonlySet<string>>(new Set()), box = useRef<HTMLDivElement>(null), [view, setView] = useState({ top: 0, h: 600 });
  const blocks = useMemo(() => {
    const l = folded(of.blocks, whole ? new Set(['*']) : open); if (!split) return l;
    const out: Block[] = []; let a = 0, b = 0;
    for (const c of l) { if (c.t === 'file') { if (a !== b) out.push({ t: 'pad', a: Math.max(0, b - a), b: Math.max(0, a - b), f: c.f }); a = b = 0; } out.push(c); a += high(c, 'a'); b += high(c, 'b'); }
    return out;
  }, [of, open, whole, split]);
  const inks = useMemo(() => of.files.map((f) => ({ cls: inkOf(f.lang), a: inkLines(f.a.join('\n'), f.lang), b: inkLines(f.b.join('\n'), f.lang) })), [of]);
  const css = useMemo(() => [...new Set(of.files.map((f) => f.lang))].map((l) => inkCss(s, l)).join(''), [of, s]);
  const wide = useMemo(() => { let n = 0; for (const f of of.files) for (const t of [...f.a, ...f.b]) n = Math.max(n, t.length); return n + 4; }, [of]);
  const L = useMemo(() => { const a = sums(blocks.map((c) => high(c, 'a'))), b = sums(blocks.map((c) => high(c, 'b'))), n = blocks.length; return alignLines(a, b, a[n] + END, b[n] + END); }, [blocks]);
  // (one under the other: a change is as high as both its sides)
  const U = useMemo(() => sums(blocks.map((c) => (c.t === 'change' ? high(c, 'a') + high(c, 'b') : high(c, 'a')))), [blocks]);
  const total = split ? L.total : U[blocks.length] + END, h = view.h, top = Math.min(view.top, Math.max(0, total - h)), at = split ? L.v : U;
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const look = (): void => setView((v) => (v.h === el.clientHeight && v.top === el.scrollTop ? v : { h: el.clientHeight, top: el.scrollTop }));
    const o = new ResizeObserver(look); o.observe(el); look(); return () => o.disconnect();
  }, []);
  const goTo = (n: number): void => { const i = blocks.findIndex((c) => c.t === 'change' && c.n === n), el = box.current; if (i >= 0 && el) el.scrollTop = Math.max(0, at[i] - Math.max(40, (el.clientHeight - Math.min(el.clientHeight, at[i + 1] - at[i])) / 3)); };
  // (the other way of showing it, and another file, begin where the change in hand is)
  useLayoutEffect(() => goTo(to.n), [to, split, of]); // eslint-disable-line react-hooks/exhaustive-deps
  const scrolled = (el: HTMLElement): void => {
    setView({ h: el.clientHeight, top: el.scrollTop });
    const mid = el.scrollTop + el.clientHeight / 3 + 2; let n = 0;
    blocks.forEach((c, i) => { if (c.t === 'change' && at[i] <= mid) n = c.n; });
    seen(n);
  };
  const off = split ? columnOffsets(L, top, h, Math.max(0, total - h)) : { a: 0, b: 0 };
  const strip = (c: Block, y: number, i: number, first: boolean): ReactNode => (c.t === 'file' ? <div key={i} className="gd-file" style={{ top: y }}>{first && <><Icon name={iconOf(c.text)} size={14} />{c.text}</>}</div>
    : c.t === 'fold' ? <button key={i} type="button" className="gd-fold" style={{ top: y }} title="Show them" onClick={() => setOpen(new Set([...open, c.key]))}>{first && `${c.n} lines the same`}</button>
      : c.t === 'gap' || c.t === 'note' ? <div key={i} className="gd-note" style={{ top: y }}>{first && (c.text || '⋯')}</div> : null);
  /** one version's lines on the screen, and their numbers */
  const column = (side: 'a' | 'b'): { code: ReactNode[]; nums: ReactNode[] } => {
    const tops = L[side], up = off[side] - top, code: ReactNode[] = [], nums: ReactNode[] = [];
    blocks.forEach((c, i) => {
      const y = tops[i] + up, hh = tops[i + 1] - tops[i]; if (y > h || y + hh < 0) return;
      if (c.t !== 'same' && c.t !== 'change') { code.push(strip(c, y, i, side === 'a')); return; }
      const ls = c.t === 'same' ? c.lines : side === 'a' ? c.dels : c.adds, kind: Kind = c.t === 'same' ? 'same' : kindOf(c), ink = inks[c.f];
      if (!ls.length) { code.push(<div key={i} className={`gd-none ${kind}`} style={{ top: y }} />); return; }
      for (let k = Math.max(0, Math.floor(-y / LH)); k < ls.length && y + k * LH < h; k++) {
        const l = ls[k], no = side === 'a' ? l.a! : l.b!;
        code.push(<Row key={`${c.f} ${no}`} top={y + k * LH} ink={ink.cls} words={side === 'a' ? ink.a[l.ia!] : ink.b[l.ib!]} mark={l.mark} kind={kind} />); nums.push(<i key={`${c.f} ${no}`} style={{ top: y + k * LH }}>{no}</i>);
      }
    });
    return { code, nums };
  };
  const unified = (): ReactNode[] => {
    const out: ReactNode[] = [];
    blocks.forEach((c, i) => {
      const y = U[i] - top; if (y > h || U[i + 1] - top < 0) return;
      if (c.t !== 'same' && c.t !== 'change') { out.push(strip(c, y, i, true)); return; }
      const ink = inks[c.f], ls: [Ln, Kind][] = c.t === 'same' ? c.lines.map((l) => [l, 'same']) : [...c.dels.map((l): [Ln, Kind] => [l, 'del']), ...c.adds.map((l): [Ln, Kind] => [l, 'add'])];
      for (let k = Math.max(0, Math.floor(-y / LH)); k < ls.length && y + k * LH < h; k++) { const [l, kind] = ls[k]; out.push(<Row key={`${c.f} ${l.a} ${l.b}`} top={y + k * LH} ink={ink.cls} words={kind === 'del' ? ink.a[l.ia!] : ink.b[l.ib!]} mark={l.mark} kind={kind} nums={[l.a, l.b]} />); }
    });
    return out;
  };
  // (along a long line: both)
  const along = (e: UIEvent<HTMLElement>): void => { const x = e.currentTarget.scrollLeft; for (const o of e.currentTarget.parentElement!.querySelectorAll('.gd-code')) if (o.scrollLeft !== x) o.scrollLeft = x; };
  const a = split ? column('a') : null, b = split ? column('b') : null, W = 2 * NUM + GAP;
  const look = { background: s.ui.back, color: s.ui.text, colorScheme: s.dark ? 'dark' : 'light', ['--gd-num' as string]: `color-mix(in srgb, ${s.ui.line} 55%, ${s.ui.back})`, ['--gd-bar' as string]: s.ui.row, ['--gd-wide' as string]: `calc(${wide}ch + 24px)`, fontSize: set.size } as CSSProperties;
  return (
    <div className={`gd ${split ? 'split' : 'unified'} ${s.dark ? '' : 'light'}`} style={look}>
      <style>{css}</style>
      <div className="gd-scroll su-thin" ref={box} tabIndex={0} role="group" aria-label={split ? 'Before, and after' : 'What was taken out, and what was put in'} onScroll={(e) => { if (e.target === e.currentTarget) scrolled(e.currentTarget); }}>
        <div className="gd-stage" style={{ height: h }}>
          {split ? <>
            <div className="gd-code a su-thin" onScroll={along}><div>{a!.code}</div></div>
            <div className="gd-mid" style={{ width: W }}>
              <svg width={W} height={h} aria-hidden="true">{blocks.map((c, i) => {
                if (c.t === 'same' || c.t === 'pad' || c.t === 'note' || c.t === 'gap') return null;
                const a0 = L.a[i] + off.a - top, a1 = L.a[i + 1] + off.a - top, b0 = L.b[i] + off.b - top, b1 = L.b[i + 1] + off.b - top; if (Math.max(a1, b1) < -2 || Math.min(a0, b0) > h + 2) return null;
                const p = bandPath(NUM, NUM + GAP, W, a0, a1, b0, b1); if (c.t !== 'change') return <path key={i} className="bar" d={p.fill} />; return <g key={i} className={kindOf(c)}><path className="f" d={p.fill} /><path className="e" d={p.edges} /></g>;
              })}</svg>
              <div className="n a">{a!.nums}</div><div className="n b">{b!.nums}</div>
            </div>
            <div className="gd-code b su-thin" onScroll={along}><div>{b!.code}</div></div>
          </> : <div className="gd-code su-thin"><div>{unified()}</div></div>}
        </div>
        <div style={{ height: Math.max(total, h) }} />
      </div>
      {/* (where the changes are, in all of it) */}
      <div className="gd-map" aria-hidden="true">{blocks.map((c, i) => c.t === 'change' && <i key={i} className={split ? kindOf(c) : c.dels.length ? c.adds.length ? 'mod' : 'del' : 'add'} style={{ top: `${(at[i] / Math.max(total, h)) * 100}%`, height: `max(3px, ${((at[i + 1] - at[i]) / Math.max(total, h)) * 100}%)` }} />)}</div>
    </div>
  );
}
