// A physics playground's panel (src/playground/main.tsx), down the page's right side in the car editor's style
// (src/editor/ui/carsLibrary.css), over the running game. One subject a page (src/playground/subjects.ts; Kobina,
// 27 Oct 2026: "I chose what I want to test and tune then I see things related to that only"), so the panel has only
// that subject's:
//   Test       the clock (slow motion, held, a step at a time), the camera, and the subject's own scenes
//   Read-out   what the subject's people or vehicles are doing, timed where it can be (the driving page's 0 to 100,
//              stopping distances), and the events that belong to it
//   Numbers    the physics numbers that act on it (wasm/accra-phys tune.rs), in the subject's groups, each a slider or
//              a switch with its description as the label's tooltip; changed ones marked, kept in this browser for the
//              next visit; back to the game's by group or all; copied out and pasted back as JSON
// The scenes' settings and the changed numbers are kept in this browser (localStorage, any failure ignored).
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, FlaskConical } from 'lucide-react';
import { Panel } from '../editor/ui/panel/Panel';
import { button, buttons, custom, group, note, row, section, select, slider, sub, toggle, type Items } from '../editor/ui/panel/items';
import { HAND, HELD, HL, WHEEL } from '../game/shared';
import { MODES, type PgPerson, type PgStatus, type SceneArgs, type SceneName, type TuneDef } from '../game/pgProtocol';
import type { GamePlayground } from '../game/playground';
import { shaking } from '../camera/shake';
import { setSetting, setting } from '../game/kit/settings';
import type { Subject } from './subjects';
import { KIT } from '../game/moves';
import { COURSE } from './arena';
import { heroClothTune, heroWindUniform, heroWorldWind } from '../npc/hero';
import { setWind, windVelocity2 } from '../core/wind';
import { heroShirts, setRingEdits } from '../npc/heroRings';
import '../editor/ui/carsLibrary.css';
import './playground.css';

/** the page's camera, as the panel moves it: put at a point looking a way (headings and pitches in degrees), the game's
 *  camera following the player or the page's own free one */
export interface PgView {
  lookFrom(x: number, y: number, z: number, heading: number, pitch: number): void;
  follow(on: boolean): void;
  following(): boolean;
  /** where on the test ground a point is (three.js x, z): "the 15 cm kerb", "the road" */
  where(x: number, z: number): string;
  /** the page's own camera on the player: from `round` degrees round them (0 in front of them, 90 on their left, 180
   *  behind), `dist` metres off, looking at `height` metres up them */
  onPlayer(round: number, dist: number, height: number): void;
  /** a vehicle's condition as the newest snapshot has it (src/game/shared.ts HL); null: no such vehicle */
  condition(slot: number): Float32Array | null;
  /** the way the player faces (degrees clockwise from north); null: no player */
  facing(): number | null;
  /** the player's hands (src/game/game.ts): what is in them, their buttons held from now on, and pressed for one frame (HAND) */
  hands: { take(item: number, mode?: number, side?: number): void; hold(bits: number): void; press(bits: number): void; dodge(key?: string): void };
}

// ---- the scenes' settings, kept in this browser
type Settings = Record<string, number | string | boolean>;
const DEFAULTS: Settings = {
  n: 3, radius: 1.6, arc: 120, who: -1, gesture: 'rageAny', secs: 0, atPlayer: true, bumpSpeed: 1.5, strollSpeed: 1.4,
  nmModel: 'sedan', nmKmh: 40, nmGap: 0.8,
  model: 'sedan', kmh: 30, hitFrom: 0, offset: 0, walk: 0, crossing: false, run: 25, hold: true, brakeAfter: true,
  okKmh: 40, bikeKmh: 20, rider: true,
  ccKmh: 50, otherModel: 'sedan', otherKmh: 0, angle: 90,
  wallKmh: 50, condOf: -1, condHurt: 0.25, condWheel: 0, rowGap: 1.2, impulse: 120, up: 0, height: 3, limp: true, follow: true, view: 'side', myCar: 'sedan',
  // (the cloth page: the wind over the ground, m/s and the compass side it comes from; how the cloth moves, as shares
  // of the game's own; what he wears)
  windV: 4.5, windFrom: 215, clothOut: 1, clothRipple: 1, clothTrail: 1, clothFast: 1, shirt: '', teeOn: true, hatOn: true, shoesOn: true,
  // (the moves page: the clip shown and where in it, how the player walks)
  clip: 0, clipFrame: 0, clipRate: 1, style: 0,
};
const STYLES = ['As everyone', 'Old, slow', 'Old, a shuffle', 'With a stick', 'With a walking frame'].map((label, k) => ({ value: String(k), label }));
const DOING = ['nothing', 'fitted to an obstacle', 'gathering to jump', 'in the air', 'landing', 'on a ladder', 'on a wall', 'pulling up', 'squatting', 'a clip shown', 'crouched', 'going up to it'];
const keepKey = (id: string) => `accra.playground.${id}.v2`;
const tuneKey = (id: string) => `accra.playground.${id}.tunes`;
function load(id: string): Settings {
  try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(keepKey(id)) ?? '{}') as Settings) }; } catch { return { ...DEFAULTS }; }
}
function keep(id: string, s: Settings): void {
  try { localStorage.setItem(keepKey(id), JSON.stringify(s)); } catch { /* a private window: not kept */ }
}

const MODELS = ['sedan', 'hatch', 'suv', 'pickup', 'trotro', 'truck', 'bus'].map((v) => ({ value: v, label: v }));
const MY_MODELS = [...MODELS, { value: 'moto', label: 'moto (okada)' }];
const HIT_FROM = [{ value: '0', label: 'their front' }, { value: '90', label: 'their side' }, { value: '180', label: 'their back' }];
const CAMS = [{ value: 'side', label: 'Side on' }, { value: 'behind', label: 'Behind the car' }, { value: 'above', label: 'From above' }];
const KMH = 3.6;

/** a re-render whenever the playground has news */
function useNews(pg: GamePlayground): void {
  const [, bump] = useState(0);
  useEffect(() => pg.on(() => bump((n) => n + 1)), [pg]);
}

/** degrees clockwise from north of a way along the ground (three.js x, z) */
const headingOf = (x: number, z: number) => (Math.atan2(x, -z) * 180) / Math.PI;

/** the camera on the scene just set up */
function frame(pg: GamePlayground, view: PgView, how: string): void {
  const s = pg.last;
  if (!s?.ok || !s.at || !s.way) return;
  const [x, y, z] = s.at, [bx, bz] = s.way, rx = -bz, rz = bx;
  view.follow(false);
  if (how === 'above') view.lookFrom(x - bx * 2, y + 18, z - bz * 2, headingOf(bx, bz), -78);
  else if (how === 'behind') view.lookFrom(x - rx * 34 - bx * 3, y + 3.2, z - rz * 34 - bz * 3, headingOf(rx, rz), -6);
  // (side on: from behind the scene along its way; a crash 20 m back and 5 m on along the car's way, so what comes from
  // the left crosses the view and what it throws on stays in it; people among themselves, 7 m back at eye height)
  else if (/^crash|^drop|^shove/.test(s.name)) view.lookFrom(x - bx * 20 + rx * 5, y + 3.5, z - bz * 20 + rz * 5, headingOf(bx, bz), -8);
  else view.lookFrom(x - bx * 7, y + 1.9, z - bz * 7, headingOf(bx, bz), -6);
}

/** the subject's numbers as they stand: each known key's index and def, by group */
function tunesOf(subject: Subject, defs: TuneDef[]): { title: string; ks: number[] }[] {
  return subject.tunes.map((g) => ({ title: g.title, ks: g.keys.map((key) => defs.findIndex((d) => d.key === key)).filter((k) => k >= 0) }));
}
const isChanged = (d: TuneDef, v: number) => Math.abs(v - d.def) > 1e-6;

export function PlaygroundPanel({ pg, view, subject }: { pg: GamePlayground; view: PgView; subject: Subject }) {
  useNews(pg);
  const [tab, setTab] = useState<'test' | 'numbers'>('test');
  const [st, setSt] = useState<Settings>(() => load(subject.id));
  const put = (k: string, v: number | string | boolean) => setSt((o) => { const n = { ...o, [k]: v }; keep(subject.id, n); return n; });
  const [paste, setPaste] = useState<string | null>(null);
  // (the cloth page's wind, its cloth numbers and what he wears, as set here: into what his material reads)
  const cloth = subject.id === 'cloth';
  useEffect(() => {
    if (!cloth) return;
    // (into the one wind, src/core/wind.ts, and from it over the ground for his clothes)
    setWind({ speed: Number(st.windV), from: Number(st.windFrom) });
    windVelocity2(heroWorldWind);
    heroClothTune.value.set(Number(st.clothOut), Number(st.clothRipple), Number(st.clothTrail), Number(st.clothFast));
  }, [cloth, st.windV, st.windFrom, st.clothOut, st.clothRipple, st.clothTrail, st.clothFast]);
  useEffect(() => {
    if (!cloth) return;
    setRingEdits({ shirt: String(st.shirt), off: [!st.teeOn && 'tee', !st.hatOn && 'hat', !st.shoesOn && 'shoes'].filter(Boolean).join(',') });
  }, [cloth, st.shirt, st.teeOn, st.hatOn, st.shoesOn]);

  // (the status ten times a second, and the tunables once)
  useEffect(() => {
    pg.watch(true);
    if (!pg.info) pg.ask();
    return () => pg.watch(false);
  }, [pg]);
  // (the numbers changed on this page last time, set again once the physics has said what it has)
  const restored = useRef(false);
  const info = pg.info;
  useEffect(() => {
    if (!info || restored.current) return;
    restored.current = true;
    let kept = '{}';
    try { kept = localStorage.getItem(tuneKey(subject.id)) ?? '{}'; } catch { /* a private window: nothing kept */ }
    if (subject.starts) applyValues(pg, subject, JSON.stringify(subject.starts));
    applyValues(pg, subject, kept);
  }, [info, pg, subject]);
  // (the changed numbers kept as they change)
  const changedJson = info ? JSON.stringify(changedValues(pg, subject)) : '';
  useEffect(() => {
    if (!restored.current || !changedJson) return;
    try { localStorage.setItem(tuneKey(subject.id), changedJson); } catch { /* not kept */ }
  }, [changedJson, subject]);
  // (the camera on each scene as it is set up, when asked: the pages that stage scenes)
  const last = pg.last;
  const frames = subject.id === 'ragdoll' || subject.id === 'crash' || subject.id === 'rage';
  useEffect(() => { if (frames && last && st.follow) frame(pg, view, String(st.view)); }, [last, pg, view, st.follow, st.view, frames]);

  const items = useMemo<Items>(() => (tab === 'test'
    ? [clock(pg, view, st, put, frames), group('Test', tests(subject, pg, view, st, put), { tone: 'create', open: true }), group('Read-out', readout(subject, pg, view, Number(st.condOf)), { tone: 'selection', open: true })]
    : numbers(subject, pg, setPaste)),
  [pg, view, tab, st, subject, frames, pg.info, pg.status, pg.scale, pg.paused, pg.last]);

  const changed = info ? Object.keys(changedValues(pg, subject)).length : 0;
  return (
    // (clay: the editor's controls' tokens and type are scoped to it: src/vendor/sculptor/styles.css)
    <aside className="clay pg-panel veh-float" aria-label={`${subject.title} playground`}>
      <div className="veh-float-head pg-head">
        <a className="pg-home" href="/playground.html" title="Back to every playground"><ArrowLeft size={14} /> Home</a>
        <span className="pg-title"><FlaskConical size={14} /> {subject.title}</span>
        <span className="veh-glass veh-tabs pg-tabs" role="tablist">
          {(['test', 'numbers'] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              {t === 'test' ? 'Test' : `Numbers${changed ? ` (${changed})` : ''}`}
            </button>
          ))}
        </span>
      </div>
      <div className="veh-float-body"><Panel body items={items} /></div>
      {paste !== null && (
        <div className="pg-paste veh-ask">
          <h3>Paste values</h3>
          <textarea value={paste} onChange={(e) => setPaste(e.target.value)} placeholder='{"veh.brakeG": 1.1, ...}' rows={8} />
          <div className="pg-paste-acts">
            <button type="button" className="veh-ghost" onClick={() => setPaste(null)}>Cancel</button>
            <button type="button" className="veh-ghost on" onClick={() => { applyValues(pg, subject, paste); setPaste(null); }}>Apply</button>
          </div>
        </div>
      )}
    </aside>
  );
}

// ---- the clock and the camera, on every page
function clock(pg: GamePlayground, view: PgView, st: Settings, put: (k: string, v: number | string | boolean) => void, frames: boolean): Items[number] {
  return group('Time and camera', [
    slider('Speed (of real time)', pg.scale, [0.05, 1, 0.05], (v) => pg.time(v, pg.paused), { hint: 'Slow motion: the physics and what is drawn run at this share of real time.' }),
    toggle('Held', pg.paused, (v) => pg.time(pg.scale, v), { hint: 'The physics stands still; the camera still moves.' }),
    buttons(button('Step 1/120 s', () => pg.step(1), { title: 'One step while held' }), button('Step 1/10 s', () => pg.step(12), { title: 'Twelve steps while held' })),
    toggle('Follow the player', view.following(), (v) => view.follow(v), { hint: 'The game\'s camera behind the player, and the keys move them; off: the page\'s own camera (drag to turn, right-drag to move, wheel to zoom).' }),
    frames && select('On a scene', String(st.view), CAMS, (v) => { put('view', v); if (pg.last) frame(pg, view, v); }),
    frames && toggle('To each scene', st.follow === true, (v) => put('follow', v), { hint: 'The camera goes to each scene as it is set up.' }),
    frames && buttons(button('On the scene', () => frame(pg, view, String(st.view)))),
  ], { tone: 'plain', open: true });
}

// ---- each subject's scenes
function tests(subject: Subject, pg: GamePlayground, view: PgView, st: Settings, put: (k: string, v: number | string | boolean) => void): Items {
  const n = (k: string) => Number(st[k]), b = (k: string) => st[k] === true, s = (k: string) => String(st[k]);
  const run = (name: SceneName, args: SceneArgs = {}) => pg.scene(name, args);
  const at = (name: SceneName, x: number, z: number, heading: number, more: SceneArgs = {}) => { run(name, { x, z, heading, ...more }); view.follow(true); };
  const carArgs = { model: s('model'), hold: b('hold'), brakeAfter: b('brakeAfter'), run: n('run') };
  const clear = buttons(button('Clear', () => run('clear'), { title: 'Everything of the game\'s gone but you' }));
  switch (subject.id) {
    case 'drive': return [
      section('Your car', [
        select('Car', s('myCar'), MY_MODELS, (v) => put('myCar', v)),
        buttons(button('Get in here', () => { run('drive', { model: s('myCar') }); view.follow(true); }, { title: 'A new one where you stand, the way the camera looks' }),
          button('Get out', () => run('leave'))),
      ], { open: true }),
      section('Start at', [
        buttons(
          button('The straight', () => at('drive', -150, 2.5, 90, { model: s('myCar') }), { title: '1 km of road east, for 0 to 100 and stopping' }),
          button('The ramps', () => at('drive', 23, -60, 180, { model: s('myCar') }), { title: 'Across the road onto the 15 degree ramp, 3 m up' }),
          button('The kerbs', () => at('drive', -54, 30, 0, { model: s('myCar') }), { title: 'Across the road onto the 10 cm kerb (the others east of it)' }),
        ),
      ], { open: true }),
      note('W goes, S brakes and then reverses, A and D steer; S with a turn above 25 km/h drifts. F gets out. The read-out times 0 to 100 km/h from a standstill and every run down to a stop.', { inline: true }),
    ];
    case 'camera': {
      const near = (m: number) => () => shaking.add(1, m, 19);
      return [
        section('What is felt', [
          buttons(button('At the side of the ramp', () => at('drive', -30, 12, 90, { model: s('myCar') }), { title: 'Flat out into it: a crash, felt' }), button('Off the ramp', () => at('drive', 23, -60, 180, { model: s('myCar') }), { title: 'Flat out over the 15 degree ramp: felt as it comes down' })),
          buttons(button('On foot, on the ramps', () => at('player', 45, -14, 180), { title: 'Jump off the high end: a fall of 3 m' })),
        ], { open: true }),
        section('The shake by itself', [
          buttons(button('Small', () => shaking.add(0.3)), button('Middling', () => shaking.add(0.6)), button('Hard', () => shaking.add(1))),
          buttons(button('A blast beside you', near(3)), button('20 m off', near(20)), button('60 m off', near(60))),
          toggle('Camera shake', setting('camera.shake') > 0, (v) => { setSetting('camera.shake', +v); put('shakes', v); }, { hint: 'the player\'s own switch, in Settings' }),
          toggle('Gamepad shakes', setting('pad.shake') > 0, (v) => { setSetting('pad.shake', +v); put('padShakes', v); }),
        ], { open: true }),
        section('Areas that set the camera', [
          buttons(button('Drive into the fixed camera', () => at('drive', -150, 2.5, 90, { model: s('myCar') })), button('Walk in it', () => at('player', -90, 4, 90)), button('Where it is pulled back', () => at('player', 25, 4, 0))),
        ], { open: true }),
        note('Drive on from the start: 40 m ahead the camera stands beside the road and turns after you, shaking a little; out of it, it is behind you again.', { inline: true }),
      ];
    }
    case 'foot': return [
      section('Start at', [
        buttons(
          button('The kerbs', () => at('player', -54, -2, 0), { title: 'Facing the 10 cm kerb; 15, 20, 25 and 30 cm to the east' }),
          button('The ramps', () => at('player', 23, 4, 180), { title: 'Facing the 15 degree ramp; 25 to 55 degrees to the east' }),
          button('Open grass', () => at('player', -200, 40, 0)),
        ),
      ], { open: true }),
      note('Kerbs west to east: 10, 15, 20, 25, 30 cm. Ramps west to east: 15, 25, 35, 45, 55 degrees, 3 m up. W A S D jog, with Ctrl (or ⌘) walk, with Shift run; Space jumps, Z crawls.', { inline: true }),
    ];
    case 'moves': {
      const me = pg.status?.people.find((p) => p.player)?.doing;
      const goTo = (id: string, back: number, off = 0) => { const c = COURSE.find((x) => x.id === id)!; return () => at('player', c.x + off, c.z + back, 0); };
      const top = (id: string, heading = 180) => { const c = COURSE.find((x) => x.id === id)!; return () => at('player', c.x, c.z + c.d - 1.6, heading); };
      const short = (c: { name: string }) => c.name.replace(/, .*/, '');
      const show = (a: SceneArgs) => run('show', { id: n('clip'), frame: n('clipFrame'), rate: n('clipRate'), ...a });
      return [
        section('Start at', [
          sub('Vaults', [buttons(...COURSE.filter((c) => /^v\d/.test(c.id)).map((c) => button(short(c), goTo(c.id, 4.5), { title: `Facing the ${short(c)} box: Space standing at it, walking or running up to it` })))]),
          sub('Blocks to get up onto', [buttons(...COURSE.filter((c) => c.id.startsWith('on')).map((c) => button(short(c), goTo(c.id, 3))))]),
          sub('Walls', [buttons(...COURSE.filter((c) => c.kind === 'wall').map((c) => button(c.name, goTo(c.id, 3), { title: 'Space up it; W up, S down, Space lets go' })))]),
          sub('Ladders', [buttons(button('Upright', goTo('ladderUp', 1.6)), button('Leaning', goTo('ladderLean', 2.2)), button('On top', () => { const c = COURSE.find((x) => x.id === 'ladderUp')!; at('player', c.x, c.z - 1.2, 180); }, { title: 'On the platform: walk to the ladder and Space to go down it' }))]),
          sub('Ledges (Space jumps down, X dives)', [buttons(...COURSE.filter((c) => c.kind === 'drop').map((c) => button(c.name, top(c.id))))]),
          buttons(button('The gaps', top('gapA'), { title: 'A gap of 1.6 m, then one of 2.4 m' }), button('The bar', goTo('bar', 3), { title: '1.3 m: crouch (Z) to go under it' }), button('Open grass', () => at('player', -60, 30, 90))),
        ], { open: true }),
        section('You', [
          buttons(button('Crouch', () => run('moves', { what: 0 })), button('Squat', () => run('moves', { what: 2 })), button('Stand up', () => run('moves', { what: 1 }))),
          buttons(button('Jump / over / up', () => run('moves', { what: 3 }), { title: 'What Space does' }), button('Dive', () => run('moves', { what: 4 }), { title: 'What X does' })),
          select('You walk', String(me?.style ?? n('style')), STYLES, (v) => { put('style', Number(v)); run('style', { style: Number(v) }); }),
        ], { open: true }),
        section('Old people', [
          buttons(button('All four walk across', () => { view.lookFrom(-60, 2.4, 38, 0, -8); run('old', { gap: 1.8 }); }), button('All four stand', () => { view.lookFrom(-60, 2.4, 36, 0, -8); run('old', { gap: 1.4, run: 0, walk: false }); })),
          buttons(...STYLES.slice(1).map((o) => button(o.label, () => { view.lookFrom(-60, 2.0, 35, 0, -8); run('old', { style: Number(o.value), run: 2 }); }))),
          buttons(button('Stop', () => run('stroll', { speed: 0 })), button('Turn round', () => run('stroll', { heading: 270, speed: 1.4 })), button('Clear', () => run('clear'))),
        ], { open: true }),
        section('Each clip by itself', [
          select('Clip', s('clip'), KIT.map(([, label], k) => ({ value: String(k), label })), (v) => { put('clip', Number(v)); put('clipFrame', 0); run('show', { id: Number(v), frame: 0, rate: n('clipRate') }); }),
          slider('Speed (x)', n('clipRate'), [0.1, 1, 0.05], (v) => { put('clipRate', v); if (me?.state === 9) run('show', { id: n('clip'), frame: me.frame, rate: v }); }),
          slider('Held at frame', n('clipFrame'), [0, 360, 1], (v) => { put('clipFrame', v); show({ frame: v, rate: 0 }); }, { hint: '30 a second; it wraps at the clip\'s end.' }),
          buttons(button('Play it', () => show({ frame: 0 })), button('Stop', () => run('show', { id: -1 }))),
        ]),
        section('Look at you', [
          buttons(
            button('Front', () => view.onPlayer(0, 3.2, 1)),
            button('Back', () => view.onPlayer(180, 3.2, 1)),
            button('Left', () => view.onPlayer(90, 3.2, 1)),
            button('Right', () => view.onPlayer(-90, 3.2, 1)),
          ),
        ]),
        note('W A S D jog, with Ctrl (or ⌘) walk, with Shift run. Space goes over, onto or up what is ahead, off an edge, or jumps forward. X dives into a roll. Z crouches; standing still, Z again squats; Z or Space gets up. Shift and Z is the crawl. On a ladder or wall, W and S climb and Space lets go.', { inline: true }),
      ];
    }
    case 'stamina': {
      const set = (note: string, a: SceneArgs) => run('stamina', { note, ...a });
      const info = pg.info, rate = info ? info.defs.findIndex((d) => d.key === 'stam.rate') : -1;
      const sm = pg.status?.stamina;
      return [
        section('Start at', [
          buttons(
            button('The straight', () => at('player', -150, 2.5, 90), { title: '1 km of road east' }),
            button('The ramps', () => at('player', 23, 4, 180), { title: 'Facing the 15 degree ramp: uphill costs more' }),
          ),
        ], { open: true }),
        section('His energy', [
          buttons(
            button('Fresh', () => set('fresh', { energy: 1, tired: 0 }), { title: 'All his energy, no tiredness' }),
            button('Winded', () => set('winded', { energy: 0.2, tired: 0.1 }), { title: 'Too little left to run: Shift is a jog' }),
            button('Worn out', () => set('worn out', { energy: 0, tired: 0.5 }), { title: 'None left and as tired as he gets: a walk only, and a walk gives back half' }),
          ),
          rate >= 0 && info && slider('All of it faster (x)', info.values[rate], [info.defs[rate].min, info.defs[rate].max, info.defs[rate].step], (v) => pg.set(rate, v),
            { hint: 'The tiring, the getting back, the sweat and the drying this many times faster. At 10 a fresh run lasts 30 m and a jog 150 m.' }),
        ], { open: true }),
        section('His sweat', [
          buttons(
            button('Dry', () => set('dry', { sweat: 0, wet: 0 })),
            button('Sweaty', () => set('sweaty', { sweat: 0.55, wet: 0.3 }), { title: 'His face and arms shine; the first patches on his top' }),
            button('Drenched', () => set('drenched', { sweat: 1, wet: 1 }), { title: 'As sweaty as he gets, his top soaked through' }),
          ),
          slider('On his skin', sm?.sweat ?? 0, [0, 1, 0.01], (v) => set('sweat set', { sweat: v }), { hint: 'It dries by itself while he walks or stands: hold the time (above) to keep a level while looking.' }),
          slider('His top\'s wetness', sm?.wet ?? 0, [0, 1, 0.01], (v) => set('top set', { wet: v }), { hint: 'It follows the sweat on his skin: over the level the top wets from, it soaks; under it, it dries.' }),
        ], { open: true }),
        section('Look at him', [
          buttons(
            button('Front', () => view.onPlayer(0, 2.6, 1.25)),
            button('Back', () => view.onPlayer(180, 2.6, 1.25)),
            button('Left', () => view.onPlayer(90, 2.6, 1.25)),
            button('Right', () => view.onPlayer(-90, 2.6, 1.25)),
          ),
          buttons(
            button('Face', () => view.onPlayer(20, 0.9, 1.62)),
            button('Chest', () => view.onPlayer(0, 1.2, 1.3)),
            button('His back, close', () => view.onPlayer(180, 1.2, 1.3)),
          ),
        ], { open: true }),
        note('W A S D jog; with Ctrl (or ⌘) held he walks, with Shift he runs. Tired, a run falls to a jog and a jog to a walk; walking gives some of it back, standing still the rest. The views are the page\'s own camera (drag to turn): Follow the player gives the keys back.', { inline: true }),
      ];
    }
    case 'cloth': {
      // (from a side of him as he stands now: 0 his front, 90 his left, 180 his back, -90 his right)
      const side = (round: number) => () => { const h = view.facing(); if (h != null) put('windFrom', ((Math.round(h - round) % 360) + 360) % 360); };
      const shirts = heroShirts().map((x) => ({ value: x.id, label: x.title ?? x.id }));
      return [
        section('The wind over the ground', [
          slider('Strength (m/s)', n('windV'), [0, 25, 0.5], (v) => put('windV', v), { hint: 'A light breeze is 2 to 4 m/s, Accra\'s sea breeze 4 to 6, a squall before rain 10 to 18. He feels this less his own speed.' }),
          buttons(
            button('Still', () => put('windV', 0)),
            button('Breeze', () => put('windV', 4.5), { title: 'The sea breeze: 4.5 m/s' }),
            button('Strong', () => put('windV', 10)),
            button('Squall', () => put('windV', 18)),
          ),
          slider('From (degrees, 0 north)', n('windFrom'), [0, 359, 1], (v) => put('windFrom', v), { hint: 'The compass side it blows from: 215 is the south-west, where Accra\'s sea breeze comes from.' }),
          buttons(
            button('His front', side(0), { title: 'Blowing into his face as he stands now' }),
            button('His back', side(180)),
            button('His left', side(90)),
            button('His right', side(-90)),
          ),
        ], { open: true }),
        section('How the cloth moves (x the game\'s)', [
          slider('Out', n('clothOut'), [0, 3, 0.05], (v) => put('clothOut', v), { hint: 'How far the cloth billows and ripples out from him.' }),
          slider('Ripple depth', n('clothRipple'), [0, 3, 0.05], (v) => put('clothRipple', v), { hint: 'How deep the ripples are against the billow.' }),
          slider('Trail', n('clothTrail'), [0, 3, 0.05], (v) => put('clothTrail', v), { hint: 'How far the loose cloth is carried down the wind.' }),
          slider('Ripple speed', n('clothFast'), [0, 3, 0.05], (v) => put('clothFast', v), { hint: 'How fast the ripples run over the cloth.' }),
          buttons(button('Back to the game\'s', () => { put('clothOut', 1); put('clothRipple', 1); put('clothTrail', 1); put('clothFast', 1); })),
          note('These four are tried here only: tell me the values you like and they become the game\'s.', { inline: true }),
        ], { open: true }),
        section('What he wears', [
          shirts.length > 0 && select('Shirt', s('shirt') || shirts[0].value, shirts, (v) => put('shirt', v)),
          toggle('Shirt on', b('teeOn'), (v) => put('teeOn', v)),
          toggle('Hat on', b('hatOn'), (v) => put('hatOn', v)),
          toggle('Shoes on', b('shoesOn'), (v) => put('shoesOn', v)),
        ], { open: true }),
        section('Look at him', [
          buttons(
            button('Front', () => view.onPlayer(0, 2.6, 1.1)),
            button('Back', () => view.onPlayer(180, 2.6, 1.1)),
            button('Left', () => view.onPlayer(90, 2.6, 1.1)),
            button('Right', () => view.onPlayer(-90, 2.6, 1.1)),
          ),
          buttons(
            button('Hem, front', () => view.onPlayer(0, 1.1, 0.95)),
            button('Hem, back', () => view.onPlayer(180, 1.1, 0.95)),
            button('Sleeve', () => view.onPlayer(80, 0.9, 1.3)),
            button('Legs', () => view.onPlayer(60, 1.6, 0.5)),
          ),
        ], { open: true }),
        note('W A S D jog; with Ctrl (or ⌘) held he walks, with Shift he runs. Speed (above) slows the cloth with everything else, and Held freezes it with the wind he felt, to look at from every side. The views are the page\'s own camera (drag to turn): Follow the player gives the keys back.', { inline: true }),
      ];
    }
    case 'hands': {
      const h = view.hands, once = (bits: number) => () => h.press(bits), hold = (bits: number, ms: number) => () => { h.hold(bits); setTimeout(() => h.hold(0), ms); };
      const phone = (mode: number, side: number) => () => h.take(HELD.phone, mode, side);
      const guns = (item: number) => [
        button('Take it out', () => h.take(item)),
        button('Aim', () => h.hold(HAND.guard), { title: 'Until lowered' }),
        button('Lower it', () => h.hold(0)),
        button('Shoot', () => { h.hold(HAND.guard); setTimeout(() => h.press(HAND.hit), 450); }),
        ...(item === HELD.rifle ? [button('A burst', () => { h.hold(HAND.guard); setTimeout(() => h.hold(HAND.guard | HAND.hit), 450); setTimeout(() => h.hold(HAND.guard), 1150); })] : []),
        button('Load', once(HAND.kick)),
      ];
      const club = (item: number) => [button('Take it out', () => h.take(item)), button('Swing', once(HAND.hit), { title: 'Across, back, down: the next each time' }), button('Three swings', () => [0, 750, 1500].forEach((t) => setTimeout(once(HAND.hit), t))), button('Guard', hold(HAND.guard, 2500))];
      return [
        section('The phone, looked at', [buttons(button('Right hand', phone(0, 0)), button('Left hand', phone(0, 1)), button('Both hands', phone(0, 2)), button('Press it', once(HAND.hit), { title: 'The other hand\'s finger, or the thumbs' }))], { open: true }),
        section('Held, not looked at', [buttons(button('Right hand', phone(1, 0)), button('Left hand', phone(1, 1)), button('Both hands', phone(1, 2)))], { open: true }),
        section('A call', [buttons(button('Right ear', phone(2, 0)), button('Left ear', phone(2, 1)), button('Put it away', () => h.take(HELD.none)))], { open: true }),
        section('Fists', [
          buttons(button('Strike', once(HAND.hit), { title: 'Jab, cross, hook, hook, uppercut: the next each time' }), button('All five', () => [0, 620, 1240, 1860, 2480].forEach((t) => setTimeout(once(HAND.hit), t))), button('Kick', once(HAND.kick), { title: 'Front, low, high: the next each time' }), button('Three kicks', () => [0, 1100, 2200].forEach((t) => setTimeout(once(HAND.kick), t)))),
          buttons(button('Guard', hold(HAND.guard, 2500)), button('Duck', () => h.dodge('KeyW')), button('Dodge left', () => h.dodge('KeyA')), button('Dodge right', () => h.dodge('KeyD')), button('Dodge back', () => h.dodge('KeyS'))),
          buttons(button('Someone to fight', () => run('spar'), { title: 'In front of you, and against you' }), button('Someone standing', () => run('spar', { fights: false }))),
        ], { open: true }),
        section('Wood', [buttons(...club(HELD.wood))], { open: true }),
        section('Baton', [buttons(...club(HELD.baton))], { open: true }),
        section('Handgun', [buttons(...guns(HELD.pistol))], { open: true }),
        section('Rifle', [buttons(...guns(HELD.rifle), button('A wall and people', () => run('targets')))], { open: true }),
        section('Look at yourself', [
          buttons(button('Front', () => view.onPlayer(0, 2.4, 1.2)), button('Back', () => view.onPlayer(180, 2.4, 1.2)), button('Left', () => view.onPlayer(90, 2.4, 1.2)), button('Right', () => view.onPlayer(-90, 2.4, 1.2))),
          buttons(button('Hands, front', () => view.onPlayer(20, 0.9, 1.3)), button('Hands, left', () => view.onPlayer(80, 0.9, 1.3)), button('Hands, right', () => view.onPlayer(-80, 0.9, 1.3)), button('Follow me', () => view.follow(true))),
        ], { open: true }),
        note('Playing: Tab and Shift+Tab change what is held. The left mouse strikes, swings, shoots or presses the phone; the right one guards, aims or takes the phone to the ear; R kicks or loads; I is the phone, O the other hand; guarding, Space and a way dodge that way. Shots go where the game\'s camera looks.', { inline: true }),
        clear,
      ];
    }
    case 'ragdoll': return [
      section('Shoved', [
        slider('Push (N s)', n('impulse'), [0, 600, 5], (v) => put('impulse', v), { hint: 'At the chest; 77 kg: 100 N s is 1.3 m/s.' }),
        slider('Upwards (share)', n('up'), [0, 1, 0.05], (v) => put('up', v)),
        buttons(button('Shove someone', () => run('shove', { impulse: n('impulse'), up: n('up') }))),
      ], { open: true }),
      section('Dropped', [
        slider('Height (m)', n('height'), [0.5, 20, 0.5], (v) => put('height', v)),
        toggle('Limp from the start', b('limp'), (v) => put('limp', v), { hint: 'A ragdoll from the start (off: they fall on their feet: the falling and landing clips).' }),
        buttons(button('Drop someone', () => run('drop', { height: n('height'), limp: b('limp') }))),
      ], { open: true }),
      section('Hit by a car', [
        select('Car', s('model'), MODELS, (v) => put('model', v)),
        slider('Speed (km/h)', n('kmh'), [2, 120, 1], (v) => put('kmh', v)),
        select('Hit on', String(st.hitFrom), HIT_FROM, (v) => put('hitFrom', Number(v))),
        slider('Off-centre (m)', n('offset'), [-1.5, 1.5, 0.05], (v) => put('offset', v)),
        slider('Their pace (m/s)', n('walk'), [0, 5, 0.1], (v) => put('walk', v)),
        toggle('Crossing its way', b('crossing'), (v) => put('crossing', v), { hint: 'Walking across the car\'s way into its path, timed to meet it (off: walking at it).' }),
        slider('Run-up (m)', n('run'), [5, 80, 1], (v) => put('run', v)),
        toggle('Hold the speed to the hit', b('hold'), (v) => put('hold', v), { hint: 'An autopilot holds its speed and way until its first hard contact (off: launched, then it rolls).' }),
        toggle('Brake after the hit', b('brakeAfter'), (v) => put('brakeAfter', v)),
        buttons(button('Run it', () => run('crashPerson', { ...carArgs, kmh: n('kmh'), hitFrom: n('hitFrom'), offset: n('offset'), walk: n('walk'), crossing: b('crossing') }))),
      ], { open: true }),
      clear,
    ];
    case 'crash': return [
      section('The car', [
        select('Car', s('model'), MODELS, (v) => put('model', v)),
        slider('Run-up (m)', n('run'), [5, 80, 1], (v) => put('run', v)),
        toggle('Hold the speed to the hit', b('hold'), (v) => put('hold', v), { hint: 'An autopilot holds its speed and way until its first hard contact (off: launched, then it rolls).' }),
        toggle('Brake after the hit', b('brakeAfter'), (v) => put('brakeAfter', v)),
      ], { open: true }),
      section('Into a car', [
        slider('Speed (km/h)', n('ccKmh'), [5, 140, 1], (v) => put('ccKmh', v)),
        select('The other', s('otherModel'), MODELS, (v) => put('otherModel', v)),
        slider('Its speed (km/h)', n('otherKmh'), [0, 120, 1], (v) => put('otherKmh', v)),
        slider('Angle (degrees)', n('angle'), [0, 180, 5], (v) => put('angle', v), { hint: '90: into its side (a T-bone); 180: head on; 0: from behind.' }),
        buttons(button('Run it', () => run('crashCar', { ...carArgs, kmh: n('ccKmh'), otherModel: s('otherModel'), otherKmh: n('otherKmh'), angle: n('angle') }))),
      ], { open: true }),
      section('Into a wall', [
        slider('Speed (km/h)', n('wallKmh'), [5, 140, 1], (v) => put('wallKmh', v)),
        buttons(button('Run it', () => run('crashWall', { ...carArgs, kmh: n('wallKmh') }))),
      ], { open: true }),
      condition(pg, st, put),
      section('Into an okada', [
        slider('Car speed (km/h)', n('okKmh'), [5, 120, 1], (v) => put('okKmh', v)),
        slider('Okada speed (km/h)', n('bikeKmh'), [0, 80, 1], (v) => put('bikeKmh', v)),
        toggle('Its rider on it', b('rider'), (v) => put('rider', v)),
        buttons(button('Run it', () => run('crashOkada', { ...carArgs, kmh: n('okKmh'), bikeKmh: n('bikeKmh'), rider: b('rider') }))),
      ]),
      clear,
    ];
    case 'rage': {
      const people = pg.status?.people ?? [];
      const whoOpts = [{ value: '-1', label: 'The nearest' }, { value: '-2', label: 'Everyone' },
        ...people.filter((p) => !p.player).map((p) => ({ value: String(p.slot), label: `Person ${p.slot}` }))];
      const gestures = (pg.info?.gestures ?? ['rageAny']).map((g) => ({ value: g, label: g }));
      return [
        section('People round you', [
          slider('How many', n('n'), [1, 7, 1], (v) => put('n', v)),
          slider('How far (m)', n('radius'), [0.8, 6, 0.1], (v) => put('radius', v)),
          slider('Spread (degrees)', n('arc'), [0, 300, 5], (v) => put('arc', v)),
          buttons(button('Round me', () => run('crowd', { n: n('n'), radius: n('radius'), arc: n('arc') }))),
        ], { open: true }),
        section('What they do', [
          select('Who', s('who'), whoOpts, (v) => put('who', Number(v))),
          select('Gesture', s('gesture'), gestures, (v) => put('gesture', v)),
          slider('For (s, 0 once)', n('secs'), [0, 15, 0.5], (v) => put('secs', v)),
          toggle('At me', b('atPlayer'), (v) => put('atPlayer', v)),
          buttons(button('Play it', () => run('gesture', { who: n('who'), gesture: s('gesture'), secs: n('secs'), atPlayer: b('atPlayer') })),
            button('Bump', () => run('bump', { who: n('who'), speed: n('bumpSpeed') }), { title: 'As if you had walked into them' })),
          slider('Bump speed (m/s)', n('bumpSpeed'), [0, 5, 0.1], (v) => put('bumpSpeed', v)),
          slider('Walking pace (m/s)', n('strollSpeed'), [0, 5, 0.1], (v) => put('strollSpeed', v)),
          buttons(button('Walk across', () => run('stroll', { who: n('who'), speed: n('strollSpeed') })), button('My rage (Q)', () => run('playerRage'))),
        ], { open: true }),
        section('A car passing close', [
          select('Car', s('nmModel'), MODELS, (v) => put('nmModel', v)),
          slider('Speed (km/h)', n('nmKmh'), [5, 120, 1], (v) => put('nmKmh', v)),
          slider('Off their side (m)', n('nmGap'), [0.1, 3, 0.05], (v) => put('nmGap', v)),
          buttons(button('Pass them', () => run('nearMiss', { who: n('who'), model: s('nmModel'), kmh: n('nmKmh'), gap: n('nmGap') }))),
        ], { open: true }),
        clear,
      ];
    }
  }
}

// ---- each subject's read-out
function readout(subject: Subject, pg: GamePlayground, view: PgView, condOf: number): Items {
  const s = pg.status;
  if (!s) return [note('Waiting for the game...', { inline: true })];
  const last = pg.last;
  const log = s.log.filter((e) => subject.events.includes(e.name));
  const person = (p: PgPerson) => row(p.player ? 'You' : `Person ${p.slot}`,
    `${MODES[p.mode] ?? p.mode}${p.mode > 0 && p.mode < 7 ? ` ${p.secs.toFixed(1)} s` : ''} · hips ${p.hips.toFixed(2)} m · ${p.speed.toFixed(1)} m/s${p.gesture ? ` · ${p.gesture}` : ''}`, { key: `p${p.slot}` });
  const out: Items = [
    last && row('Scene', `${last.ok ? '' : 'not set up: '}${last.note}`),
    row('Game time', `${s.time.toFixed(1)} s${s.paused ? ', held' : s.scale < 1 ? `, at ${s.scale}` : ''}`),
  ];
  switch (subject.id) {
    case 'camera':
    case 'drive': {
      const d = s.drive;
      if (!d) { out.push(note('Not at the wheel: Get in, or start at one of the places.', { inline: true })); break; }
      const st = d.stop;
      out.push(
        row('Speed', `${(d.speed * KMH).toFixed(0)} km/h`),
        row('Top speed', `${(d.top * KMH).toFixed(0)} km/h`),
        row('0 to 100 km/h', Number.isFinite(d.zeroTo100) ? `${d.zeroTo100.toFixed(2)} s` : 'from a standstill, flat out'),
        row('Last stop', st ? `from ${(st.from * KMH).toFixed(0)} km/h in ${st.dist.toFixed(1)} m, ${st.secs.toFixed(2)} s (${(st.from / Math.max(0.01, st.secs) / 9.81).toFixed(2)} g)` : 'brake to a standstill'),
      );
      const me = s.people.find((p) => p.player);
      if (me) out.push(row('Where', view.where(me.x, me.z)));
      break;
    }
    case 'foot': {
      const me = s.people.find((p) => p.player);
      if (!me) { out.push(note('No player: start at one of the places.', { inline: true })); break; }
      out.push(person(me), row('Where', view.where(me.x, me.z)), row('Hips over the ground', `${me.hips.toFixed(2)} m`));
      break;
    }
    case 'moves': {
      const me = s.people.find((p) => p.player), d = me?.doing;
      if (!me || !d) { out.push(note('No player yet.', { inline: true })); break; }
      const clip = d.state >= 1 && d.state <= 9 && d.state !== 8 ? KIT[d.clip]?.[1] : '';
      const f = d.found;
      out.push(
        row('Doing', `${DOING[d.state] ?? d.state}${clip ? `: ${clip}` : ''}${d.state === 5 || d.state === 6 ? `, ${d.frame.toFixed(1)} m up` : d.state === 9 || d.state === 1 ? `, frame ${Math.round(d.frame)}` : ''}`),
        row('Speed', `${me.speed.toFixed(1)} m/s`),
        row('Last found ahead', f[0] < 0 ? 'nothing' : `${f[1].toFixed(2)} m high, ${f[0].toFixed(2)} m off, ${f[2] > 50 ? 'deep' : `${f[2].toFixed(2)} m deep`}`),
        row('Where', view.where(me.x, me.z)),
        row('Hips over the ground', `${me.hips.toFixed(2)} m`),
      );
      const rest = s.people.filter((p) => !p.player);
      if (rest.length) out.push(sub('People', rest.map((p) => row(STYLES[p.doing?.style ?? 0].label, `${p.speed.toFixed(2)} m/s`, { key: `p${p.slot}` }))));
      break;
    }
    case 'stamina': {
      const me = s.people.find((p) => p.player), m = s.stamina;
      if (!me || !m) { out.push(note('No player: start at one of the places.', { inline: true })); break; }
      const pct = (v: number) => `${Math.round(v * 100)} %`;
      const PACES = ['walking', 'jogging', 'running'], CAN = ['a walk only', 'a jog, not a run', 'a run'];
      out.push(
        row('Pace', `${me.speed < 0.2 ? 'standing' : PACES[m.pace] ?? m.pace} · ${me.speed.toFixed(1)} m/s`),
        row('Has it in him for', CAN[m.can] ?? String(m.can)),
        row('Energy', meter(m.energy, pct(m.energy), 'energy', 1 - m.tired)),
        row('A walk gives back up to', pct(1 - m.tired)),
        row('Deep tiredness', meter(m.tired, pct(m.tired), 'tired')),
        row('Sweat on his skin', meter(m.sweat, pct(m.sweat), 'sweat')),
        row('His top\'s wetness', meter(m.wet, pct(m.wet), 'wet')),
        row('Since set', `jogged ${m.jogged.toFixed(0)} m, ran ${m.ran.toFixed(0)} m`),
        row('Where', view.where(me.x, me.z)),
      );
      break;
    }
    case 'cloth': {
      const me = s.people.find((p) => p.player);
      if (!me) { out.push(note('No player yet.', { inline: true })); break; }
      // (the wind he feels, in his own frame: z ahead of him, x to his left; it comes from the other way)
      const w = heroWindUniform.value, felt = Math.hypot(w.x, w.z), a = (Math.atan2(-w.x, -w.z) * 180) / Math.PI;
      const from = felt < 0.2 ? 'none' : Math.abs(a) < 30 ? 'his front' : Math.abs(a) > 150 ? 'his back' : a > 0 ? (a < 60 ? 'his front left' : a > 120 ? 'his back left' : 'his left') : (a > -60 ? 'his front right' : a < -120 ? 'his back right' : 'his right');
      const over = Math.hypot(heroWorldWind.x, heroWorldWind.y);
      out.push(
        row('His speed', `${me.speed.toFixed(1)} m/s`),
        row('Wind over the ground', `${over.toFixed(1)} m/s`),
        row('Wind he feels', `${felt.toFixed(1)} m/s${felt < 0.2 ? '' : `, from ${from}`}`),
        row('Hem moves about', `${(Math.min(felt, 14) * (0.12 + 0.32 * heroClothTune.value.y) * heroClothTune.value.x * 10).toFixed(0)} mm out, ${(Math.min(felt, 14) * 2.4 * heroClothTune.value.z).toFixed(0)} mm down the wind at the most`),
        row('Where', view.where(me.x, me.z)),
      );
      break;
    }
    case 'ragdoll':
    case 'rage':
      out.push(sub('People', s.people.filter((p) => subject.id === 'rage' || !p.player).map(person)));
      break;
    case 'crash':
      out.push(sub('Vehicles', s.vehicles.map((v) => row(`${v.player ? 'Yours' : v.bike ? `Okada ${v.slot}` : `Car ${v.slot}`}`,
        `${(Math.abs(v.speed) * KMH).toFixed(0)} km/h${v.upset ? ' · over' : ''}`, { key: `v${v.slot}` }))));
      out.push(record(pg, view, conditionOf(pg, condOf)));
      out.push(sub('People', s.people.filter((p) => !p.player).map(person)));
      break;
  }
  if (subject.events.length) out.push(sub('What happened', log.length ? log.slice(-10).reverse().map((e, k) => row(`${e.t.toFixed(2)} s`, line(e.name, e.a), { key: `e${k}` })) : [note('Nothing yet.', { inline: true })]));
  return out;
}

// ---- a vehicle's condition (docs/game/vehicle-life.md): what may be done to it, and its record's numbers as they are
const WHEELS = ['front left', 'front right', 'rear left', 'rear right'];
/** the vehicle the Condition part is about: the one picked while it is there, else yours, else the last made */
function conditionOf(pg: GamePlayground, want: number): number {
  const all = pg.status?.vehicles ?? [];
  // (the one picked, else the player's, else the last car put down: a bicycle has no engine, no tank and no lids)
  return (all.find((v) => v.slot === want) ?? all.find((v) => v.player) ?? all.findLast((v) => !v.bike) ?? all[all.length - 1])?.slot ?? -1;
}
function condition(pg: GamePlayground, st: Settings, put: (k: string, v: number | string | boolean) => void): Items[number] {
  const all = pg.status?.vehicles ?? [], slot = conditionOf(pg, Number(st.condOf)), wheel = Number(st.condWheel);
  if (slot < 0) return section('Condition', [note('No vehicle yet: run a crash, or take one.', { inline: true }), buttons(button('A car here', () => pg.scene('drive', { model: String(st.model) })))], { open: true });
  const do_ = (what: Parameters<GamePlayground['service']>[1], a?: number, b?: number) => () => pg.service(slot, what, a, b);
  return section('Condition', [
    select('Vehicle', String(slot), all.map((v) => ({ value: String(v.slot), label: v.player ? `Yours (${v.slot})` : `${v.bike ? 'Two wheels' : 'Car'} ${v.slot}` })), (v) => put('condOf', Number(v))),
    slider('Hurt it by', Number(st.condHurt), [0.05, 1, 0.05], (v) => put('condHurt', v), { hint: 'Off its engine and its body. Steam comes below 0.55, smoke below 0.35, fire below 0.12.' }),
    select('Wheel', String(wheel), WHEELS.map((label, k) => ({ value: String(k), label })), (v) => put('condWheel', Number(v))),
    buttons(button('Hurt', do_('hurt', Number(st.condHurt))), button('Burst a tyre', do_('wheel', wheel, 1)), button('Bend it', do_('wheel', wheel, 2)), button('Take the wheel', do_('wheel', wheel, 3))),
    buttons(button('Set on fire', do_('fire'), { title: 'With its own fuse: 8 to 20 s' }), button('Blow up', do_('blow')), button('Alarm', do_('alarm')), button('Key', do_('lock'), { title: 'Its owner\'s key: a ringing alarm stops' })),
    buttons(button('Bonnet off', do_('lid', 0)), button('Boot off', do_('lid', 1)), button('Dirty', do_('dirt', 0.8, 0.4)), button('Old', do_('age', 0.95), { title: 'Aged 0.95: rust and fumes' })),
    buttons(button('Repair', do_('repair')), button('New tyres', do_('tyres')), button('Refuel', do_('fuel', 400)), button('Wash', do_('wash'))),
    slider('Gap in the row (m)', Number(st.rowGap), [0.4, 8, 0.1], (v) => put('rowGap', v)),
    buttons(button('A car here', () => pg.scene('drive', { model: String(st.model) }), { title: 'The model picked above, you at its wheel' }), button('Four more beside it', () => pg.row(slot, 4, Number(st.rowGap))), button('Five in a row, blown up', () => { pg.row(slot, 4, Number(st.rowGap)); setTimeout(do_('blow'), 900); }, { title: 'Four more of it stood beside it, and it blown up: the others catch fire and go one after another' })),
  ], { open: true });
}
/** its record (src/game/shared.ts HL), as it is now */
function record(pg: GamePlayground, view: PgView, slot: number): Items[number] {
  const h = view.condition(slot);
  if (!h) return null;
  const level = (label: string, k: number, tone: string) => row(label, meter(h[k], h[k].toFixed(2), tone), { key: `h${k}` });
  const wheels = WHEELS.map((w, i) => { const b = (h[HL.wheels] >> (i * 3)) & 7; return b ? `${w} ${b & WHEEL.gone ? 'off' : [b & WHEEL.flat && 'flat', b & WHEEL.bent && 'bent'].filter(Boolean).join(' and ')}` : ''; }).filter(Boolean);
  const fire = h[HL.fire] > 0 || h[HL.fuse] >= 0;
  return sub(`Condition of ${slot}`, [
    level('Engine', HL.engine, 'energy'), level('Body', HL.body, 'energy'),
    row('Fuel', meter(h[HL.fuel], `${(h[HL.fuel] * h[HL.tank]).toFixed(1)} of ${h[HL.tank].toFixed(0)} l`, 'energy')),
    level('Smoke', HL.smoke, 'tired'),
    row('Fire', meter(h[HL.fire], fire ? `${h[HL.fire].toFixed(2)}${h[HL.fuse] >= 0 ? `, ${h[HL.fuse].toFixed(1)} s left` : ''}` : 'none', 'tired')),
    level('Burnt', HL.burnt, 'tired'),
    row('Wheels', wheels.join(', ') || 'whole'), row('Lean of each', [0, 1, 2, 3].map((i) => h[HL.bend + i].toFixed(2)).join(' ')),
    row('Lids off', [h[HL.off] & 1 && 'bonnet', h[HL.off] & 2 && 'boot'].filter(Boolean).join(' and ') || 'none'),
    level('Metal on the road', HL.grind, 'tired'), row('Alarm', h[HL.alarm] > 0 ? `${h[HL.alarm].toFixed(0)} s yet` : 'quiet'),
    level('Dirt', HL.dirt, 'wet'), level('Mud', HL.mud, 'wet'), level('Age', HL.age, 'tired'), level('Rust', HL.rust, 'tired'), level('Fumes', HL.fumes, 'tired'),
    row('Driven', `${h[HL.km].toFixed(2)} km`),
  ]);
}

/** a level 0 .. 1 as a bar with its number beside it; `mark`: a tick on it (the most the energy can come back to) */
function meter(v: number, text: string, tone: string, mark?: number) {
  return (
    <span className="pg-meter">
      <span className={`pg-bar ${tone}`}>
        <i style={{ width: `${Math.round(Math.min(1, Math.max(0, v)) * 100)}%` }} />
        {mark !== undefined && mark < 0.995 && <u style={{ left: `${Math.round(mark * 100)}%` }} />}
      </span>
      <b>{text}</b>
    </span>
  );
}

/** an event as a line (src/workers/game.worker.ts EV_NAMES, wasm/accra-phys lib.rs EV_*) */
function line(name: string, a: number[]): string {
  switch (name) {
    case 'vehicleHit': return `vehicle ${a[0]} hit ${['the world', 'a vehicle', 'a person', 'something loose'][a[2]] ?? a[2]}, jolt ${a[6].toFixed(1)} m/s`;
    case 'personDown': return `person ${a[0]} down${a[1] >= 0 ? `, by vehicle ${a[1]}` : ''}`;
    case 'personUp': return `person ${a[0]} up`;
    case 'nearMiss': return `near miss: person ${a[0]}, ${(a[2] * KMH).toFixed(0)} km/h, ${a[6].toFixed(2)} m off`;
    case 'personBumped': return `person ${a[0]} bumped at ${a[2].toFixed(1)} m/s`;
    case 'vehicleEntered': return `in vehicle ${a[0]}`;
    case 'vehicleLeft': return `out of vehicle ${a[0]}`;
    case 'vehicleBlewUp': return `vehicle ${a[0]} blew up, ${a[5].toFixed(1)} of a tank${a[6] ? `, ${a[6]} after the first` : ''}`;
    case 'wheelHurt': return `vehicle ${a[0]}: its ${WHEELS[a[1]] ?? a[1]} wheel ${['', 'flat', 'bent', 'off'][a[2]] ?? a[2]}`;
    case 'lidOff': return `vehicle ${a[0]}: its ${a[1] ? 'boot' : 'bonnet'} torn off`;
    case 'alarm': return `${a[0] < 0 ? 'a street car' : `vehicle ${a[0]}`}: its alarm goes, ${a[5] ? 'a siren' : 'the horn'}, ${a[4].toFixed(0)} s`;
    case 'vehicleOnFire': return `vehicle ${a[0]} caught fire`;
    case 'propBroken': return `something knocked loose (${a[0]})`;
    default: return `${name} ${a.slice(0, 3).join(' ')}`;
  }
}

// ---- the subject's numbers
function numbers(subject: Subject, pg: GamePlayground, setPaste: (s: string) => void): Items {
  const info = pg.info;
  if (!info) return [note('Asking the physics for its numbers...', { inline: true })];
  const groups = tunesOf(subject, info.defs);
  const all = groups.flatMap((g) => g.ks);
  const changed = all.filter((k) => isChanged(info.defs[k], info.values[k])).length;
  return [
    note(`${all.length} numbers act on ${subject.title.toLowerCase()}; ${changed} changed from the game's (kept in this browser for next time). Each takes effect at once; those marked "next" apply to what is spawned (or knocked down) after.`, { inline: true }),
    buttons(
      button('All back to the game\'s', () => { for (const k of all) pg.set(k, info.defs[k].def); }),
      button('Copy changed', () => { void navigator.clipboard?.writeText(JSON.stringify(changedValues(pg, subject), null, 1)); }),
      button('Paste', () => setPaste('')),
    ),
    ...groups.map((g, gi) => {
      const n = g.ks.filter((k) => isChanged(info.defs[k], info.values[k])).length;
      return group(`${g.title}${n ? ` (${n} changed)` : ''}`, [
        ...g.ks.map((k) => {
          const d = info.defs[k], v = info.values[k], mark = isChanged(d, v) ? ' •' : '';
          const hint = `${d.doc}${d.spawn ? ' (Next: for what is spawned after.)' : ''} The game's: ${d.def}${d.unit ? ` ${d.unit}` : ''}.`;
          if (d.switch) return toggle(`${d.label}${mark}`, v >= 0.5, (on) => pg.set(k, on ? 1 : 0), { hint, key: d.key });
          return slider(`${d.label}${d.unit ? ` (${d.unit})` : ''}${d.spawn ? ' next' : ''}${mark}`, v, [d.min, d.max, d.step], (x) => pg.set(k, x), { hint, key: d.key });
        }),
        n > 0 && buttons(button('Back to the game\'s', () => { for (const k of g.ks) pg.set(k, info.defs[k].def); })),
      ], { tone: 'plain', open: gi === 0 });
    }),
    custom('pg-foot', () => <p className="hint pg-foot">Ranges and what each does: wasm/accra-phys/src/tune.rs.</p>),
  ];
}

/** the subject's changed tunables by key */
function changedValues(pg: GamePlayground, subject: Subject): Record<string, number> {
  const out: Record<string, number> = {}, info = pg.info;
  if (!info) return out;
  for (const g of tunesOf(subject, info.defs)) for (const k of g.ks) if (isChanged(info.defs[k], info.values[k])) out[info.defs[k].key] = info.values[k];
  return out;
}

/** values as {key: value} set (only the subject's: a paste from another page leaves the rest alone); unknown keys and
 *  what is not a number left out */
function applyValues(pg: GamePlayground, subject: Subject, text: string): void {
  const info = pg.info;
  if (!info) return;
  let o: unknown;
  try { o = JSON.parse(text); } catch { return; }
  if (!o || typeof o !== 'object') return;
  const mine = new Set(subject.tunes.flatMap((g) => g.keys));
  for (const [key, v] of Object.entries(o as Record<string, unknown>)) {
    const k = info.defs.findIndex((d) => d.key === key);
    if (k >= 0 && mine.has(key) && typeof v === 'number' && Number.isFinite(v)) pg.set(k, v);
  }
}
