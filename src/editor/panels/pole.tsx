// A street light's or traffic light's Properties (its module: src/editor/modules/poles.tsx). A street light: its bracket
// (curved arms or angled straight ones, his two styles), one arm or two, its lamps (sodium orange, or LED white, which
// the angled one has unless told), a solar panel. A traffic light: over the road (a mast, 2 to 4 heads over its lanes)
// or a corner post (1 to 4 heads round it, each facing its own way), and what it joined on the signals.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { setDataStep } from '../ui/props';
import { group, note, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { isPole, recOf } from '../modules/poles';
import { CORNER_FACES } from '../../traffic/placedPoles';

const STYLES = [{ value: 'curved', label: 'Curved arms' }, { value: 'angled', label: 'Angled straight arms' }];
const ARMS = [{ value: '1', label: 'One light' }, { value: '2', label: 'Two lights' }];
const COLOURS = [{ value: 'orange', label: 'Orange (sodium)' }, { value: 'white', label: 'White (LED)' }];
const KINDS = [{ value: 'over', label: 'Over the road (a mast)' }, { value: 'corner', label: 'Road corner (a post)' }];
const FACES = [{ value: '0', label: 'Front' }, { value: '90', label: 'Right' }, { value: '180', label: 'Back' }, { value: '270', label: 'Left' }];

/** turn the light to face `hd` degrees clockwise from north */
function face(e: EntityBase, hd: number): void {
  useEditor.getState().updateEntity(e.id, { rotation: [0, (-hd * Math.PI) / 180, 0] });
}

/** set several of the light's numbers in one history step */
function setMany(e: EntityBase, v: Record<string, unknown>, label: string): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  s.pushHistory(label);
  s.updateEntity(e.id, { data: { ...cur.data, ...v } });
}

export function polePanel(e: EntityBase): Items {
  if (!isPole(e)) return [];
  const r = recOf(e);
  const facing = slider('Facing (° from north)', r.hd, [0, 359, 1], (v) => face(e, v), { history: 'Turn' });
  if (r.kind === 'lamp') {
    const colour = r.colour ?? (r.style === 'angled' ? 'white' : 'orange');
    return [group(e.name, [
      section('Street light', [
        select('Bracket', r.style ?? 'curved', STYLES, (v) => setDataStep(e.id, 'style', v, 'Bracket')),
        select('Lights', String(r.heads ?? 1), ARMS, (v) => setDataStep(e.id, 'heads', Number(v), 'Lights')),
        select('Lamps', colour, COLOURS, (v) => setDataStep(e.id, 'colour', v, 'Lamps'),
          { hint: r.colour ? undefined : `As its bracket has it: ${r.style === 'angled' ? 'white' : 'orange'}.` }),
        toggle('Solar panel', !!r.solar, (v) => setDataStep(e.id, 'solar', v, 'Solar panel')),
        facing,
        note('Its (first) arm reaches the way it faces: over the road. Painted white steel; the lamps light at dusk.', { tone: 'tip' }),
        host().q.streetPoles > 0 ? null : note('This quality draws the low-detail lamps; the new models are on High and Ultra.'),
      ].filter(Boolean) as Items),
    ], { tone: 'selection', key: 'pole' })];
  }
  const corner = r.signal === 'corner', n = r.sets ?? (corner ? 2 : 3);
  const heads = Array.from({ length: n }, (_, k) => k);
  return [group(e.name, [
    section('Traffic light', [
      select('Kind', corner ? 'corner' : 'over', KINDS, (v) => setMany(e, { signal: v, sets: v === 'corner' ? Math.min(n, 4) : Math.max(2, n) }, 'Kind')),
      select('Heads', String(n), (corner ? [1, 2, 3, 4] : [2, 3, 4]).map((k) => ({ value: String(k), label: String(k) })),
        (v) => setDataStep(e.id, 'sets', Number(v), 'Heads')),
      facing,
      ...(corner ? heads.slice(1).map((k) => select(`Head ${k + 1} faces`, String(r.faces?.[k] ?? CORNER_FACES[k]), FACES, (v) => {
        const f = heads.map((j) => r.faces?.[j] ?? CORNER_FACES[j]);
        f[k] = Number(v);
        setDataStep(e.id, 'faces', f, 'Head facing');
      })) : []),
      note(corner ? 'Its first head faces the way it faces; the others turn with it.' : 'Its heads face the traffic, and its arm reaches over that traffic\'s lanes (to the right of the way it faces).', { tone: 'tip' }),
    ]),
    section('Signals', [
      note(host().poles.describe(r.id)),
      note('Each head shows the approach whose traffic comes towards it. Placed where the city has no signals, it signals the junction (or, away from one, a crossing) and the vehicles stop for it.'),
    ]),
  ], { tone: 'selection', key: 'pole' })];
}
