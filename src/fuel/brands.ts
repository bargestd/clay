// The liveries of the fuel stations: TotalEnergies, Star Oil and Shell as they stand in Accra in Street View (Aug to
// Oct 2024, look-only, kept out of the repo), GOIL from Kobina's photographs, and the generic kit with the colours of
// the other brands (Puma from Street View too; the rest from their colours, unverified). A livery is all the kit
// (src/gen/fuel/kit.ts) needs: change a brand here and every station of it changes. The logos are drawings in one
// atlas (src/fuel/atlas.ts, drawn by tools/fuel/logos.mjs).
import type { LogoId } from './atlas';
import type { Band, Blade, Hex, Livery, Totem } from './types';

const WHITE: Hex = '#f1f1ee', SOFFIT: Hex = '#ecebe6', DECK: Hex = '#c8c7c2', KERB: Hex = '#c9c6bd', STEEL: Hex = '#8d9195';

// GOIL (Kobina's photographs, 15 Oct 2026): the cover curving up across the canopy, its long sides a flat orange-red
// fascia, each end a band of the same depth following the curve with round tips at the corners, a slate lens under
// it, a white soffit, a faded maroon barrel roof of sheet, the swirl and the name on the fascia near its ends; round
// columns. The islands stand across the canopy, each under a portal frame (a flat top on two plate legs that curve out
// and down to the island's ends) on a maroon base with steel guards at its corners, one white dispenser beside the
// column and an orange oil cabinet on the other side. The totem and the entry and exit signs are blades: orange by the
// tall edge, a yellow swoosh, black beyond it; their outlines traced from the photographs.
const GOIL_O: Hex = '#e9431f';
type Outline = Pick<Blade, 'left' | 'top' | 'right' | 'swoosh' | 'lw'>;
const goilBlade = (w: number, h: number, d: number, foot: number, outline: Outline, marks: Blade['marks']): Blade =>
  ({ w, h, d, foot, bow: 0.05 * w, ...outline, field: '#ee5a24', line: '#f3c419', face: '#18181c', base: '#1d1e20', trim: '#a7aaad', marks });
// the totem: upright at the tall edge to half its height, then leaning in to the apex a third of the way across; the
// top falling away to the far edge, widest at its top, in at the waist low down and out again at the foot
const GOIL_TOTEM: Outline = {
  left: [[0, 0], [0.011, 0.294], [0.021, 0.52], [0.063, 0.67], [0.105, 0.745], [0.179, 0.86], [0.242, 0.943], [0.295, 1]],
  top: [[0.295, 1], [0.495, 0.981], [0.705, 0.936], [0.853, 0.89], [1, 0.84]],
  right: [[1, 0.84], [0.979, 0.747], [0.937, 0.672], [0.905, 0.52], [0.874, 0.37], [0.869, 0.219], [0.905, 0.068], [0.958, 0]],
  swoosh: [[0.97, 0.84], [0.81, 0.762], [0.663, 0.687], [0.495, 0.611], [0.389, 0.52], [0.284, 0.408], [0.211, 0.294], [0.179, 0.143], [0.168, 0]],
  lw: 0.053,
};
// the entry and exit signs: upright at the tall edge nearly to the top, the apex close to it
const GOIL_SIGN: Outline = {
  left: [[0, 0], [0.009, 0.496], [0.022, 0.788], [0.065, 0.92], [0.174, 1]],
  top: [[0.174, 1], [0.39, 0.99], [0.652, 0.942], [0.87, 0.876], [1, 0.818]],
  right: [[1, 0.818], [0.978, 0.642], [0.948, 0.423], [0.904, 0.204], [0.878, 0]],
  swoosh: [[0.96, 0.818], [0.739, 0.642], [0.522, 0.467], [0.304, 0.263], [0.174, 0.117], [0.109, 0]],
  lw: 0.07,
};
const goil: Livery = {
  canopy: { fascia: 0.75, bands: [{ k: 1, c: GOIL_O, fin: 'acp' }], soffit: SOFFIT, roof: '#a27678', corner: 0,
    arch: { rise: 0.65, c: GOIL_O, lens: '#4a5064', depth: 0.3 },
    logo: { id: 'goil', at: 'ends', h: 0.5, sides: 'long' } },
  column: { c: GOIL_O, w: 0.6, fin: 'acp', round: true },
  island: { kerb: '#c25a3e', top: '#6e3530', rim: '#3a2422', chamfer: 0.18, across: true, len: 5.1, h: 0.25,
    frame: { c: GOIL_O, cap: '#6a4340', h: 2.25, w: 0.7 }, guards: '#c4c8cc', cabinet: '#e9561f', one: true },
  dispenser: { body: '#f2f2f0', top: '#e2e3e1', base: '#f2f2f0', logo: 'goil-dsp' },
  totem: { kind: 'blade', w: 2.4, d: 0.4, h: 7.0, body: '#18181c', panels: [],
    blade: goilBlade(2.4, 6.6, 0.4, 0.4, GOIL_TOTEM,
      [['goil-blade', 0.385, 0.8, 0.23], ['goil-price', 0.55, 0.464, 0.098], ['goil-info', 0.53, 0.278, 0.185]]) },
  signs: {
    entry: goilBlade(0.74, 2.2, 0.22, 0.18, GOIL_SIGN, [['goil-blade-w', 0.44, 0.82, 0.22], ['entry', 0.6, 0.3, 0.26]]),
    exit: goilBlade(0.74, 2.2, 0.22, 0.18, GOIL_SIGN, [['goil-blade-w', 0.44, 0.82, 0.22], ['exit', 0.6, 0.3, 0.26]]),
  },
};

// TotalEnergies: a flat white canopy, a red line along the top of the fascia over a pale grey edge, white columns,
// the TotalEnergies mark at the fascia's ends; the totem a slim silver frame on two legs, the mark on white at the top,
// dark price panels with white figures, Excellium and Total Card panels below.
const total: Livery = {
  canopy: { fascia: 0.95, bands: [{ k: 0.14, c: '#d2232a', fin: 'acp' }, { k: 0.78, c: '#f3f3f1', fin: 'acp' }, { k: 0.08, c: '#b9bcbe', fin: 'metal' }],
    soffit: SOFFIT, roof: DECK, corner: 0, logo: { id: 'total', at: 'ends', h: 0.7, sides: 'long' } },
  column: { c: '#f1f1ef', w: 0.5, fin: 'acp', base: '#d2232a' },
  island: { kerb: KERB, edge: '#d2232a' },
  dispenser: { body: '#f1f1ef', top: '#d2232a', base: '#4d5257' },
  totem: { kind: 'panel', w: 1.7, d: 0.28, h: 7.2, body: '#c3c6c9', posts: 1, post: '#a9adb1',
    panels: [{ h: 1.7, c: '#ffffff', tile: 'total-totem' }, { h: 1.6, c: '#34383d', tile: 'price-white' },
      { h: 0.6, c: '#ffffff', tile: 'excellium' }, { h: 0.5, c: '#e9eaeb' }] },
};

// Star Oil: a flat canopy, its fascia white over a yellow band over a blue band, white round columns, blue steel
// hoops at the ends of the islands; the totem on two blue posts, the star and the name on white at the top, yellow
// price panels with blue lettering, the shop's name at the foot.
const star: Livery = {
  canopy: { fascia: 1.1, bands: [{ k: 0.42, c: '#eceeef', fin: 'acp' }, { k: 0.26, c: '#f2a71b', fin: 'acp' }, { k: 0.32, c: '#1d58b4', fin: 'acp' }],
    soffit: SOFFIT, roof: DECK, corner: 0, logo: { id: 'star', at: 'centre', h: 0.42, sides: 'long' } },
  column: { c: '#f0f0ee', w: 0.48, fin: 'acp' },
  island: { kerb: KERB, hoops: '#2a64c4' },
  dispenser: { body: '#f0f0ee', top: '#1d58b4', base: '#4d5257' },
  totem: { kind: 'panel', w: 1.9, d: 0.3, h: 6.6, body: '#1d58b4', posts: 2, post: '#1d58b4',
    panels: [{ h: 1.6, c: '#ffffff', tile: 'star-totem' }, { h: 1.8, c: '#f2a71b', tile: 'star-price' },
      { h: 0.7, c: '#f2a71b', tile: 'mart' }] },
};

// Shell: a yellow fascia with a red band, a thin yellow line at its foot, the pecten on white panels standing proud at
// the front corners, white columns; the totem a tall white panel on a grey column to one side, the pecten at the top,
// red LED prices below. Dispensers grey and white with yellow heads.
const shell: Livery = {
  canopy: { fascia: 1.0, bands: [{ k: 0.55, c: '#fbce07', fin: 'acp' }, { k: 0.33, c: '#dd1d21', fin: 'acp' }, { k: 0.12, c: '#fbce07', fin: 'acp' }],
    soffit: SOFFIT, roof: DECK, corner: 0, logo: { id: 'shell', at: 'corners', h: 1.3, panel: '#ffffff', raise: 0.45, sides: 'long' } },
  column: { c: '#f0f0ee', w: 0.5, fin: 'acp' },
  island: { kerb: KERB, edge: '#fbce07' },
  dispenser: { body: '#e9eaea', top: '#fbce07', base: '#4d5257' },
  totem: { kind: 'panel', w: 1.9, d: 0.4, h: 7.6, body: '#f4f4f2', posts: 1, post: '#9ea2a6',
    panels: [{ h: 1.9, c: '#ffffff', tile: 'shell' }, { h: 1.5, c: '#2c2f33', tile: 'price-red' }, { h: 0.4, c: '#ffffff' }] },
};

/** A generic station in a brand's two colours: the fascia white over the first colour over the second, the name on it. */
function generic(a: Hex, b: Hex, name?: LogoId, white: Hex = WHITE, hoops?: Hex): Livery {
  const bands: Band[] = [{ k: 0.5, c: a, fin: 'acp' }, { k: 0.5, c: b, fin: 'acp' }];
  const t = name;
  const totem: Totem = { kind: 'panel', w: 1.6, d: 0.3, h: 6.0, body: white, posts: 1, post: STEEL,
    panels: [{ h: 1.3, c: a, tile: t }, { h: 1.3, c: '#2c2f33', tile: 'price-red' }, { h: 0.5, c: b }] };
  return {
    canopy: { fascia: 1.0, bands, soffit: SOFFIT, roof: DECK, corner: 0, ...(t !== undefined ? { logo: { id: t, at: 'centre', h: 0.42, sides: 'long' } } : {}) },
    column: { c: WHITE, w: 0.45, fin: 'acp' },
    island: { kerb: KERB, ...(hoops ? { hoops } : { edge: a }) },
    dispenser: { body: '#eeeeec', top: a, base: '#4d5257' },
    totem,
  };
}

export const LIVERIES: Record<string, Livery> = {
  goil, total, star, shell,
  // Puma (Street View, Oct 2024): red over green, the name in white, red hoops at the islands
  puma: generic('#d42230', '#1e8c4e', 'puma', WHITE, '#d42230'),
  allied: generic('#1b4c9b', '#f08a1c', 'allied'),
  engen: generic('#0059a9', '#e0262c', 'engen'),
  frimps: generic('#c8102e', '#f5c400', 'frimps'),
  petrosol: generic('#e3242b', '#1d3f8f', 'petrosol'),
  goodness: generic('#2a7a3b', '#f2c12e', 'goodness'),
  topoil: generic('#d71f26', '#24292e', 'topoil'),
  pacific: generic('#0b6fb8', '#f4f4f2', 'pacific'),
  glory: generic('#7a2a8c', '#f2b81b', 'glory'),
  fraga: generic('#e4572e', '#2e4f8f', 'fraga'),
  zen: generic('#13853f', '#e8e8e6', 'zen'),
  gulf: generic('#f58220', '#0b3d91', 'gulf'),
  unionoil: generic('#0f5aa6', '#e2262c', 'unionoil'),
  lucky: generic('#d6202a', '#f6c445', 'lucky'),
  benab: generic('#1d6db2', '#ef7d22', 'benab'),
  compass: generic('#0c4a8a', '#d9232d', 'compass'),
  agapet: generic('#1f7a3f', '#d9232d', 'agapet'),
  infin: generic('#11406f', '#33a1d8', 'infin'),
  maxxon: generic('#0d5ea8', '#f3c218', 'maxxon'),
  nasona: generic('#c1272d', '#2b6cb0', 'nasona'),
};

/** Brands with no livery of their own (and unnamed stations): neutral colours picked by the station's id. */
const PLAIN: [Hex, Hex][] = [['#1f5fa8', '#e33a2f'], ['#2a8a46', '#f2c12e'], ['#d23c2a', '#2f3d55'], ['#0f7f8c', '#f39a1e']];
export function liveryOf(brand: string, id: string): Livery {
  const l = LIVERIES[brand];
  if (l) return l;
  let h = 0;
  for (let k = 0; k < id.length; k++) h = (h * 31 + id.charCodeAt(k)) >>> 0;
  const [a, b] = PLAIN[h % PLAIN.length];
  const key = `plain${h % PLAIN.length}`;
  return (LIVERIES[key] ??= generic(a, b));
}
