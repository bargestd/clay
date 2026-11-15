// A gate's Properties, the city's or a placed one (its module: src/editor/modules/gates.tsx): its look (Kobina, 6 Nov 2026,
// fifteen of Accra's gates: body, top, crest, one leaf or two, a door in a leaf or beside the gate, hinged or sliding;
// src/render/kit/gateLook.ts), size, colourway, paint and trim, piers, facing, and what happens to the gap a city gate
// leaves.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { setData, setDataStep } from '../ui/props';
import { button, color, group, note, section, select, slider, sub, toggle, type Items } from '../ui/panel/items';
import { GATE_BODIES, GATE_COLOURWAYS, GATE_CRESTS, GATE_DOORS, GATE_TOPS, besideSide, packLook, unpackLook, type GateLook } from '../../render/kit/gateLook';
import { gateBack, gateEdited, isPlacedGate } from '../modules/gates';

const opts = (l: readonly string[]) => l.map((s, i) => ({ value: String(i), label: s }));
const BODIES = opts(GATE_BODIES), TOPS = opts(GATE_TOPS), CRESTS = opts(GATE_CRESTS), DOORS = opts(GATE_DOORS);
const hex = (v: number) => `#${v.toString(16).padStart(6, '0')}`;
const WAYS = GATE_COLOURWAYS.map((c) => ({ value: c.name, label: c.name }));

export function gatesPanel(e: EntityBase): Items {
  const d = e.data, placed = isPlacedGate(e), l = unpackLook(Number(d.look));
  const hd = ((((-e.rotation[1] * 180) / Math.PI) % 360) + 360) % 360;
  const turn = (v: number) => useEditor.getState().updateEntity(e.id, { rotation: [0, (-v * Math.PI) / 180, 0] });
  const look = (part: Partial<GateLook>, label: string) => setDataStep(e.id, 'look', packLook({ ...l, ...part }), label);
  const paint = String(d.colour || '#4a3027'), trim = String(d.trim || paint);
  const way = GATE_COLOURWAYS.find((c) => hex(c.paint) === paint.toLowerCase() && hex(c.trim) === trim.toLowerCase())?.name ?? '';
  const single = l.single || l.slide;
  return [group(e.name, [
    section(placed ? 'Placed gate' : 'Gate', [
      sub('Look', [
        select('Body', String(l.body), BODIES, (v) => look({ body: Number(v) }, 'Gate body')),
        select('Top', String(l.top), TOPS, (v) => look({ top: Number(v) }, 'Gate top')),
        select('Crest', String(l.crest), CRESTS, (v) => look({ crest: Number(v) }, 'Gate crest')),
        !l.slide && select('Leaves', single ? '1' : '0', [{ value: '0', label: 'Two (a double gate)' }, { value: '1', label: 'One' }], (v) => look({ single: v === '1' }, 'Gate leaves')),
        select('Opening', l.slide ? '1' : '0', [{ value: '0', label: 'Hinged' }, { value: '1', label: 'Sliding' }], (v) => look({ slide: v === '1' }, 'Gate opening')),
        select('Door for people', String(l.door), DOORS, (v) => look({ door: Number(v) }, 'Gate door')),
        besideSide(l.door) !== 0 && note('The door beside stands past a third pier: the opening in the wall is 1.4 m longer on that side.', { tone: 'tip' }),
        l.slide && note('A sliding gate runs on a track behind the wall, one leaf across the opening.'),
      ].filter(Boolean) as Items),
      sub('Size', [
        slider('Width (m)', Number(d.w), [0.9, 8, 0.05], (v) => setData(e.id, 'w', v), { history: 'Gate width' }),
        slider('Height (m)', Number(d.h), [1.2, 3.4, 0.05], (v) => setData(e.id, 'h', v), { history: 'Gate height' }),
        note('The width is the opening between the piers\' middles; plates, ribs and points are counted to fit it.'),
      ]),
      sub('Colours', [
        select('Colourway', way, [{ value: '', label: way ? 'Its own' : 'Its own colours' }, ...WAYS], (v) => {
          const c = GATE_COLOURWAYS.find((x) => x.name === v);
          if (!c) return;
          useEditor.getState().pushHistory('Gate colourway');
          setData(e.id, 'colour', hex(c.paint)); setData(e.id, 'trim', hex(c.trim));
        }),
        color('Paint', paint, (v) => setDataStep(e.id, 'colour', v, 'Gate paint')),
        color('Trim', trim, (v) => setDataStep(e.id, 'trim', v, 'Gate trim')),
        note('The trim is the second colour: frames and rails on the container gates, diamonds, rings and scrolls, pull handles.'),
      ]),
      placed && toggle('Piers', d.piers !== false, (v) => setDataStep(e.id, 'piers', v, 'Gate piers')),
      d.piers !== false && toggle('Lamps on the piers', !!d.lamps, (v) => setDataStep(e.id, 'lamps', v, 'Gate lamps')),
      slider('Facing (° from north)', +hd.toFixed(0), [0, 359, 1], turn, { history: 'Turn' }),
      button('Turn round', () => { useEditor.getState().pushHistory('Turn gate round'); turn((hd + 180) % 360); }),
      note('It faces out of its compound, the way its lock and handles show. Where it stands it cuts its opening in the wall.', { tone: 'tip' }),
    ].filter(Boolean) as Items),
    !placed && section('Its gap', [
      toggle('Wall up the gap when it is taken out or moved', d.fill !== false, (v) => setDataStep(e.id, 'fill', v, 'Gate gap')),
      note('The plots stage cut a gap in the wall for it; a gate mapped in OpenStreetMap stands in the wall nearest it.'),
      gateEdited(e) && button('Back as the city has it', () => gateBack(e)),
    ].filter(Boolean) as Items),
    host().q.gates > 0 ? null : note('This quality draws the walls\' flat gates; the gate models are on High and Ultra.'),
  ].filter(Boolean) as Items, { tone: 'selection', key: 'gate' })];
}
