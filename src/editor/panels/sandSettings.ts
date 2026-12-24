// The sand's settings as items (src/editor/ui/panel): a sand patch's, and a sand kind's. The editor's Properties
// (panels/sand.tsx) and the shore playground (src/playground/shore.tsx) show the same ones. A change with words is an
// undo step of its own; one without is part of a field's move, whose step is the field's (`history`).
import * as THREE from 'three';
import { SAND_SCANS, SAND_WARM, builtIn, type SandKindRec, type SandPatchRec, type SandScan } from '../../shore/settings';
import { button, buttons, check, color, note, row, section, select, slider, text, type Items } from '../ui/panel/items';

const pct = (v: number) => Math.round(v * 100);
const edgeWord = (l: readonly number[]) => (l.every((v) => v === 0) ? 'Natural all round' : l.every((v) => v === 1) ? 'Sharp all round' : 'Differs by node');

/** a patch's own settings. `nodes`: the nodes picked (none: the whole outline); `change` writes it, one history step */
export function sandPatchSettings(p: SandPatchRec, kinds: readonly SandKindRec[], nodes: readonly number[], change: (f: (p: SandPatchRec) => void, what?: string) => void, editKind: (id: string) => void): Items {
  const lv = p.ring.map((_, i) => p.edge?.[i] ?? 0), on = nodes.length ? nodes : lv.map((_, i) => i);
  const at = nodes.length ? (nodes.length === 1 ? 'this node' : `the ${nodes.length} nodes`) : 'all round';
  const edge = (v: number, what?: string) => change((q) => { q.edge = lv.map((l, i) => (on.includes(i) ? v : l)); if (q.edge.every((l) => l === 0)) delete q.edge; }, what);
  // (a setting that is the beach's or the kind's until it is given one of its own)
  const own = (label: string, k: 'damp' | 'trodden' | 'ripples' | 'sparkle' | 'sink' | 'prints', start: number, range: [number, number, number], scale: number, suffix: string, hint: string): Items => [
    check(`${label}: its own`, p[k] !== null, (v) => change((q) => { q[k] = v ? start : null; }, `Sand ${label.toLowerCase()}`), { hint: `Off: ${hint}` }),
    p[k] !== null && slider(label, +(p[k]! * scale).toFixed(2), range, (v) => change((q) => { q[k] = v / scale; }), { suffix, history: `Sand ${label.toLowerCase()}` }),
  ];
  return [
    section('Sand', [
      select('Kind', p.kind, kinds.map((k) => ({ value: k.id, label: k.name })), (v) => change((q) => { q.kind = v; }, 'Sand kind')),
      button('Edit this kind', () => editKind(p.kind), { title: 'Its scan, colour, relief, ripples, weed, sparkle and softness: every patch of the kind changes' }),
      slider('Cover', pct(p.cover), [0, 100, 5], (v) => change((q) => { q.cover = v / 100; }), { suffix: '%', history: 'Sand cover', hint: 'How much of the beach\'s own sand it hides' }),
      ...own('Dampness', 'damp', 0.6, [0, 100, 5], 100, '%', 'as damp as the beach is there, or as its kind holds water. 60% is dark and matt, 90% wet and shining, 100% under a film of water'),
      ...own('Trodden', 'trodden', 0.5, [0, 100, 5], 100, '%', 'its kind as it is. On: how much of it the prints cover'),
      ...own('Wind ripples', 'ripples', 0.5, [0, 100, 5], 100, '%', 'as its kind has them'),
      ...own('Sparkle', 'sparkle', 2, [0, 10, 0.5], 1, ' grains/m²', 'as its kind has it'),
    ]),
    section('Edge', [
      row('Edge', edgeWord(lv)),
      slider('Sharpness', pct(Math.max(...on.map((i) => lv[i]))), [0, 100, 5], (v) => edge(v / 100), { suffix: '%', history: 'Sand edge' }),
      buttons(button(`Natural, ${at}`, () => edge(0, 'Natural sand edge')), button(`Sharp, ${at}`, () => edge(1, 'Sharp sand edge'))),
    ]),
    section('Underfoot', [
      ...own('Feet sink', 'sink', 3, [0, 12, 0.5], 1, ' cm', 'as deep as its kind is soft'),
      ...own('Prints last', 'prints', 15, [0, 120, 1], 1, ' min', 'as long as the beach\'s: about 15 minutes'),
    ], { open: false }),
  ];
}

const DRY = [0.447 * SAND_WARM[0], 0.345 * SAND_WARM[1], 0.273 * SAND_WARM[2]], c = new THREE.Color();
/** a kind's colour as it looks dry, and back (the beach's own dry sand times its tint) */
const hexOf = (t: readonly number[]) => `#${c.setRGB(Math.min(1, DRY[0] * t[0]), Math.min(1, DRY[1] * t[1]), Math.min(1, DRY[2] * t[2])).getHexString()}`;
const tintOf = (hex: string): [number, number, number] => { c.set(hex); return [+(c.r / DRY[0]).toFixed(3), +(c.g / DRY[1]).toFixed(3), +(c.b / DRY[2]).toFixed(3)]; };

/** a kind's settings; `used`: the patches of it */
export function sandKindSettings(k: SandKindRec, used: number, change: (f: (k: SandKindRec) => void, what?: string) => void, act: { copy(): void; remove(): void; reset(): void }): Items {
  const made = builtIn(k.id), num = (label: string, f: 'relief' | 'tile' | 'grain' | 'ripples' | 'weed' | 'sparkle' | 'soft' | 'water', range: [number, number, number], scale: number, suffix: string, hint: string) =>
    slider(label, +(k[f] * scale).toFixed(2), range, (v) => change((q) => { q[f] = v / scale; }), { suffix, hint, history: `Sand kind's ${label.toLowerCase()}` });
  return [
    text('Name', k.name, (v) => change((q) => { q.name = v; }), { history: 'Rename sand kind' }),
    select('Scan', k.scan, Object.entries(SAND_SCANS).map(([value, s]) => ({ value, label: s.label })), (v) => change((q) => { q.scan = v as SandScan; }, 'Sand kind\'s scan')),
    color('Colour, dry', hexOf(k.tint), (v) => change((q) => { q.tint = tintOf(v); }, 'Sand kind\'s colour')),
    num('Relief', 'relief', [0, 300, 5], 100, '%', 'How deep the scan\'s prints and creases are'),
    num('Size', 'tile', [0.5, 8, 0.1], 1, ' m', 'How many metres of ground the scan covers'),
    num('Light and dark', 'grain', [0, 300, 10], 100, '%', 'How much of the scan\'s own light and dark shows'),
    num('Wind ripples', 'ripples', [0, 100, 5], 100, '%', 'Ripples 12 cm apart, across the sea breeze; softer where it is wet'),
    num('Weed and litter', 'weed', [0, 100, 5], 100, '%', 'Dried weed, twigs and litter in the lines the tides leave along the shore'),
    num('Sparkle', 'sparkle', [0, 10, 0.5], 1, ' grains/m²', 'Grains that flash as you pass, in a bright sun, on dry sand'),
    num('Holds water', 'water', [0, 100, 5], 100, '%', 'How damp a patch of it is by itself, and how soon and how clear it shines when wet: packed sand keeps the water at its top, loose sand lets it sink'),
    num('Softness', 'soft', [0, 12, 0.5], 1, ' cm', 'How deep a foot goes in'),
    row('Used by', `${used} ${used === 1 ? 'patch' : 'patches'}${made ? ', and the beach where it is laid by itself' : ''}`),
    buttons(button('Copy', act.copy, { title: 'A new kind, starting as this one' }),
      made ? button('As it was made', act.reset) : button('Delete', act.remove, { title: 'Its patches go back to the kind it was copied from' })),
  ];
}
