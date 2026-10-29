// The people viewer (Kobina, 23 Oct 2026: "the assets browser had a coming soon for cars and full body humans. let's add
// the full body humans section and make a preview modal like the vehicle one and use it to preview the walkings"): the
// street's people as cards (the Assets panel's Full-body people) and a window over the editor like the vehicles' one:
// the people at the left, the person large in the middle as the game draws them (src/editor/peoplePreview.ts), moving in
// the clip chosen at the right: Mixamo's walks, starts, stops, turns and runs (tools/npc/mixamo_bake.mjs), the head-load
// walks baked here (tools/npc/gait_bake.mjs), spiderbench's idles and talk. What they wear in the picture is the
// picture's only. Esc or the close button close it; ← → the next person, ↑ ↓ the next clip, Space pauses.
import { Component, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { host } from '../host';
import { useHoldGame } from '../hold';
import { PeopleStage, DEFAULT_LOOK, type BodyInfo, type ClipInfo, type PersonLook } from '../peoplePreview';
import { Panel } from './panel/Panel';
import { check, color, custom, group, note, row, section, select, slider, toggle, type Items } from './panel/items';
import './carsLibrary.css';
import './humansLibrary.css';

const root = () => `${host().dataRoot}npc/`;

// ---- what the pack has: its people (for the cards, from people.json alone: no model is read until the window opens)
interface Variant { name: string; female?: boolean; own?: boolean }
const useBodies = create<{ list: BodyInfo[] | null; failed: string }>(() => ({ list: null, failed: '' }));
let asked = false;
function loadBodies(): void {
  if (asked) return;
  asked = true;
  fetch(`${root()}people.json`).then((r) => r.json() as Promise<{ variants: Variant[] }>)
    .then((m) => {
      // (the simulation's order: the people built here, then the Sketchfab people: src/npc/assets.ts loadPeople)
      const built = m.variants.filter((v) => !v.own).slice(0, 8), own = m.variants.filter((v) => v.own).slice(0, 4);
      useBodies.setState({ list: [...built, ...own].map((v, index) => ({ index, name: v.name, female: !!v.female, own: !!v.own })) });
    })
    .catch((e: unknown) => useBodies.setState({ failed: e instanceof Error ? e.message : String(e) }));
}

/** a person's name as the pack has it (m_tee, lp_f_dress) as words */
const WORDS: Record<string, string> = { tee: 'T-shirt', shirt: 'shirt', shorts: 'shorts', office: 'office wear', dress: 'dress', casual: 'top and trousers', kaba: 'kaba and slit',
  skirt: 'blouse and skirt', beach: 'beachwear', suit: 'suit', sport: 'sportswear' };
export function bodyTitle(b: { name: string; female: boolean; own: boolean }): string {
  const parts = b.name.replace(/^lp_/, '').split('_').slice(1);
  const what = parts.map((p) => WORDS[p] ?? p).join(' ');
  return `${b.female ? 'Woman' : 'Man'}${what ? `, ${what}` : ''}`;
}

// ---- the window's state: who is shown (null: shut), and what is kept from one opening to the next
const useOpen = create<{ body: number | null }>(() => ({ body: null }));
export const openPeople = (body: number) => useOpen.setState({ body });
const close = () => useOpen.setState({ body: null });
const kept = { clip: 'walk', look: { ...DEFAULT_LOOK } as PersonLook, rate: 1, moving: true, lib: true, ctl: true };

/** the people as cards: a click opens the window on one */
export function HumanCards() {
  useEffect(() => { loadBodies(); }, []);
  const list = useBodies((s) => s.list), failed = useBodies((s) => s.failed);
  if (failed) return <p className="veh-note">The people could not be read: {failed}</p>;
  if (!list) return <p className="veh-note">Reading the people…</p>;
  return (
    <div className="face-cards">
      {[false, true].map((own) => (
        <div key={String(own)}>
          <h4>{own ? 'Sketchfab people' : 'Built here'}</h4>
          <div className="face-grid veh-grid">
            {list.filter((b) => b.own === own).map((b) => <Card key={b.index} b={b} on={false} onPick={openPeople} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

function Card({ b, on, onPick }: { b: BodyInfo; on: boolean; onPick: (index: number) => void }) {
  return (
    <button type="button" className={`face-card veh-card ppl-card ${on ? 'on' : ''}`} onClick={() => onPick(b.index)}
      title={`${bodyTitle(b)} (${b.name})\n\nClick to see them walk, run, start, stop and turn as the game draws them`}>
      <span className="face-card-wait"><Icon name="streetlife" size={22} /></span>
      <span className="face-card-name">{bodyTitle(b)}</span>
      {b.own && <span className="face-card-sub">Sketchfab</span>}
    </button>
  );
}

export function HumansModal() {
  const body = useOpen((s) => s.body);
  const editing = useEditor((s) => s.editing);
  // (the game held still under it: src/editor/hold.ts)
  useHoldGame('people', body !== null && editing);
  if (body === null || !editing) return null;
  return <Guard><Window body={body} /></Guard>;
}

/** (a fault in the window shows here and closes with it, instead of taking the editor down) */
class Guard extends Component<{ children: ReactNode }, { err: string | null }> {
  override state = { err: null as string | null };
  static getDerivedStateFromError(e: unknown) { return { err: e instanceof Error ? e.message : String(e) }; }
  override render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="fmod clay" role="dialog" aria-label="People">
        <header className="fmod-title"><h2><Icon name="streetlife" size={18} /> People</h2><p>The viewer failed: {this.state.err}</p></header>
        <button type="button" className="bgrid-x fmod-x" title="Close" aria-label="Close" onClick={() => { this.setState({ err: null }); close(); }}><Icon name="x" size={20} /></button>
      </div>
    );
  }
}

// the clips as the right panel groups them (a name not here goes under Standing)
const GROUPS: [string, string[]][] = [
  ['Walks', ['walk', 'walkF', 'walkStroll', 'walkHurry', 'walkBrisk', 'walkFQuick', 'walkFBrisk', 'walkOld', 'walkPhone', 'walkPhoneF', 'walkCarry', 'walkLoad']],
  ['Starts and stops', ['walkStart', 'walkStop', 'walkStartF', 'walkStopF']],
  ['Turns', ['walkTurnL', 'walkTurnR', 'walkTurn180']],
  ['Runs', ['jog', 'run', 'runFast', 'sprint', 'runF', 'runPlay']],
];
const TITLES: Record<string, string> = {
  walk: 'Walk', walkF: 'Woman\'s walk', walkStroll: 'Stroll', walkBrisk: 'Brisk walk', walkFBrisk: 'Woman\'s brisk walk', walkOld: 'Old man\'s walk', walkFQuick: 'Woman\'s quick steps', walkHurry: 'Quick steps',
  walkPhone: 'Texting', walkPhoneF: 'Woman texting', walkCarry: 'Head load', walkLoad: 'Head load, hand up', walkStart: 'Start', walkStop: 'Stop', walkStartF: 'Woman\'s start',
  walkStopF: 'Woman\'s stop', walkTurnL: 'Turn left', walkTurnR: 'Turn right', walkTurn180: 'Turn round', jog: 'Jog', run: 'Run', runFast: 'Fast run', sprint: 'Quick run',
  runF: 'Woman\'s run', runPlay: 'Child at play', idle: 'Idle', idleShift: 'Idle, shifting', idleHip: 'Hand on hip', idlePockets: 'Hands in pockets', idleCrossed: 'Arms crossed',
  talk: 'Talking', talk2: 'Talking 2', listen: 'Listening', phone: 'On the phone', wave: 'Waving',
};
const MADE: Record<string, string> = { mixamo: 'Mixamo motion capture, retargeted (tools/npc/mixamo_bake.mjs)', gait: 'Baked from spiderbench\'s gait for this rig (tools/npc/gait_bake.mjs)',
  spiderbench: 'spiderbench\'s own clip' };
const LIB_W = 260, CTL_W = 320, GAP = 10, EDGE = 18, RAIL = 36;

function Window({ body }: { body: number }) {
  const list = useBodies((s) => s.list);
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<PeopleStage | null>(null);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [clips, setClips] = useState<ClipInfo[]>([]);
  const [clip, setClipState] = useState(kept.clip);
  const [look, setLookState] = useState<PersonLook>(kept.look);
  const [rate, setRateState] = useState(kept.rate);
  const [moving, setMovingState] = useState(kept.moving);
  const [playing, setPlaying] = useState(true);
  const [lib, setLib] = useState(kept.lib);
  const [ctl, setCtl] = useState(kept.ctl);
  const [stats, setStats] = useState({ tris: 0, calls: 0, speed: 0 });
  const setClip = (c: string) => { kept.clip = c; setClipState(c); };
  const setLook = (l: PersonLook) => { kept.look = l; setLookState(l); };
  const setRate = (r: number) => { kept.rate = r; setRateState(r); };
  const setMoving = (m: boolean) => { kept.moving = m; setMovingState(m); };
  const b = list?.find((x) => x.index === body) ?? null;

  useEffect(() => { loadBodies(); }, []);
  useEffect(() => {
    if (!canvas.current) return;
    let st: PeopleStage;
    try { st = new PeopleStage(canvas.current, root()); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); return; }
    stage.current = st;
    // (for scripted checks: tools/editor and the like)
    if (import.meta.env.DEV) (window as unknown as { __peopleStage?: PeopleStage }).__peopleStage = st;
    st.ready().then(() => { setClips(st.clips); setReady(true); }).catch((e: unknown) => setErr(e instanceof Error ? e.message : String(e)));
    let n = 0;
    st.start(() => ({ w: Math.max(64, box.current?.clientWidth ?? 64), h: Math.max(64, box.current?.clientHeight ?? 64) }), () => {
      // (the numbers under the picture, a few times a second)
      if (++n % 10 === 0) setStats((o) => (o.tris === st.drawn.tris && o.calls === st.drawn.calls && Math.abs(o.speed - st.speedNow()) < 0.01 ? o : { ...st.drawn, speed: st.speedNow() }));
    });
    return () => { st.dispose(); stage.current = null; setReady(false); };
  }, []);
  useEffect(() => { if (ready) stage.current?.show(body); }, [ready, body]);
  useEffect(() => { if (ready) stage.current?.play(clip); }, [ready, clip]);
  useEffect(() => {
    const st = stage.current;
    if (!st) return;
    st.look = look; st.rate = rate; st.moving = moving; st.playing = playing;
    st.inset = { l: lib ? GAP + LIB_W + GAP : 0, r: ctl ? GAP + CTL_W + GAP : 0 };
  }, [look, rate, moving, playing, lib, ctl, ready]);

  // the keys: Esc shuts it, ← → the next person, ↑ ↓ the next clip, Space pauses (taken before the editor sees them)
  const order = useMemo(() => {
    const named = GROUPS.flatMap(([, ns]) => ns).filter((n) => clips.some((c) => c.name === n));
    return [...named, ...clips.map((c) => c.name).filter((n) => !named.includes(n))];
  }, [clips]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, select, textarea')) return;
      const step = (k: number) => { if (!list?.length) return; const i = list.findIndex((x) => x.index === body); openPeople(list[(i + k + list.length) % list.length].index); };
      const next = (k: number) => { const i = order.indexOf(clip); if (order.length) setClip(order[(i + k + order.length) % order.length]); };
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowDown') next(1);
      else if (e.key === 'ArrowUp') next(-1);
      else if (e.key === ' ') setPlaying((p) => !p);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [list, body, order, clip]);

  // the camera: drag to go round them and up and down, the wheel to come closer
  const drag = useRef<{ x: number; y: number; turn: number; tilt: number } | null>(null);
  const down = (e: React.PointerEvent) => {
    const st = stage.current;
    if (!st) return;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, turn: st.turn, tilt: st.tilt };
  };
  const move = (e: React.PointerEvent) => {
    const st = stage.current, d = drag.current;
    if (!st || !d) return;
    st.turn = d.turn - (e.clientX - d.x) * 0.01;
    st.tilt = Math.max(-0.3, Math.min(1.3, d.tilt + (e.clientY - d.y) * 0.006));
  };
  const up = () => { drag.current = null; };
  const wheel = (e: React.WheelEvent) => { const st = stage.current; if (st) st.zoom = Math.max(0.5, Math.min(4, st.zoom * Math.exp(-e.deltaY * 0.0015))); };

  // ---- the panel: the clip and its numbers, the clips, how it plays, how they are dressed
  const c = clips.find((x) => x.name === clip) ?? null;
  const strideK = 1;
  const loop = !!c && (!c.kind || c.kind === 'loop');
  const speed = c && c.stride > 0 ? c.stride * 30 / c.len * strideK : 0;
  const steps = c && loop && c.cycles ? (2 * c.cycles * 30 * 60) / c.len : 0;
  const clipButton = (name: string) => {
    const x = clips.find((k) => k.name === name);
    if (!x) return null;
    return (
      <button key={name} type="button" className={`ppl-chip ${clip === name ? 'on' : ''}`} onClick={() => setClip(name)}
        title={`${TITLES[name] ?? name} (${name}): ${x.len} frames${x.src ? `\nMixamo: ${x.src}` : ''}\n${MADE[x.made] ?? x.made}`}>
        {TITLES[name] ?? name}{x.made === 'mixamo' && <span className="ppl-chip-tag">mocap</span>}
      </button>
    );
  };
  const grouped = new Set(GROUPS.flatMap(([, ns]) => ns));
  const standing = clips.map((x) => x.name).filter((n) => !grouped.has(n));
  const items: Items = [
    section('Clip', [
      c ? row('Clip', `${TITLES[c.name] ?? c.name} (${c.name})`) : note('Loading the clips…'),
      c && row('Made', MADE[c.made] ?? c.made),
      c?.src && row('Mixamo', c.src),
      c && row('Length', `${c.len} frames, ${(c.len / 30).toFixed(2)} s`),
      c && speed > 0 && (loop ? row('Speed', `${speed.toFixed(2)} m/s at its own pace; ${c.stride.toFixed(2)} m a cycle`)
        : row('Carries', `${c.stride.toFixed(2)} m over it${c.kind === 'turn' && c.turn ? `, turning ${Math.abs(c.turn).toFixed(0)}° ${c.turn > 0 ? 'left' : 'right'}` : ''}`)),
      c && steps > 0 && row('Steps', `${steps.toFixed(0)} a minute at its own pace (${(steps * rate).toFixed(0)} as played)`),
      note('In the game a clip is played at the person\'s own speed against the clip\'s, so the feet keep to the ground: the pace below does the same here.', { tone: 'tip' }),
    ]),
    ...GROUPS.map(([title, names]) => group(title, [custom(title, () => <div className="ppl-chips">{names.map(clipButton)}</div>)], { tone: 'plain', key: title })),
    standing.length > 0 && group('Standing', [custom('standing', () => <div className="ppl-chips">{standing.map(clipButton)}</div>)], { tone: 'plain', key: 'standing', open: false }),
    section('Play', [
      toggle('Playing', playing, setPlaying, { hint: 'Space' }),
      slider('Pace', rate, [0.25, 2, 0.05], setRate, { hint: 'Against the clip\'s own: a person walking faster than the clip plays it faster' }),
      toggle('Ground moves', moving, setMoving, { hint: 'The floor goes by at the clip\'s speed (off: on the spot)' }),
    ]),
    section('Look', [
      slider('Skin', look.skin, [0, 1, 0.01], (v) => setLook({ ...look, skin: v })),
      select('Hairstyle', String(look.style), [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ value: String(k), label: `Style ${k + 1}` })), (v) => setLook({ ...look, style: Number(v) })),
      select('Hair colour', String(look.hair), [['0', 'Black'], ['1', 'Softer black'], ['2', 'Brown'], ['3', 'Grey']].map(([value, label]) => ({ value, label })), (v) => setLook({ ...look, hair: Number(v) })),
      select('Face', String(look.face), [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ value: String(k), label: `Face ${k + 1}` })), (v) => setLook({ ...look, face: Number(v) })),
      color('Top', look.top, (v) => setLook({ ...look, top: v })),
      color('Bottom', look.bottom, (v) => setLook({ ...look, bottom: v })),
      check('Sandals', look.sandals, (v) => setLook({ ...look, sandals: v })),
      !b?.own && slider('Build', look.build, [-0.12, 0.28, 0.01], (v) => setLook({ ...look, build: v })),
      note('The picture\'s only: in the game the street life dresses each person.'),
    ]),
  ];

  const freeL = EDGE + (lib ? GAP + LIB_W + GAP : GAP), freeR = EDGE + (ctl ? GAP + CTL_W + GAP : GAP);
  const frame = { '--veh-lib': `${LIB_W}px`, '--veh-ctl': `${CTL_W}px`, '--veh-fl': `${freeL}px`, '--veh-fr': `${freeR}px`,
    '--veh-tr': `${ctl ? freeR : EDGE + GAP + RAIL + 8}px` } as CSSProperties;
  return (
    <div className="fmod veh-win clay" style={frame} role="dialog" aria-modal="true" aria-label="People">
      <header className="veh-head">
        <h2><Icon name="streetlife" size={17} /> People {b && <span className="fmod-name">{bodyTitle(b)}</span>}</h2>
        <button type="button" className="veh-round veh-close" title="Close (Esc)" aria-label="Close" onClick={close}><Icon name="x" size={18} /></button>
      </header>
      <div className="fmod-stage veh-stage" ref={box} style={{ cursor: drag.current ? 'grabbing' : 'grab' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={wheel} onContextMenu={(e) => e.preventDefault()}>
        <canvas ref={canvas} />
        {(!ready || err) && <div className="fmod-wait">{err ? `They could not be shown: ${err}` : 'Loading the people…'}</div>}
      </div>
      {lib ? (
        <aside className="veh-float veh-lib" aria-label="The people">
          <div className="veh-float-head"><span>People{list ? ` · ${list.length}` : ''}</span>
            <button type="button" className="veh-ghost" title="Hide the list" aria-label="Hide the list" onClick={() => { kept.lib = false; setLib(false); }}><Icon name="panelLeftClose" size={15} /></button></div>
          <div className="veh-float-body">
            <Panel body items={[false, true].map((own) => group(own ? 'Sketchfab people' : 'Built here', [custom(String(own), () => (
              <div className="face-grid veh-grid">{(list ?? []).filter((x) => x.own === own).map((x) => <Card key={x.index} b={x} on={x.index === body} onPick={openPeople} />)}</div>
            ))], { tone: 'plain', key: String(own) }))} />
          </div>
        </aside>
      ) : (
        <button type="button" className="veh-glass veh-rail veh-rail-l" title="Show the people" aria-label="Show the people" onClick={() => { kept.lib = true; setLib(true); }}><Icon name="panelLeftOpen" size={16} /></button>
      )}
      {ctl ? (
        <aside className="veh-float veh-ctl" aria-label="Clips">
          <div className="veh-float-head"><span>Clips{clips.length ? ` · ${clips.length}` : ''}</span>
            <button type="button" className="veh-ghost" title="Hide the panel" aria-label="Hide the panel" onClick={() => { kept.ctl = false; setCtl(false); }}><Icon name="panelRightClose" size={15} /></button></div>
          <div className="veh-float-body"><Panel body items={items} /></div>
        </aside>
      ) : (
        <button type="button" className="veh-glass veh-rail veh-rail-r" title="Show the panel" aria-label="Show the panel" onClick={() => { kept.ctl = true; setCtl(true); }}><Icon name="panelRightOpen" size={16} /></button>
      )}
      {ready && <div className="veh-drawn">{stats.tris.toLocaleString()} triangles · {stats.calls} draw{stats.calls === 1 ? '' : 's'}{stats.speed > 0 ? ` · ${stats.speed.toFixed(2)} m/s` : ''}</div>}
    </div>
  );
}
