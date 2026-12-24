// The settings of what is laid on the beach along a line, and of what is pressed into it, as items (src/editor/ui/panel):
// a wrack line's, a track's, a print shape's, and the beach's own weed and shells. The editor's Properties
// (panels/shoreLines.tsx) and the shore playground (src/playground/shore.tsx) show the same ones. A change with words is an
// undo step of its own; one without is part of a field's move, whose step is the field's (`history`).
import { TRACK_MAKERS, type BeachRec, type TrackRec, type TrackWho, type WrackRec } from '../../shore/lines';
import { PRINT_SHAPES, type PrintShapeRec } from '../../shore/prints';
import { SPLASH_RANGE, type SplashPointRec } from '../../shore/splash';
import { button, buttons, check, note, row, section, select, slider, text, type Items } from '../ui/panel/items';

type Change<T> = (f: (r: T) => void, what?: string) => void;
const pct = (v: number) => Math.round(v * 100);

export function wrackSettings(w: WrackRec, change: Change<WrackRec>): Items {
  const num = (label: string, f: 'width' | 'weed' | 'shells' | 'litter' | 'broken', range: [number, number, number], scale: number, suffix: string, hint: string) =>
    slider(label, +(w[f] * scale).toFixed(2), range, (v) => change((q) => { q[f] = v / scale; }), { suffix, hint, history: `Wrack line's ${label.toLowerCase()}` });
  return [section('Wrack line', [
    num('Width', 'width', [0.3, 8, 0.1], 1, ' m', 'From edge to edge: it thins out to both'),
    num('Weed', 'weed', [0, 100, 5], 100, '%', 'Dried weed, twigs and seeds'),
    num('Shells', 'shells', [0, 100, 5], 100, '%', 'Drifts of shells in it'),
    num('Rubbish', 'litter', [0, 6, 0.25], 1, ' pieces/m', 'Water sachets, wrappers, bottles, caps, foam, cans, husks and sticks'),
    num('Broken up', 'broken', [0, 100, 5], 100, '%', 'How much of it is gone, for metres at a time'),
    check('Damp: its own', w.damp !== null, (v) => change((q) => { q.damp = v ? 0.5 : null; }, 'Wrack line\'s dampness'), { hint: 'Off: as damp as the beach is there' }),
    w.damp !== null && slider('Dampness', pct(w.damp), [0, 100, 5], (v) => change((q) => { q.damp = v / 100; }), { suffix: '%', history: 'Wrack line\'s dampness' }),
  ])];
}

export function trackSettings(t: TrackRec, shapes: readonly PrintShapeRec[], change: Change<TrackRec>, editShape: (id: string) => void): Items {
  const num = (label: string, f: 'size' | 'count' | 'spread' | 'worn' | 'weight', range: [number, number, number], scale: number, suffix: string, hint: string) =>
    slider(label, +(t[f] * scale).toFixed(2), range, (v) => change((q) => { q[f] = v / scale; }), { suffix, hint, history: `Track's ${label.toLowerCase()}` });
  const gone = t.shape !== null && !shapes.some((s) => s.id === t.shape);
  return [section('Track', [
    select('Whose', t.who, TRACK_MAKERS.map(([value, label]) => ({ value, label })), (v) => change((q) => { q.who = v as TrackWho; }, 'Whose track')),
    select('Print shape', gone ? 'gone' : t.shape ?? '', [{ value: '', label: 'Their own' }, ...(gone ? [{ value: 'gone', label: 'Deleted: a plain dent' }] : []), ...shapes.map((s) => ({ value: s.id, label: s.name }))],
      (v) => change((q) => { q.shape = v === '' || v === 'gone' ? null : v; }, 'Track\'s print shape')),
    t.shape !== null && !gone && button('Edit this shape', () => editShape(t.shape!), { title: 'How deep, how long and how wide it is pressed: every track and foot that leaves it changes' }),
    num('How old', 'worn', [0, 95, 5], 100, '%', '0% just made, 95% as good as filled in'),
    num('How many', 'count', [1, 20, 1], 1, '', 'Side by side, some of them the other way'),
    t.count > 1 && num('How wide apart', 'spread', [0, 12, 0.25], 1, ' m', 'The width all of them take up'),
    num('Size', 'size', [50, 200, 5], 100, '%', 'Of the feet, hooves or tyres, and the step with them'),
    num('How hard they trod', 'weight', [20, 300, 10], 100, '%', '100%: as they weigh. How deep they go in is the sand\'s softness too'),
    button('Another way of walking it', () => change((q) => { q.seed = (q.seed + 1) % 10000; }, 'Track walked again'), { title: 'The same track with its steps falling elsewhere' }),
    note('It stays as it is. Where the wash takes it, it comes back in about ten minutes, as if walked again.', { inline: true }),
  ])];
}

export function printShapeSettings(s: PrintShapeRec, used: number, change: Change<PrintShapeRec>, act: { copy(): void; remove(): void; reset(): void }): Items {
  const made = PRINT_SHAPES.some((x) => x.id === s.id);
  const num = (label: string, f: 'length' | 'width' | 'depth' | 'rim', most: number, hint: string) =>
    slider(label, pct(s[f]), [f === 'depth' || f === 'rim' ? 0 : 30, most, 5], (v) => change((q) => { q[f] = v / 100; }), { suffix: '%', hint, history: `Print shape's ${label.toLowerCase()}` });
  return [
    text('Name', s.name, (v) => change((q) => { q.name = v; }), { history: 'Rename print shape' }),
    select('Outline', String(s.pic), PRINT_SHAPES.map((x) => ({ value: String(x.pic), label: x.name })), (v) => change((q) => { q.pic = Number(v); }, 'Print shape\'s outline')),
    num('Length', 'length', 300, 'Of the foot, hoof or paw that leaves it'),
    num('Width', 'width', 300, 'Of the foot, hoof, paw or tyre that leaves it'),
    num('Depth', 'depth', 300, 'How deep it goes in, of what the sand lets it'),
    num('Rim', 'rim', 300, 'How much sand it pushes up round itself'),
    row('Used by', `${used} ${used === 1 ? 'track' : 'tracks'}${made ? ', and whoever leaves it as they walk' : ''}`),
    buttons(button('Copy', act.copy, { title: 'A new shape, starting as this one, for a track to leave' }),
      made ? button('As it was made', act.reset) : button('Delete', act.remove, { title: 'Its tracks leave a plain dent' })),
  ];
}

export function splashSettings(r: SplashPointRec, change: Change<SplashPointRec>): Items {
  const num = (label: string, f: 'high' | 'every' | 'lift', step: number, suffix: string, hint: string) =>
    slider(label, r[f], [SPLASH_RANGE[f][0], SPLASH_RANGE[f][1], step], (v) => change((q) => { q[f] = v; }), { suffix, hint, history: `Splash point's ${label.toLowerCase()}` });
  return [section('Splash', [
    num('How high', 'high', 0.1, ' m', 'The highest its water goes; it spreads and thickens with it'),
    num(r.surf ? 'At least' : 'Every', 'every', 0.5, ' s', r.surf ? 'No sooner than this after the last one' : 'From one to the next, on the average'),
    check('With the surf', r.surf, (v) => change((q) => { q.surf = v; }, 'Splash point with the surf'), { hint: 'Goes when a wave runs up to it; off: on its own time' }),
    num('Off the ground', 'lift', 0.1, ' m', 'Over the ground or the sea\'s mean level: the top of a rock or a wall'),
  ])];
}

/** what the beach has of its own, where nothing is drawn */
export const beachSettings = (b: BeachRec, change: Change<BeachRec>): Items => [
  slider('The tide\'s own weed', pct(b.weed), [0, 150, 5], (v) => change((q) => { q.weed = v / 100; }), { suffix: '%', history: 'The beach\'s own weed', hint: 'The line the last high tide left, a metre and a half above the sea all along: 0% for none, and wrack lines of your own' }),
  slider('Its own shells', pct(b.shells), [0, 150, 5], (v) => change((q) => { q.shells = v / 100; }), { suffix: '%', history: 'The beach\'s own shells' }),
  slider('Ripples under water', pct(b.ripples), [0, 200, 5], (v) => change((q) => { q.ripples = v / 100; }), { suffix: '%', history: 'The ripples under the shallow water', hint: 'What the waves lay in the sand from a hand\'s depth to about a metre and a half; the sea\'s own bed goes on from there' }),
];
