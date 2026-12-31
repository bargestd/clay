// A piece of the city's street furniture, one of its traffic lights or junction boards (its module:
// src/editor/modules/furniture.tsx): its facing, a street light's look as a placed one's, and back as the city has it.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { button, group, note, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { furnBack, furnEdited, headNote, srcOf } from '../modules/furniture';
import { PROP } from '../../render/props';
import { ADS, adLayer } from '../../render/ads/catalogue';
import type { FurnEdit } from '../../data/worldEdits';

type Sign = NonNullable<FurnEdit['sign']>;
/** the pictures a street light's sign takes: the banners first, then the posters and the rest */
const SIGN_PICS = [...ADS.filter((a) => a.kind === 'banner'), ...ADS.filter((a) => a.kind !== 'banner')].map((a) => ({ value: a.id, label: a.name }));

/** a street light's sign set, changed or taken off (Kobina, 16 Dec 2026: "make our streetlight posts support an optional
 *  signage") */
function setSign(e: EntityBase, v: Sign | null, label: string): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  s.pushHistory(label);
  s.updateEntity(e.id, { data: { ...cur.data, sign: v } });
}

/** the sign's section: on or off, its picture, its size, and the board fitted to the picture or the other way */
function signItems(e: EntityBase): Items {
  const sg = e.data.sign as Sign | null;
  const on = toggle('Sign', !!sg, (v) => setSign(e, v ? { ad: 'asstv', w: 0.75, h: 1.33 } : null, v ? 'Add sign' : 'Remove sign'));
  if (!sg) return [on];
  const w = sg.w ?? 0.75, h = sg.h ?? 1.33, a = ADS[adLayer(sg.ad)]?.aspect ?? w / h;
  return [
    on,
    select('Picture', sg.ad, SIGN_PICS, (v) => setSign(e, { ...sg, ad: v }, 'Sign picture')),
    slider('Width (m)', +w.toFixed(2), [0.3, 2.5, 0.05], (v) => setSign(e, { ...sg, w: v }, 'Sign width')),
    slider('Height (m)', +h.toFixed(2), [0.3, 2.5, 0.05], (v) => setSign(e, { ...sg, h: v }, 'Sign height')),
    button('Fit board to picture', () => setSign(e, { ...sg, h: +Math.min(2.5, w / a).toFixed(2) }, 'Fit sign to picture')),
    note('The picture is cropped to the board when their shapes differ; "Fit board to picture" sets the height from the width.'),
  ];
}

const STYLES = [{ value: 'curved', label: 'Curved arms' }, { value: 'angled', label: 'Angled straight arms' }];
const ARMS = [{ value: '1', label: 'One light' }, { value: '2', label: 'Two lights' }];
const COLOURS = [{ value: 'orange', label: 'Orange (sodium)' }, { value: 'white', label: 'White (LED)' }];

/** a street light's look changed (the four kept once one is) */
function setLook(e: EntityBase, k: string, v: unknown, label: string): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  s.pushHistory(label);
  s.updateEntity(e.id, { data: { ...cur.data, [k]: v, lookSet: true } });
}

export function furniturePanel(e: EntityBase): Items {
  const d = e.data, src = srcOf(e);
  const hd = ((((-e.rotation[1] * 180) / Math.PI) % 360) + 360) % 360;
  const facing = slider('Facing (° from north)', +hd.toFixed(0), [0, 359, 1], (v) => useEditor.getState().updateEntity(e.id, { rotation: [0, (-v * Math.PI) / 180, 0] }), { history: 'Turn' });
  const lamp = src === 'road' && Number(d.type) <= PROP.streetlightSolar;
  const what = src === 'head' ? 'The city\'s traffic light (signals.json)' : src === 'board' ? 'A board this game puts up at a signalled junction'
    : 'The city\'s street furniture (laid by the roads stage)';
  return [group(e.name, [
    section(lamp ? 'Street light' : src === 'head' ? 'Traffic light' : 'Street furniture', [
      ...(lamp ? [
        select('Bracket', String(d.style), STYLES, (v) => setLook(e, 'style', v, 'Bracket')),
        select('Lights', String(d.heads), ARMS, (v) => setLook(e, 'heads', Number(v), 'Lights')),
        select('Lamps', String(d.colour), COLOURS, (v) => setLook(e, 'colour', v, 'Lamps')),
        toggle('Works', !!d.works, (v) => { const s = useEditor.getState(), cur = s.entities[e.id]; if (!cur) return; s.pushHistory('Street light works'); s.updateEntity(e.id, { data: { ...cur.data, works: v, worksSet: true } }); },
          { hint: d.worksSet ? 'Set for this one' : 'As its road\'s share has it (the road\'s Properties, Furniture)' }),
        toggle('Solar panel', !!d.solar, (v) => setLook(e, 'solar', v, 'Solar panel')),
        ...(host().q.adStands > 0 ? signItems(e) : [note('Street light signs are drawn when the quality has advert stands.')]),
        host().q.streetPoles > 0 ? null : note('This quality draws the low-detail lamps; the new models are on High and Ultra.'),
      ] : []),
      facing,
      note(lamp ? 'Its (first) arm reaches the way it faces: over the road.' : src === 'head' ? headNote(e) : 'Move (M) moves it on the ground, the ring turns it.', { tone: 'tip' }),
      note(`${what}. Delete or the eye takes it out (undo, or the eye on its row under the block's Street furniture, brings it back).`),
      furnEdited(e) && button('Back as the city has it', () => furnBack(e)),
    ].filter(Boolean) as Items),
  ], { tone: 'selection', key: 'furniture' })];
}
