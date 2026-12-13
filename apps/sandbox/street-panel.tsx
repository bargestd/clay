// The street life playground's panel (street-life.ts; Kobina, 7 Dec 2026: "I want to see the playground with
// controls"), down the page's right side as the physics playgrounds' panel is (src/playground/Panel.tsx: the car
// editor's glass, Clay's panel items):
//   Crowd     how many walk, how many pairs stand and talk, their level, their jewellery, the seed (New people)
//   Life      the clock (held, a step, slower or faster), the walkers' steering and how far they keep, the sun's
//             shadows, the faces' idle life
//   Camera    free, or carried with the picked person from behind, in front, either side or at the face
//   Person    the one picked by a click on them: who they are, what they wear, what they do; held to any clip; their
//             face (a preset at an intensity, the talking mouth)
//   Read-out  the frame, the main thread, the workers, draw calls, triangles, the time to make a person
// Nothing of a person is made or changed here: every control goes through street-life.ts to Adam's library.
import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { Users } from 'lucide-react';
import { Panel } from '../../src/editor/ui/panel/Panel';
import { button, buttons, custom, group, note, row, select, slider, toggle, type Items } from '../../src/editor/ui/panel/items';
import { LEVELS, MAX_PAIRS, MAX_WALKERS, PRESET_NAMES, street, type Person, type Settings } from './street-life';
import '@sculptor/styles.css';
// (the editor's own controls' rules: switches, group titles)
import '../../src/editor/editor.css';
import '../../src/editor/ui/carsLibrary.css';
import '../../src/playground/playground.css';

const LEVEL_NAMES: Record<string, string> = {
  ladder: 'By distance (the eight levels)', editor: 'Editor (the window\'s)', close: 'Close (live cloth)', near: 'Near', middle: 'Middle', far: 'Far',
};
const PRESET_LABELS: Record<string, string> = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
const FROM: { value: Settings['from']; label: string }[] = [
  { value: 'behind', label: 'Behind' }, { value: 'front', label: 'In front' }, { value: 'left', label: 'Their left' },
  { value: 'right', label: 'Their right' }, { value: 'face', label: 'The face' },
];
const ms = (v: number) => `${v.toFixed(2)} ms`;

function crowd(): Items {
  const { S, state, people, pairs } = street;
  const walking = people.filter((p) => p.kind === 'walk').length;
  return [
    slider('Walking', S.walkers, [0, MAX_WALKERS, 1], (v) => street.set({ walkers: v }), { hint: 'people walking round the plaza, stepping round whoever is in the way' }),
    slider('Talking pairs', S.pairs, [0, MAX_PAIRS, 1], (v) => street.set({ pairs: v }), { hint: 'two standing together, taking turns to talk' }),
    select('Level', S.level, LEVELS.map((l) => ({ value: l, label: LEVEL_NAMES[l] ?? l })), (v) => street.set({ level: v as Settings['level'] }),
      { hint: 'by distance: each person at one of six levels by how tall they are on the screen, switching as they come and go (src/human/ladder.ts); or one level for everyone. Changing it makes everyone again' }),
    S.level === 'ladder' && select('Preset', S.preset, PRESET_NAMES.map((p) => ({ value: p, label: PRESET_LABELS[p] })), (v) => street.set({ preset: v as Settings['preset'] }),
      { hint: 'the most people at each level (Quality.humanLadder): Low none at the two finest, High one at the finest and six at the next' }),
    S.level === 'ladder' && toggle('Show levels', S.showLevels, (v) => street.set({ showLevels: v }), { hint: 'each person\'s level over their head: L0 the finest (red) to L4 (blue); - in its lower part (slower poses, no jewellery); … while a switch is under way' }),
    toggle('Jewellery', S.jewellery, (v) => street.set({ jewellery: v }), { hint: 'earrings, chains, rings, bracelets from the window\'s Jewellery tab; changing it makes everyone again' }),
    slider('Seed', S.seed, [1, 9999, 1], (v) => street.set({ seed: Math.round(v) }), { hint: 'the same seed makes the same people', scrub: true }),
    buttons(button('New people', () => street.set({ seed: 1 + Math.floor(Math.random() * 9998) }), { title: 'everyone made again from a new seed' })),
    row('There now', `${walking} walking, ${pairs.length} pair${pairs.length === 1 ? '' : 's'} (${people.length} people)`),
    street.busy && note(`Making ${state.making || 'people'}…`, { inline: true }),
    ...state.failed.map((f) => note(`Failed: ${f}`, { inline: true })),
  ];
}

function life(): Items {
  const { S } = street;
  return [
    toggle('Held', S.paused, (v) => street.set({ paused: v }), { hint: 'everyone stops where they are' }),
    S.paused && buttons(button('Step a 60th of a second', () => street.step())),
    slider('Speed', S.speed, [0.1, 2, 0.05], (v) => street.set({ speed: v }), { hint: 'the clock: slower or faster than real time', suffix: '×' }),
    toggle('Walkers steer', S.steer, (v) => street.set({ steer: v }), { hint: 'step aside round whoever is in the way; off, they walk through' }),
    slider('Room kept', S.clear, [0.4, 1.6, 0.05], (v) => street.set({ clear: v }), { hint: 'how far a walker keeps from anyone beside its way', suffix: 'm' }),
    toggle('Sun shadows', S.shadows, (v) => street.set({ shadows: v })),
    toggle('Faces\' idle life', S.faceLife, (v) => street.set({ faceLife: v }), { hint: 'blinks, glances, breath' }),
    slider('Wind', S.wind, [0, 15, 0.5], (v) => street.set({ wind: v }), { suffix: ' m/s', hint: 'the one wind (src/core/wind.ts), through the hair and the live cloth: 0 still air, Accra\'s sea breeze 4.5' }),
    S.wind > 0 && slider('Wind from', S.windFrom, [0, 359, 1], (v) => street.set({ windFrom: v }), { suffix: '°', hint: 'the compass side it blows from: 0 north, 90 east, 215 the south-west sea breeze' }),
  ];
}

function cameraItems(): Items {
  const { S, sel } = street;
  return [
    select('Camera', S.camera, [{ value: 'free', label: 'Free (drag to turn, scroll to zoom)' }, { value: 'follow', label: 'With the picked person' }],
      (v) => street.set({ camera: v as Settings['camera'] })),
    S.camera === 'follow' && select('From', S.from, FROM, (v) => street.set({ from: v as Settings['from'] })),
    S.camera === 'follow' && !sel && note('Click a person to follow them.', { inline: true }),
    buttons(
      S.camera === 'free' && sel && button('Look at the picked person', () => street.goTo(sel)),
      button('The whole plaza', () => street.overview()),
    ),
  ];
}

function personItems(p: Person | null): Items {
  if (!p) return [note('Click a person in the view to pick them.', { inline: true })];
  const kit = street.kit, d = p.h.dna;
  const wear = (d.wardrobe ?? []).map((w) => w.id.split('/').pop()).join(', ') || 'nothing';
  const clips = (kit?.clips.clips ?? []).map((c) => ({ value: c.name, label: c.name }));
  const presets = Object.keys(kit?.topology.expressions.presets ?? {});
  const f = p.h.face;
  return [
    row('Who', `${d.name ?? 'a person'}: ${d.body.sex > 0.5 ? 'a man' : 'a woman'} of ${d.body.age}`),
    row('Hair', String(d.hair.style || 'none')),
    row('Wearing', wear),
    row('Doing', p.held ? `held to ${p.held}` : p.kind === 'walk' ? `walking (${p.gait})` : p.mate ? (p.talking ? 'talking' : 'listening') : 'standing'),
    custom('clip-now', () => <ClipNow p={p} />),
    row('Level', p.h.ladderLevel >= 0 ? `L${p.h.ladderLevel} (body ${p.h.level})` : p.h.level),
    select('Hold to a clip', p.held ?? '', [{ value: '', label: 'none (the street\'s life)' }, ...clips], (v) => street.hold(p, v || null),
      { hint: 'played over and over, the person kept where they are' }),
    p.held && buttons(button('Back to the street', () => street.hold(p, null))),
    select('Expression', f.preset ?? '', [{ value: '', label: 'none (at rest)' }, ...presets.map((x) => ({ value: x, label: x }))],
      (v) => street.face({ preset: v || null })),
    f.preset && slider('Intensity', f.intensity, [0, 1, 0.05], (v) => street.face({ intensity: v })),
    select('Mouth', f.clip, [{ value: 'none', label: 'still' }, { value: 'talk', label: 'talking' }, { value: 'cycle', label: 'the presets in turn' }],
      (v) => street.face({ clip: v }), { hint: 'a stander\'s mouth is the street\'s again at its next clip, unless it is held' }),
    buttons(button('Let go of the pick', () => street.select(null))),
  ];
}

/** the picked person's clip and where in it, kept up with the read-out's few times a second */
function ClipNow({ p }: { p: Person }) {
  useSyncExternalStore(street.subscribeStats, street.statVersion);
  const now = p.h.rig?.anim.state();
  return <div className="kv"><span>Clip now</span><b>{now ? `${now.clip} at ${now.t.toFixed(1)} s` : '…'}</b></div>;
}

/** the read-out: its own re-render, a few times a second, so the rest of the panel is left alone */
function Readout() {
  useSyncExternalStore(street.subscribeStats, street.statVersion);
  const s = street.stats;
  const kv: [string, string][] = [
    ['Frame', `${s.med.toFixed(1)} ms median, ${s.p99.toFixed(1)} ms p99 (${s.fps.toFixed(0)} fps)`],
    ['Main thread', `${ms(s.cpu)} (the rigs ${ms(s.rig)})`],
    ['Workers, a person', `body ${ms(s.body)}, clothes ${ms(s.clothes)}`],
    ...(street.S.level === 'ladder' ? [['Levels', s.levels || '…'] as [string, string]] : []),
    ['Draw calls', String(s.calls)],
    ['Triangles', `${(s.tris / 1000).toFixed(0)}k`],
    ['To make a person', s.spawn ? `${Math.round(s.spawn)} ms (mean of ${street.state.spawnMs.length})` : '…'],
  ];
  return (
    <div>
      {kv.map(([k, v]) => <div key={k} className="kv"><span>{k}</span><b>{v}</b></div>)}
      <p className="pg-foot">The page's own loop, capped at the screen's rate: the frame here is not the uncapped bench.</p>
    </div>
  );
}

function StreetPanel() {
  useSyncExternalStore(street.subscribe, street.version);
  const items: Items = [
    group('Crowd', crowd(), { tone: 'create', open: true }),
    group('Life', life(), { open: true }),
    group('Camera', cameraItems(), { open: true }),
    group('Person', personItems(street.sel), { tone: 'selection', open: true }),
    group('Read-out', [custom('readout', () => <Readout />)], { open: true }),
  ];
  return (
    // (clay: the editor's controls' tokens and type are scoped to it: src/editor/vendor/sculptor/styles.css)
    <aside className="clay pg-panel veh-float" aria-label="Street life playground">
      <div className="veh-float-head pg-head">
        <span className="pg-title"><Users size={14} /> Street life</span>
      </div>
      <div className="veh-float-body">
        <Panel body items={items} />
      </div>
    </aside>
  );
}

createRoot(document.getElementById('pg-panel')!).render(<StreetPanel />);
