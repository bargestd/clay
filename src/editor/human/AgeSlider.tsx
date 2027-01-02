// The age slider floating over the view's top (Kobina, 20 Nov 2026: "a floating age slider to the top of the canvas.
// 650px wide … a weighted slider … 70% of the width should be the range 0-50 and the rest from 51 to hundred … with
// age presets as snapping points"; 21 Nov: option 2 of the eight, Life silhouettes, the age under the pointer and the
// presets' ages on the coloured rail, not a ghost figure):
// - weighted: 0 to 50 the first 70% of its 700 px, 51 to 100 the last 30% (9.8 px a year, then 4.2); 700, not the
//   650 asked first, for the room the first years' presets need (21 Nov: "let's make it 700px so the smallest value
//   can have enough room");
// - a small figure stands at each preset, built to its age; the handle is a figure too, the age's own, in its stage's
//   colour, over a rail coloured by the stages of a life and dimmed past the age;
// - the presets' ages are written on the rail, the age on show as a white badge where it is one; pointing at the
//   slider shows the age under the pointer on the rail (the preset's when a press there would snap to it);
// - a press or a drag puts the age under the pointer, snapping to a preset within 8 px (Alt / Option: free); the body
//   follows live (the editor's live sets), the release keeps it (one undo step), Esc while dragging puts it back;
// - focused: ← → a year, ⇧ ← → preset to preset, Page Up / Down ten years, Home / End 0 and 100; the key's release
//   keeps the age;
// - 700 px where the view has room for it and the view gizmo side by side; narrower, the gizmo goes under it, and a
//   view narrower than the slider scales it down;
// - away in the Face framing and while a panel's points are on the head (the hairline's: they sit under it there;
//   21 Nov: "hide the age slider while you edit hairline points. in fact hide it when framing is face as well").
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { useHuman, type HumanEditor } from './model';
import { feel } from '../../platform/haptics';
import './age.css';

const W = 700, H = 64, SPLIT = 0.7, MID = 50, MAX = 100, SNAP = 8;

/** a stage of a life: its preset's age, its name, and the age it starts at (its stretch of the rail) */
interface Stage { i: number; age: number; name: string; from: number; x: number }
const STAGES: readonly Stage[] = ([
  [0, 'Newborn', 0], [2, 'Toddler', 1], [7, 'Child', 4], [14, 'Teen', 13], [20, 'Young adult', 18], [30, 'Adult', 26],
  [45, 'Middle age', 40], [65, 'Senior', 60], [85, 'Elder', 80],
] as const).map(([age, name, from], i) => ({ i, age, name, from, x: xOf(age) }));

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
function xOf(a: number): number { return (a <= MID ? (a / MID) * SPLIT : SPLIT + ((a - MID) / (MAX - MID)) * (1 - SPLIT)) * W; }
function ageAt(x: number): number { const f = x / W; return f <= SPLIT ? (f / SPLIT) * MID : MID + ((f - SPLIT) / (1 - SPLIT)) * (MAX - MID); }
const stageOf = (a: number) => { let s = STAGES[0]; for (const p of STAGES) if (a >= p.from) s = p; return s; };
const f1 = (n: number) => Math.round(n * 10) / 10;

/** the keys the slider takes when focused (the window's own keys give way to them there: HumanWindow.tsx) */
export function ageSliderKey(e: KeyboardEvent): boolean {
  const el = (e.target as HTMLElement | null)?.closest?.('.chm-age');
  if (!el) return false;
  return ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)
    || (e.key === 'Escape' && el.classList.contains('is-drag'));
}

// ---- a figure built to its age: stature, heads to the height, shoulders, legs and an old age's stoop
function lerpT(t: readonly (readonly [number, number])[], a: number): number {
  if (a <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    const [a1, v1] = t[i], [a0, v0] = t[i - 1];
    if (a <= a1) return v0 + ((v1 - v0) * (a - a0)) / (a1 - a0);
  }
  return t[t.length - 1][1];
}
const STATURE = [[0, 0.3], [2, 0.5], [7, 0.7], [14, 0.93], [20, 1], [50, 1], [70, 0.98], [100, 0.93]] as const;
const HEADS = [[0, 3.9], [2, 4.7], [7, 5.8], [14, 6.8], [20, 7.4], [100, 7.4]] as const;
const SHOULD = [[0, 1.25], [2, 1.4], [7, 1.6], [14, 1.9], [20, 2.1], [60, 2.1], [100, 1.95]] as const;
const LEGS = [[0, 0.3], [2, 0.37], [7, 0.44], [14, 0.47], [20, 0.48], [100, 0.47]] as const;
const STOOP = [[0, 0], [60, 0], [85, 0.07], [100, 0.11]] as const;
// (13 px tall, a third of the design's 40: Kobina, 21 Nov 2026, "make the age slider human figures smaller. max 1/3
// current height")
const FIG_H = 13, FIG_BASE = 17;

function Figure({ age, cx, className, style, gref }: { age: number; cx: number; className: string; style?: CSSProperties; gref?: (g: SVGGElement | null) => void }) {
  const S = FIG_H * lerpT(STATURE, age), hd = S / lerpT(HEADS, age), sw = hd * lerpT(SHOULD, age);
  const top = FIG_BASE - S, stoop = S * lerpT(STOOP, age);
  const legLen = S * lerpT(LEGS, age), hipY = FIG_BASE - legLen;
  const shY = top + hd * 1.32, hx = cx + stoop, sx = cx + stoop * 0.7;
  const shw = sw / 2, hw = sw * 0.34;
  const limbW = Math.max(1, hd * 0.36), legW = Math.max(1.2, hd * 0.44);
  const r = f1, handY = hipY + legLen * 0.1;
  const torso = `M${r(sx - shw + limbW / 2)},${r(shY)}L${r(sx + shw - limbW / 2)},${r(shY)}L${r(cx + hw)},${r(hipY)}L${r(cx - hw)},${r(hipY)}Z`;
  const arms = `M${r(sx - shw + limbW / 2)},${r(shY + limbW / 2)}L${r(cx - shw - hd * 0.05 + stoop * 0.3)},${r(handY)}`
    + `M${r(sx + shw - limbW / 2)},${r(shY + limbW / 2)}L${r(cx + shw + hd * 0.05 + stoop * 0.3)},${r(handY)}`;
  const legs = `M${r(cx - hw * 0.55)},${r(hipY)}L${r(cx - hw * 0.65)},${r(FIG_BASE - legW / 2)}M${r(cx + hw * 0.55)},${r(hipY)}L${r(cx + hw * 0.65)},${r(FIG_BASE - legW / 2)}`;
  return (
    <g className={`chm-age-fig ${className}`} style={style} ref={gref}>
      <circle cx={r(hx)} cy={r(top + hd / 2)} r={r(Math.max(0.9, hd / 2))} strokeWidth={0} />
      <path d={torso} strokeWidth={r(limbW * 0.9)} />
      <path className="limb" d={arms} strokeWidth={r(limbW)} />
      <path className="limb" d={legs} strokeWidth={r(legW)} />
    </g>
  );
}

/** a snap's small kick on the preset's figure (the Web Animations API: React keeps its classes) */
function kick(g: SVGGElement | null | undefined): void {
  if (!g || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  g.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.14)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
}

/** where the pointer at `x` (0..700) puts the age: a preset within 8 px of it, unless `free` */
function resolve(x: number, free: boolean): { age: number; snap: Stage | null } {
  if (!free) {
    let best: Stage | null = null, bd = SNAP;
    for (const p of STAGES) { const d = Math.abs(p.x - x); if (d <= bd) { bd = d; best = p; } }
    if (best) return { age: best.age, snap: best };
  }
  return { age: clamp(Math.round(ageAt(x)), 0, MAX), snap: null };
}

export function AgeSlider({ editor, hidden = false }: { editor: HumanEditor; hidden?: boolean }) {
  const raw = useHuman((s) => s.dna?.body.age ?? null);
  const host = useRef<HTMLDivElement>(null);
  const ghosts = useRef<(SVGGElement | null)[]>([]);
  const [hover, setHover] = useState<{ age: number; snap: Stage | null } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [scale, setScale] = useState(1);
  const [low, setLow] = useState(false);
  // (what a press or a key started: the age it started from, whether it moved, the pointer's last place)
  const st = useRef({ pid: -1, start: 0, moved: false, keying: false, lastX: 0, lastSnap: null as Stage | null }).current;
  const ends = useRef<(keep: boolean) => void>(() => {});

  // ---- going away: a drag kept where it is, the focus given up (a key's age kept: the blur's)
  useEffect(() => {
    if (!hidden) return;
    ends.current(true);
    setHover(null);
    if (host.current && document.activeElement === host.current) host.current.blur();
  }, [hidden]);

  // ---- fitted to the view
  useLayoutEffect(() => {
    const view = host.current?.parentElement;
    if (!view) return;
    const fit = () => {
      const vw = view.clientWidth;
      // (between the toolbox at the view's left and the camera at its right; in a view too narrow for that, under the
      // camera, the gizmo under it in turn)
      const l = (view.querySelector<HTMLElement>('.fr-pal')?.offsetWidth ?? 40) + 24, r = (view.querySelector<HTMLElement>('.fr-cam')?.offsetWidth ?? 140) + 24;
      const under = vw - l - r < W * 0.6, w = under ? vw - l - 16 : vw - l - r, s = Math.min(1, w / W), top = under ? 58 : 10;
      setScale(s);
      setLow(under);
      view.style.setProperty('--chm-age-x', `${Math.round(l + w / 2)}px`);
      view.style.setProperty('--chm-age-y', `${top}px`);
      view.style.setProperty('--chm-age-under', `${Math.round(top + H * s + 4)}px`);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(view);
    // (and as the toolbox takes a second column)
    const pal = view.querySelector('.fr-pal');
    if (pal) ro.observe(pal);
    fit();
    return () => { ro.disconnect(); for (const v of ['--chm-age-x', '--chm-age-y', '--chm-age-under']) view.style.removeProperty(v); };
  }, [raw === null]);

  const segs = useMemo(() => STAGES.map((p, i) => {
    const x0 = i === 0 ? 0 : xOf(p.from - 0.5), x1 = i === STAGES.length - 1 ? W : xOf(STAGES[i + 1].from - 0.5);
    return { left: f1(x0), width: f1(Math.max(1, x1 - x0 - 1)) };
  }), []);

  if (raw === null) return null;
  const age = clamp(Math.round(raw), 0, MAX), x = xOf(age), stage = stageOf(age), at = STAGES.find((p) => p.age === age) ?? null;

  const nowAge = () => useHuman.getState().dna?.body.age ?? 0;
  const localX = (clientX: number) => {
    const r = host.current!.getBoundingClientRect();
    return clamp((clientX - r.left) / r.width, 0, 1) * W;
  };
  /** the age on show, live (no undo step) */
  const apply = (a: number) => {
    if (a === nowAge()) return;
    st.moved = true;
    editor.live('body.age', a);
  };
  const drag = (xx: number, free: boolean) => {
    const r = resolve(xx, free);
    if (r.snap && r.snap !== st.lastSnap) { kick(ghosts.current[r.snap.i]); feel('snap'); }
    st.lastSnap = r.snap;
    apply(r.age);
  };
  /** a press or a key let go: kept (one undo step) if the age moved, put back exactly if it came back to the start */
  const finish = (keep: boolean) => {
    const a = nowAge();
    if (!st.moved) return;
    st.moved = false;
    if (keep && a !== st.start) void editor.set('body.age', a, 'Age');
    else editor.revertLive();
  };
  const end = (keep: boolean) => {
    if (st.pid < 0) return;
    try { host.current?.releasePointerCapture(st.pid); } catch { /* released */ }
    st.pid = -1;
    setDragging(false);
    finish(keep);
  };
  ends.current = end;

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.button !== 0 || st.pid >= 0) return;
    if (st.keying) { st.keying = false; finish(true); }
    host.current?.focus({ preventScroll: true });
    try { host.current?.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
    st.pid = e.pointerId; st.start = nowAge(); st.moved = false; st.lastSnap = null;
    setDragging(true);
    setHover(null);
    editor.prime('body.age');
    st.lastX = localX(e.clientX);
    drag(st.lastX, e.altKey);
  };
  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const xx = localX(e.clientX);
    st.lastX = xx;
    if (st.pid >= 0) { if (e.pointerId === st.pid) drag(xx, e.altKey); return; }
    if (e.pointerType !== 'touch') setHover(resolve(xx, e.altKey));
  };

  const onKeyDown = (e: RKeyboardEvent<HTMLDivElement>) => {
    const k = e.key;
    if (k === 'Alt') {
      if (st.pid >= 0) { e.preventDefault(); drag(st.lastX, true); } else if (hover) setHover(resolve(st.lastX, true));
      return;
    }
    if (st.pid >= 0) {
      if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); }
      return;
    }
    const a0 = Math.round(nowAge());
    const up = k === 'ArrowRight' || k === 'ArrowUp', down = k === 'ArrowLeft' || k === 'ArrowDown';
    let a = a0, snap: Stage | null = null;
    if (up || down) {
      if (e.shiftKey) {
        snap = up ? STAGES.find((p) => p.age > a0) ?? null : [...STAGES].reverse().find((p) => p.age < a0) ?? null;
        a = snap ? snap.age : up ? MAX : 0;
      } else a += up ? 1 : -1;
    } else if (k === 'PageUp') a += 10;
    else if (k === 'PageDown') a -= 10;
    else if (k === 'Home') { a = 0; snap = STAGES[0]; }
    else if (k === 'End') a = MAX;
    else return;
    e.preventDefault();
    e.stopPropagation();
    if (!st.keying) { st.keying = true; st.start = nowAge(); st.moved = false; editor.prime('body.age'); }
    if (snap) kick(ghosts.current[snap.i]);
    apply(clamp(a, 0, MAX));
  };
  const onKeyUp = (e: RKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Alt') {
      if (st.pid >= 0) drag(st.lastX, false); else if (hover) setHover(resolve(st.lastX, false));
      return;
    }
    if (st.keying && /^(Arrow|Page|Home$|End$)/.test(e.key)) { st.keying = false; finish(true); }
  };

  // ---- the rail's numbers: each preset's age, but where the pointer's age or the badge sits over it
  const hx = hover ? xOf(hover.age) : -1e3, hw = hover ? (String(hover.age).length * 6.4 + 12) / 2 : 0;
  const lit = (p: Stage) => p.age <= age;

  return (
    <div ref={host} className={`chm-age${dragging ? ' is-drag' : ''}${hover && !dragging ? ' has-hover' : ''}${low ? ' low' : ''}${hidden ? ' off' : ''}`}
      style={{ '--chm-age-s': scale } as CSSProperties} aria-hidden={hidden || undefined}
      role="slider" tabIndex={hidden ? -1 : 0} aria-label="Age" aria-valuemin={0} aria-valuemax={MAX} aria-valuenow={age}
      aria-valuetext={`${age} ${age === 1 ? 'year' : 'years'}, ${stage.name}`} aria-orientation="horizontal"
      title="Age: drag, or click a place on it · snaps to the stages of a life (Alt / Option: free) · ← → a year, ⇧ ← → a stage"
      onPointerDown={onPointerDown} onPointerMove={onPointerMove}
      onPointerUp={(e) => { e.stopPropagation(); if (e.pointerId === st.pid) end(true); }}
      onPointerCancel={(e) => { if (e.pointerId === st.pid) end(false); }}
      onLostPointerCapture={(e) => { if (e.pointerId === st.pid) end(true); }}
      onPointerEnter={() => editor.stage?.tool?.hover?.(null)}
      onPointerLeave={() => { if (st.pid < 0) setHover(null); }}
      onKeyDown={onKeyDown} onKeyUp={onKeyUp}
      onBlur={() => { if (st.keying) { st.keying = false; finish(true); } }}>
      <svg className="chm-age-figs" width={W} height={19} viewBox={`0 0 ${W} 19`} aria-hidden="true">
        {STAGES.map((p) => <Figure key={p.i} age={p.age} cx={p.x} className={`ghost${lit(p) ? ' lit' : ''}`} gref={(g) => { ghosts.current[p.i] = g; }} />)}
        <Figure age={age} cx={x} className="me" style={{ color: `var(--chm-st-${stage.i})` }} />
      </svg>
      <div className="chm-age-rail" aria-hidden="true">
        {STAGES.map((p, i) => <i key={p.i} className="chm-age-seg" style={{ left: segs[i].left, width: segs[i].width, background: `var(--chm-st-${p.i})` }} />)}
        <i className="dim" style={{ left: f1(x) }} />
        {!at && <i className="notch" style={{ left: f1(x) }} />}
        {STAGES.map((p) => {
          if (p === at) return <b key={p.i} className="num badge" style={{ left: f1(p.x) }}>{p.age}</b>;
          const hidden = Math.abs(p.x - hx) < hw + 6;
          return <b key={p.i} className={`num${p.i === 0 ? ' first' : ''}${lit(p) ? (p.i >= 6 ? ' on light' : ' on') : ''}${hidden ? ' hid' : ''}`} style={{ left: f1(p.x) }}>{p.age}</b>;
        })}
        {hover && !dragging && <b className={`num pointer${hover.snap ? ' snap' : ''}`} style={{ left: f1(clamp(hx, hw, W - hw)) }}>{hover.age}</b>}
      </div>
      <div className="chm-age-names" aria-hidden="true">
        {STAGES.map((p) => <span key={p.i} className={`l${p.i % 2}${p.i === 0 ? ' first' : ''}${p === stage ? ' on' : ''}`} style={{ left: f1(p.x), ...(p === stage ? { color: `var(--chm-st-${p.i})` } : {}) }}>{p.name}</span>)}
      </div>
      <div className={`chm-age-chip${x > W - 120 ? ' flip' : ''}`} style={{ left: f1(x) }} aria-hidden="true">{age}<em>{stage.name}</em></div>
    </div>
  );
}
