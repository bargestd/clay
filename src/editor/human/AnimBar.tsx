// Anim mode's transport: a bar under the view, between the panes and on the status bar, the playback controls over the clip's timeline, the clips'
// menu at the controls' far right. Ported from document-diff's audio view (apps/web/src/ui/audio: playback.tsx's
// PlaybackBar, audio-view.tsx's ZoomRuler and Ruler; ui/menus.tsx's Popover), drawn in Clay's tokens (anim.css):
// - the controls, filled glyphs: stop (paused at the clip's start), a frame back, play or pause, a frame on, the loop
//   (off: the clip plays to its last frame and holds it), the speed (0.25× to 2×, a click the next) and beside it a
//   chevron opening a drop-up with Clay's graduated slider, its stops the speeds (Kobina, 28 Nov: "a chevron button next
//   to the playback speed button, that shows a graduated range slider (check clay) in a drop up with the speed stops
//   as steps. make the min speed 0.25x now"); the clip in hand and its numbers at the left;
// - the clips' menu: every clip, by how it was made (people.json's `made`), a click plays it from its start;
// - after it, at the far right, Show rig (Clay's switch): the skeleton over the body while it plays, off at first
//   (Kobina, 25 Nov: "a show rig toggle (off by default) to the far right of the playback controls, after motion
//   picker"); Rig's and Pose's own "Show the skeleton" is apart from it;
// - the timeline: the time at the playhead and the clip's length either side of it; the clip's seconds marked at a
//   spacing that reads (70 px or more apart), its frames ticked where they are far enough apart; a press or a drag on
//   it puts the playhead there, on a frame (the clip paused while it is dragged, playing on after if it was); the
//   wheel zooms about the pointer;
// - under it the whole clip in one strip, the playhead on it and a frame over the part in view: dragging the frame
//   scrolls, dragging either of its ends zooms, a press elsewhere brings that part into view, a double click shows
//   it all. While it plays zoomed in, the view follows the playhead;
// - , and . step a frame (Space plays: the window's key).
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Toggle } from '@sculptor/ui/controls';
import GraduatedSlider, { type GraduatedSliderMark } from '@sculptor/ui/GraduatedSliderView';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import type { ClipInfo } from '../../human/rig/clips';
import { clipTitle } from '../../npc/clipNames';
import { usePose, type PoseEditor } from './pose';
import './anim.css';

/** the playing speeds, slowest first, each with what it is: the speed button's steps and the slider's stops */
const SPEEDS = [
  { v: 0.25, name: 'A quarter of the speed' },
  { v: 0.5, name: 'Half the speed' },
  { v: 0.75, name: 'Three quarters of the speed' },
  { v: 1, name: "The clip's own speed" },
  { v: 1.25, name: 'A quarter faster' },
  { v: 1.5, name: 'Half as fast again' },
  { v: 2, name: 'Twice the speed' },
] as const;
const RATES: readonly number[] = SPEEDS.map((x) => x.v);
const rate = (v: number) => `${v}×`;
/** the slider runs over the stops' places (0 to 6, a step each), so its stops are evenly spaced and it holds no speed
 *  between them */
const SPEED_MARKS: readonly GraduatedSliderMark[] = SPEEDS.map((x, i) => ({ value: i, label: rate(x.v), hint: `${rate(x.v)}: ${x.name.toLowerCase()}` }));

// ---- the transport's glyphs: filled, on lucide's 24 grid, rounded corners
const GLYPHS = {
  play: 'M7 5.3a1.5 1.5 0 0 1 2.3-1.3l10.3 6.7a1.5 1.5 0 0 1 0 2.6L9.3 20a1.5 1.5 0 0 1-2.3-1.3z',
  pause: 'M6 5.5A1.5 1.5 0 0 1 7.5 4h2A1.5 1.5 0 0 1 11 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-2A1.5 1.5 0 0 1 6 18.5zM13 5.5A1.5 1.5 0 0 1 14.5 4h2A1.5 1.5 0 0 1 18 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-2a1.5 1.5 0 0 1-1.5-1.5z',
  stop: 'M5.5 7.5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2z',
  back: 'M5 5.5a1.25 1.25 0 0 1 2.5 0v13a1.25 1.25 0 0 1-2.5 0zM19 6.2v11.6a1.3 1.3 0 0 1-2 1.1L9.6 13.1a1.3 1.3 0 0 1 0-2.2L17 5.1a1.3 1.3 0 0 1 2 1.1z',
  on: 'M16.5 5.5a1.25 1.25 0 0 1 2.5 0v13a1.25 1.25 0 0 1-2.5 0zM5 6.2a1.3 1.3 0 0 1 2-1.1l7.4 5.8a1.3 1.3 0 0 1 0 2.2L7 18.9a1.3 1.3 0 0 1-2-1.1z',
  loop: 'M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z',
  film: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm1 2v2h2V5zm12 0v2h2V5zM5 9v2h2V9zm12 0v2h2V9zM5 13v2h2v-2zm12 0v2h2v-2zM5 17v2h2v-2zm12 0v2h2v-2zM9 5v6h6V5zm0 8v6h6v-6z',
} as const;
function Glyph({ name, size = 18 }: { name: keyof typeof GLYPHS; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden="true"><path d={GLYPHS[name]} /></svg>;
}

// ---- the clips by how they were made (the bar's menu, the Anim panel's lists)
export const CLIP_KINDS = [
  { id: 'mixamo', title: 'Motion capture', hint: 'Captured walks, runs, turns, reactions, seated, swimming and the player\'s own (Mixamo)' },
  { id: 'rocketbox', title: 'At the bars', hint: 'Sitting at a table, drinking, dancing: captured (Microsoft Rocketbox)' },
  { id: 'mocap', title: 'Free motion capture', hint: 'Crouching, old age, jumps, vaults and climbs (CMU, 100STYLE, parkour takes)' },
  { id: 'spiderbench', title: 'Hand-keyed: idles & gestures', hint: 'Standing, talking, listening, the phone, a wave: keyed by hand (spiderbench)' },
  { id: 'gait', title: 'Procedural gait', hint: 'Walks under a load, carried or on the head: made by the gait solver' },
  { id: 'other', title: 'Other', hint: 'Clips whose making the pack does not say' },
] as const;
export type ClipKind = (typeof CLIP_KINDS)[number]['id'];
export const kindOf = (c: ClipInfo): ClipKind => (CLIP_KINDS.some((k) => k.id === c.made) ? c.made as ClipKind : 'other');
/** the kinds that have clips, each with its clips in the pack's order */
export function clipGroups(clips: readonly ClipInfo[]): ((typeof CLIP_KINDS)[number] & { clips: ClipInfo[] })[] {
  return CLIP_KINDS.map((k) => ({ ...k, clips: clips.filter((c) => kindOf(c) === k.id) })).filter((g) => g.clips.length > 0);
}
/** a clip's name, with what it is when it is not a loop (a start, a stop, a turn, once) */
export const clipLabel = (c: ClipInfo): string => clipTitle(c.name);

/** a time (s) as the bar shows it */
const secs = (t: number) => `${t.toFixed(2)} s`;

export function AnimBar({ pe }: { pe: PoseEditor }) {
  const s = usePose(useShallow((x) => ({ clips: x.clips, clip: x.clip, t: x.t, playing: x.playing, loop: x.loop, speed: x.speed, rig: x.animRig })));
  const info = s.clips.find((c) => c.name === s.clip) ?? null;
  const fps = pe.fps, frames = info?.len ?? 0, dur = frames / fps;
  // (a loop runs its time on past its length, its root with it: the playhead is where it is in the cycle)
  const now = dur > 0 ? ((s.t % dur) + dur) % dur : 0;
  const frame = Math.max(0, Math.min(frames - 1, Math.floor(now * fps + 1e-6)));
  const [view, setView] = useState({ left: 0, size: 1 });
  const minSize = frames ? Math.min(1, 6 / frames) : 1;

  // (another clip: shown whole)
  useEffect(() => { setView({ left: 0, size: 1 }); }, [s.clip]);
  // (playing zoomed in: the view turns its page as the playhead leaves it)
  useEffect(() => {
    if (!s.playing || view.size >= 1 || !dur) return;
    const p = now / dur;
    if (p < view.left || p > view.left + view.size) setView((v) => ({ ...v, left: Math.min(1 - v.size, Math.max(0, p)) }));
  }, [now, dur, s.playing, view.left, view.size]);
  // , and . step a frame
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest?.('input, select, textarea')) return;
      if (e.key !== ',' && e.key !== '.') return;
      pe.step(e.key === ',' ? -1 : 1);
      e.preventDefault();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [pe]);

  const kind = info ? CLIP_KINDS.find((k) => k.id === kindOf(info)) : null;
  return (
    // (a fieldset: every control off until the clips are in)
    <fieldset className="chm-animbar" aria-label="Animation" disabled={!info}>
      <div className="chm-ab-controls">
        <div className="chm-ab-info" title={info ? `${clipLabel(info)} (${info.name}): ${kind?.title ?? ''}, ${frames} frames at ${fps} a second, ${info.kind === 'loop' ? 'a loop' : 'played once'}` : 'Loading the clips…'}>
          {info ? <><b>{clipLabel(info)}</b><span>{kind?.title}</span><span>{frames} frames · {fps} fps</span></> : <span>Loading the clips…</span>}
        </div>
        <div className="chm-ab-buttons" role="toolbar" aria-label="Playback">
          <button type="button" className="chm-ab-btn" aria-label="Stop" title="Stop: paused at the clip's start"
            onClick={() => pe.seek(0, false)}><Glyph name="stop" size={17} /></button>
          <button type="button" className="chm-ab-btn" aria-label="A frame back" title="A frame back (,)" onClick={() => pe.step(-1)}><Glyph name="back" /></button>
          <button type="button" className="chm-ab-btn chm-ab-play" aria-label={s.playing ? 'Pause' : 'Play'} aria-pressed={s.playing} title={s.playing ? 'Pause (Space)' : 'Play (Space)'}
            onClick={() => pe.play()}>{s.playing ? <Glyph name="pause" size={19} /> : <Glyph name="play" size={19} />}</button>
          <button type="button" className="chm-ab-btn" aria-label="A frame on" title="A frame on (.)" onClick={() => pe.step(1)}><Glyph name="on" /></button>
          <button type="button" className="chm-ab-btn" aria-label="Loop" aria-pressed={s.loop}
            title={s.loop ? 'Looping: the clip plays round again (click to play it once and hold its last frame)' : 'Played once: the clip holds its last frame (click to loop it)'}
            onClick={() => usePose.setState({ loop: !s.loop })}><Glyph name="loop" /></button>
          <Speed speed={s.speed} />
        </div>
        <div className="chm-ab-right">
          <ClipMenu clips={s.clips} clip={s.clip} onPick={(name) => pe.setClip(name)} />
          <Toggle label="Show rig" value={s.rig} onChange={(v) => usePose.setState({ animRig: v })}
            title={s.rig ? 'The skeleton over the body: its bones and joints as the clip moves them (click to hide it)' : 'The body alone (click to show the skeleton over it: its bones and joints as the clip moves them)'} />
        </div>
      </div>
      <div className="chm-ab-line">
        <span className="chm-ab-time" title="The time at the playhead, and its frame">{secs(now)}<small>frame {frames ? frame + 1 : 0}</small></span>
        <div className="chm-ab-track">
          <Timeline pe={pe} dur={dur} fps={fps} frames={frames} now={now} playing={s.playing} view={view} minSize={minSize} setView={setView} />
          <ZoomStrip dur={dur} now={now} view={view} minSize={minSize} setView={setView} />
        </div>
        <span className="chm-ab-time chm-ab-end" title="The clip's length, and its frames">{secs(dur)}<small>{frames} frames</small></span>
      </div>
    </fieldset>
  );
}

/** the speed: its button (a click the next) and a chevron opening a drop-up with the speeds on a graduated slider */
function Speed({ speed }: { speed: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null), chevron = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    // (closed from inside it, by Escape: the focus back on the chevron, not lost with the drop-up)
    if (pop.current?.contains(document.activeElement)) chevron.current?.focus();
    setOpen(false);
  }, []);
  useDismissOnOutside(open, ref, close);
  // (open: the slider's track in focus, so the arrows step the speed at once)
  useEffect(() => { if (open) pop.current?.querySelector<HTMLElement>('.gs-track')?.focus({ preventScroll: true }); }, [open]);
  const at = Math.max(0, RATES.indexOf(speed));
  const set = (i: number) => usePose.setState({ speed: RATES[Math.min(RATES.length - 1, Math.max(0, Math.round(i)))] });
  return (
    <span className="status-tool chm-ab-speed" ref={ref} role="group" aria-label="Speed">
      <button type="button" className="chm-ab-btn chm-ab-rate" aria-label={`Speed ${rate(speed)}`} title={`The playing speed: a click the next (${rate(RATES[0])} to ${rate(RATES[RATES.length - 1])})`}
        onClick={() => set((RATES.indexOf(speed) + 1) % RATES.length)}>{rate(speed)}</button>
      <button type="button" ref={chevron} className="chm-ab-btn chm-ab-more" aria-label="The speeds" aria-haspopup="dialog" aria-expanded={open}
        title="The speeds on a slider" onClick={() => setOpen((v) => !v)}><ChevronUp size={14} /></button>
      {open && (
        <div className="status-dropup chm-speed-pop" ref={pop} role="dialog" aria-label="Playing speed">
          <div className="status-dropup-body chm-speed-body">
            <GraduatedSlider label="Speed" value={at} min={0} max={RATES.length - 1} step={1} marks={SPEED_MARKS}
              format={(i) => rate(RATES[Math.min(RATES.length - 1, Math.max(0, Math.round(i)))])} onChange={set} onMarkSelect={(_, i) => set(i)} />
            <div className="chm-speed-foot">
              <span>{SPEEDS[at]?.name}</span>
              <button type="button" className="chm-link" title="Back to 1×: the clip's own speed" disabled={speed === 1} onClick={() => set(RATES.indexOf(1))}>Reset</button>
            </div>
          </div>
        </div>
      )}
    </span>
  );
}

/** the clip's time in view: its seconds and frames, the playhead; a press or drag puts the playhead there */
function Timeline({ pe, dur, fps, frames, now, playing, view, minSize, setView }: {
  pe: PoseEditor; dur: number; fps: number; frames: number; now: number; playing: boolean; view: { left: number; size: number }; minSize: number; setView(v: { left: number; size: number }): void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const scrub = useRef<{ was: boolean } | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  useLayoutEffect(() => {
    const e = el.current;
    if (!e) return;
    const ro = new ResizeObserver(() => setW(e.clientWidth));
    ro.observe(e);
    setW(e.clientWidth);
    return () => ro.disconnect();
  }, []);
  const t0 = view.left * dur, span = Math.max(1e-6, view.size * dur), pps = w / span;
  const x = (t: number) => (t - t0) * pps;
  /** the frame under the pointer, as a time */
  const timeAt = (e: RPointerEvent) => {
    const r = el.current!.getBoundingClientRect();
    return Math.round((t0 + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * span) * fps) / fps;
  };
  // the seconds: labels 70 px or more apart (counted in tenths, so the steps add up exactly)
  const labels: number[] = [];
  if (dur > 0 && w > 0) {
    const every = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60].find((v) => v * pps >= 70) ?? 120;
    const step = Math.round(every * 10);
    for (let d = Math.ceil((t0 * 10) / step - 1e-9) * step; d / 10 <= t0 + span + 1e-9; d += step) labels.push(d);
  }
  // the frames: a tick every k frames, k the fewest 6 px or more apart
  const fpx = pps / fps, k = [1, 2, 5, 10, 15, 30, 60].find((v) => v * fpx >= 6) ?? 120;
  const tick = k * fpx, off = dur > 0 ? x((Math.ceil((t0 * fps) / k - 1e-9) * k) / fps) : 0;
  const end = () => {
    const sc = scrub.current;
    scrub.current = null;
    setScrubbing(false);
    if (!sc) return;
    // (the release: posed once more with the hair fitted; playing on if it was)
    if (sc.was) pe.play(true); else pe.refresh();
  };
  return (
    <div className="chm-tl" ref={el} role="slider" tabIndex={0} aria-label="The clip's time" aria-valuemin={0} aria-valuemax={Math.max(0, frames - 1)}
      aria-valuenow={Math.round(now * fps)} aria-valuetext={`frame ${Math.round(now * fps) + 1} of ${frames}, ${secs(now)}`} data-scrubbing={scrubbing || undefined}
      onPointerDown={(e) => {
        if (!dur || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        scrub.current = { was: playing };
        setScrubbing(true);
        pe.seek(timeAt(e), true);
      }}
      onPointerMove={(e) => { if (scrub.current) pe.seek(timeAt(e), true); }}
      onPointerUp={end} onPointerCancel={end}
      onWheel={(e) => {
        // (zoom about the pointer: the time under it stays put)
        if (!dur || !e.deltaY) return;
        const r = el.current!.getBoundingClientRect(), u = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        const at = view.left + u * view.size, size = Math.min(1, Math.max(minSize, view.size * (e.deltaY > 0 ? 1.18 : 1 / 1.18)));
        setView({ left: Math.min(1 - size, Math.max(0, at - u * size)), size });
      }}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        e.stopPropagation();
        pe.step(d);
      }}>
      <span className="chm-tl-done" style={{ width: Math.max(0, Math.min(w, x(now))) }} />
      {labels.map((d) => (
        <span key={d} className="chm-tl-label" style={{ left: x(d / 10) }}>{(d / 10).toFixed(d % 10 ? 1 : 0)}s</span>
      ))}
      {dur > 0 && w > 0 && <span className="chm-tl-frames" style={{ backgroundSize: `${tick}px 100%`, backgroundPositionX: `${off}px` }} />}
      {dur > 0 && now >= t0 - 1e-9 && now <= t0 + span + 1e-9 && <span className="chm-tl-head" style={{ left: x(now) }} />}
    </div>
  );
}
/** the whole clip in one strip, the playhead on it, with a frame over the part in view: dragging the frame scrolls,
 *  dragging either of its ends zooms (the other end stays put), a press elsewhere brings that part into view, a double
 *  click shows it all */
function ZoomStrip({ dur, now, view, minSize, setView }: { dur: number; now: number; view: { left: number; size: number }; minSize: number; setView(v: { left: number; size: number }): void }) {
  const el = useRef<HTMLDivElement>(null);
  const drag = useRef<{ what: 'move' | 'l' | 'r'; grab: number; left: number; right: number } | null>(null);
  const [dragging, setDragging] = useState<'move' | 'l' | 'r' | null>(null);
  const at = (e: RPointerEvent) => {
    const r = el.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  };
  const zoomTo = (left: number, right: number) => setView({ left, size: Math.min(1, Math.max(minSize, right - left)) });
  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !dur) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = at(e), edge = (e.target as HTMLElement).dataset.edge as 'l' | 'r' | undefined;
    let left = view.left;
    // (pressed away from the frame: that part comes into view, and the drag goes on from there)
    if (!edge && (p < view.left || p > view.left + view.size)) {
      left = Math.min(1 - view.size, Math.max(0, p - view.size / 2));
      setView({ ...view, left });
    }
    drag.current = { what: edge ?? 'move', grab: p - left, left, right: left + view.size };
    setDragging(drag.current.what);
  };
  const onMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = at(e);
    if (d.what === 'move') setView({ left: Math.min(1 - (d.right - d.left), Math.max(0, p - d.grab)), size: d.right - d.left });
    else if (d.what === 'l') zoomTo(Math.min(p, d.right - minSize), d.right);
    else zoomTo(d.left, Math.max(p, d.left + minSize));
  };
  const onUp = () => { drag.current = null; setDragging(null); };
  return (
    <div className={`chm-zoom${dragging ? ` dragging ${dragging}` : ''}`} ref={el} role="scrollbar" aria-label="The part of the clip in view: drag to scroll, drag an end to zoom, a double click shows it all"
      aria-orientation="horizontal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(view.left * 100)}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onDoubleClick={() => setView({ left: 0, size: 1 })}>
      <div className="chm-zoom-track" aria-hidden="true">
        {dur > 0 && <span className="chm-zoom-head" style={{ left: `${(now / dur) * 100}%` }} />}
      </div>
      <div className="chm-zoom-view" data-full={view.size >= 0.999 || undefined} style={{ left: `${view.left * 100}%`, width: `${view.size * 100}%` }}>
        <span className="chm-zoom-edge" data-edge="l" />
        <span className="chm-zoom-edge" data-edge="r" />
      </div>
    </div>
  );
}

/** the clips' menu: a button with the clip in hand, opening the clips by how they were made */
function ClipMenu({ clips, clip, onPick }: { clips: readonly ClipInfo[]; clip: string; onPick(name: string): void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  return (
    <>
      <button type="button" className="chm-ab-clip" aria-haspopup="menu" aria-expanded={!!anchor} title="Another clip: the clips by how they were made"
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}>
        <Glyph name="film" size={14} /><span>{clipTitle(clip)}</span><ChevronDown size={14} />
      </button>
      {anchor && (
        <Popover anchor={anchor} className="chm-clipmenu" onClose={close}>
          {clipGroups(clips).map((g) => (
            <div key={g.id} className="chm-clipmenu-group" role="group" aria-label={g.title}>
              <div className="chm-clipmenu-head" title={g.hint}><span>{g.title}</span><small>{g.clips.length}</small></div>
              <div className="chm-clipmenu-list" role="menu" aria-label={g.title}>
                {g.clips.map((c) => (
                  <button key={c.name} type="button" role="menuitemradio" aria-checked={c.name === clip} className={c.name === clip ? 'on' : ''} data-autofocus={c.name === clip || undefined}
                    title={`${clipLabel(c)} (${c.name}): ${c.len} frames${c.kind === 'loop' ? ', a loop' : ''}`} onClick={() => { onPick(c.name); close(); }}>
                    <span>{clipLabel(c)}</span>{c.kind && c.kind !== 'loop' && <small>{c.kind}</small>}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </Popover>
      )}
    </>
  );
}

/** a menu under the button that opened it (document-diff's menus.tsx Popover): right-aligned to it, above it where
 *  there is no room below (the status bar's wind speed: a drop-up); focus moves into it, and a press anywhere else
 *  closes it */
export function Popover({ anchor, className = '', onClose, children }: { anchor: HTMLElement; className?: string; onClose(): void; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const pop = el.current!, r = anchor.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    const left = Math.min(window.innerWidth - pw - 12, Math.max(12, r.right - pw));
    let top = r.bottom + 6;
    if (top + ph > window.innerHeight - 12) top = Math.max(12, r.top - ph - 6);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  }, [anchor]);
  useEffect(() => {
    const pop = el.current;
    (pop?.querySelector<HTMLElement>('[data-autofocus]') ?? pop?.querySelector<HTMLElement>('button, input'))?.focus({ preventScroll: true });
    pop?.querySelector<HTMLElement>('[data-autofocus]')?.scrollIntoView({ block: 'nearest' });
  }, [anchor]);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (el.current?.contains(t) || anchor.contains(t)) return;
      onClose();
    };
    document.addEventListener('pointerdown', down);
    return () => document.removeEventListener('pointerdown', down);
  }, [anchor, onClose]);
  return <div className={`chm-pop ${className}`} ref={el}>{children}</div>;
}
