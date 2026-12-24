// An advert stand's section of its Properties (a placed asset's pane: src/editor/panels/asset.tsx; the stands: src/
// render/ads, wasm/accra-ads): its pictures, a face each, its face's size and how high it stands, and the board and its
// picture fitted to each other (Kobina, 16 Dec 2026: "the billboard stands are customisable so I can edit it's size to
// fit an image and vice versa").
import type { EntityBase } from '@sculptor/core/types';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, note, row, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { recOf } from '../modules/placedAssets';
import { adFace, adKindOf } from '../../render/gameProps';
import { ADS, adLayer } from '../../render/ads/catalogue';
import type { AssetPlace } from '../../data/worldEdits';

type Ad = NonNullable<AssetPlace['ad']>;
/** each kind's faces (wasm/accra-ads), what the faces are called, the pictures it suits first */
const KIND: Record<number, { name: string; faces: string[]; suits: string[]; mast: boolean; fixed?: boolean }> = {
  0: { name: 'Billboard on a pole', faces: ['Face'], suits: ['billboard'], mast: true },
  1: { name: 'Billboard on a pole (portrait)', faces: ['Face'], suits: ['portrait', 'poster'], mast: true },
  2: { name: 'Two faces back to back', faces: ['Front', 'Back'], suits: ['billboard'], mast: true },
  3: { name: 'Three faces round a pole', faces: ['First', 'Second', 'Third'], suits: ['billboard'], mast: true },
  4: { name: 'Lattice mast, two faces', faces: ['Front', 'Back'], suits: ['billboard'], mast: true },
  5: { name: 'Median lightbox', faces: ['Front', 'Back'], suits: ['poster'], mast: false },
  6: { name: 'Chalk A-frame', faces: ['Front', 'Back'], suits: ['chalk'], mast: false, fixed: true },
  8: { name: 'Billboard on two legs', faces: ['Face'], suits: ['billboard'], mast: true },
};

/** the pictures, those the kind suits first */
function picOptions(suits: string[]) {
  const first = ADS.filter((a) => suits.includes(a.kind)), rest = ADS.filter((a) => !suits.includes(a.kind));
  return [{ value: '', label: 'none (blank)' }, ...[...first, ...rest].map((a) => ({ value: a.id, label: `${a.name} (${a.kind})` }))];
}

/** the stand's section, or null when it is not an advert stand */
export function adStandItems(e: EntityBase): Items | null {
  const r = recOf(e), kind = adKindOf(r.asset), k = KIND[kind];
  if (!k) return null;
  const ad: Ad = r.ad ?? {}, [w, h, clear] = adFace(r);
  const pics = ad.pics ?? [];
  const put = (next: Ad, label?: string) => (label ? setDataStep(e.id, 'ad', next, label) : setData(e.id, 'ad', next));
  const pic = (i: number, v: string) => {
    const p = k.faces.map((_, j) => (j === i ? v : pics[j] ?? ''));
    put({ ...ad, pics: p }, 'Advert picture');
  };
  const front = ADS[adLayer(pics[0])];
  const fitBoard = () => {
    if (!front) return;
    // (the board's height from its width, so the picture's whole shape shows; kept within what a stand can be)
    const nh = Math.min(12, Math.max(0.3, w / front.aspect));
    put({ ...ad, w, h: +nh.toFixed(2) }, 'Fit board to picture');
  };
  return [section('Advert', [
    row('Stand', k.name),
    ...k.faces.map((f, i) => select(k.faces.length > 1 ? `${f} picture` : 'Picture', pics[i] ?? '', picOptions(k.suits), (v) => pic(i, v))),
    !k.fixed && slider('Width (m)', +w.toFixed(2), [0.3, 20, 0.05], (v) => put({ ...ad, w: v }), { history: 'Advert width' }),
    !k.fixed && slider('Height (m)', +h.toFixed(2), [0.3, 12, 0.05], (v) => put({ ...ad, h: v }), { history: 'Advert height' }),
    k.mast && slider('Clearance (m)', +clear.toFixed(2), [0.5, 15, 0.1], (v) => put({ ...ad, clear: v }), { history: 'Advert clearance' }),
    k.mast && slider('Pole thickness', ad.pole ?? 1, [0.4, 2, 0.05], (v) => put({ ...ad, pole: v }), { history: 'Pole thickness' }),
    !k.fixed && buttons(
      !!front && button('Fit board to picture', fitBoard, { title: 'The height from the width, so the whole picture shows' }),
      button('Fit picture to board (crop)', () => { const { fit: _f, ...rest } = ad; put(rest, 'Fit picture to board'); }),
    ),
    !k.fixed && toggle('Stretch picture to board', ad.fit === 1, (v) => { const { fit: _f, ...rest } = ad; put(v ? { ...rest, fit: 1 } : rest, v ? 'Stretch picture' : 'Crop picture'); }),
    note(k.fixed
      ? 'The chalk board keeps its own size; its two faces take a picture each.'
      : '"Fit board to picture" sets the height from the width so the whole picture shows. "Fit picture to board" crops the picture to the board\'s shape (the default); "Stretch" fills the board with the whole picture, out of shape if they differ.'),
  ])];
}
