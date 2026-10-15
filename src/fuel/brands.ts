// The liveries of the fuel stations, from Street View (Aug to Oct 2024, look-only, kept out of the repo): GOIL,
// TotalEnergies, Star Oil and Shell as they stand in Accra, and the generic kit with the colours of the other brands
// (Puma from Street View too; the rest from their colours, unverified). A livery is all the kit (src/gen/fuel/kit.ts)
// needs: change a brand here and every station of it changes.
import type { Band, Hex, Livery, Totem } from './types';

/** The logo atlas (public/textures/fuel-logos.png, drawn by tools/fuel/logos.mjs in this order): 4 x 8 square tiles of
 *  256 px, each drawn centred at its aspect (width / height, ASPECT). A face's finish 16 + tile draws that tile's
 *  drawing across the face's uv (src/render/heroMaterial.ts; the kit gives the face the drawing's aspect). */
export const TILES = [
  'goil', 'goil-totem', 'total', 'total-totem', 'star', 'star-totem', 'shell', 'price-red',
  'price-white', 'excellium', 'star-price', 'mart', 'puma', 'allied', 'engen', 'frimps',
  'petrosol', 'goodness', 'topoil', 'pacific', 'glory', 'fraga', 'zen', 'gulf',
  'unionoil', 'lucky', 'benab', 'compass', 'agapet', 'infin', 'maxxon', 'nasona',
] as const;
export const tile = (id: (typeof TILES)[number]): number => TILES.indexOf(id);
/** width / height of each tile's drawing (the generic brands' names are all 4) */
export const ASPECT: number[] = TILES.map((t) => ({
  goil: 3.2, 'goil-totem': 0.3, total: 3.0, 'total-totem': 1.0, star: 4.0, 'star-totem': 1.1, shell: 1.0, 'price-red': 1.3,
  'price-white': 1.0, excellium: 3.0, 'star-price': 1.0, mart: 2.7,
} as Record<string, number>)[t] ?? 4.0);

const WHITE: Hex = '#f1f1ee', SOFFIT: Hex = '#ecebe6', DECK: Hex = '#c8c7c2', KERB: Hex = '#c9c6bd', STEEL: Hex = '#8d9195';

// GOIL: a deep fascia of orange running to red at its foot, rounded at the corners, a white soffit, orange-red
// columns; the totem a charcoal slab with an orange-red leading edge and a yellow line, the G roundel and the name at
// the top, red LED prices below. Dispensers white with orange heads.
const goil: Livery = {
  canopy: { fascia: 1.25, bands: [{ k: 0.08, c: '#f7a072', fin: 'acp' }, { k: 0.52, c: '#f06424', fin: 'acp' }, { k: 0.4, c: '#e1301e', fin: 'acp' }],
    soffit: SOFFIT, roof: DECK, corner: 2.6, logo: { tile: tile('goil'), at: 'centre', h: 0.95, sides: 'long' } },
  column: { c: '#e8471f', w: 0.55, fin: 'acp' },
  island: { kerb: KERB, edge: '#e8471f' },
  dispenser: { body: '#eeeeec', top: '#ee5a22', base: '#55585c' },
  totem: { kind: 'slab', w: 1.5, d: 0.6, h: 8.4, body: '#2a2c2f', edge: { w: 0.62, c: ['#f37a2a', '#ee5022', '#e1301e', '#d8261c'], tile: tile('goil-totem') },
    panels: [{ h: 3.4, c: '#2a2c2f' }, { h: 1.1, c: '#1b1c1e', tile: tile('price-red') }, { h: 0.7, c: '#2a2c2f' }] },
};

// TotalEnergies: a flat white canopy, a red line along the top of the fascia over a pale grey edge, white columns,
// the TotalEnergies mark at the fascia's ends; the totem a slim silver frame on two legs, the mark on white at the top,
// dark price panels with white figures, Excellium and Total Card panels below.
const total: Livery = {
  canopy: { fascia: 0.95, bands: [{ k: 0.14, c: '#d2232a', fin: 'acp' }, { k: 0.78, c: '#f3f3f1', fin: 'acp' }, { k: 0.08, c: '#b9bcbe', fin: 'metal' }],
    soffit: SOFFIT, roof: DECK, corner: 0, logo: { tile: tile('total'), at: 'ends', h: 0.7, sides: 'long' } },
  column: { c: '#f1f1ef', w: 0.5, fin: 'acp', base: '#d2232a' },
  island: { kerb: KERB, edge: '#d2232a' },
  dispenser: { body: '#f1f1ef', top: '#d2232a', base: '#4d5257' },
  totem: { kind: 'panel', w: 1.7, d: 0.28, h: 7.2, body: '#c3c6c9', posts: 1, post: '#a9adb1',
    panels: [{ h: 1.7, c: '#ffffff', tile: tile('total-totem') }, { h: 1.6, c: '#34383d', tile: tile('price-white') },
      { h: 0.6, c: '#ffffff', tile: tile('excellium') }, { h: 0.5, c: '#e9eaeb' }] },
};

// Star Oil: a flat canopy, its fascia white over a yellow band over a blue band, white round columns, blue steel
// hoops at the ends of the islands; the totem on two blue posts, the star and the name on white at the top, yellow
// price panels with blue lettering, the shop's name at the foot.
const star: Livery = {
  canopy: { fascia: 1.1, bands: [{ k: 0.42, c: '#eceeef', fin: 'acp' }, { k: 0.26, c: '#f2a71b', fin: 'acp' }, { k: 0.32, c: '#1d58b4', fin: 'acp' }],
    soffit: SOFFIT, roof: DECK, corner: 0, logo: { tile: tile('star'), at: 'centre', h: 0.42, sides: 'long' } },
  column: { c: '#f0f0ee', w: 0.48, fin: 'acp' },
  island: { kerb: KERB, hoops: '#2a64c4' },
  dispenser: { body: '#f0f0ee', top: '#1d58b4', base: '#4d5257' },
  totem: { kind: 'panel', w: 1.9, d: 0.3, h: 6.6, body: '#1d58b4', posts: 2, post: '#1d58b4',
    panels: [{ h: 1.6, c: '#ffffff', tile: tile('star-totem') }, { h: 1.8, c: '#f2a71b', tile: tile('star-price') },
      { h: 0.7, c: '#f2a71b', tile: tile('mart') }] },
};

// Shell: a yellow fascia with a red band, a thin yellow line at its foot, the pecten on white panels standing proud at
// the front corners, white columns; the totem a tall white panel on a grey column to one side, the pecten at the top,
// red LED prices below. Dispensers grey and white with yellow heads.
const shell: Livery = {
  canopy: { fascia: 1.0, bands: [{ k: 0.55, c: '#fbce07', fin: 'acp' }, { k: 0.33, c: '#dd1d21', fin: 'acp' }, { k: 0.12, c: '#fbce07', fin: 'acp' }],
    soffit: SOFFIT, roof: DECK, corner: 0, logo: { tile: tile('shell'), at: 'corners', h: 1.3, panel: '#ffffff', raise: 0.45, sides: 'long' } },
  column: { c: '#f0f0ee', w: 0.5, fin: 'acp' },
  island: { kerb: KERB, edge: '#fbce07' },
  dispenser: { body: '#e9eaea', top: '#fbce07', base: '#4d5257' },
  totem: { kind: 'panel', w: 1.9, d: 0.4, h: 7.6, body: '#f4f4f2', posts: 1, post: '#9ea2a6',
    panels: [{ h: 1.9, c: '#ffffff', tile: tile('shell') }, { h: 1.5, c: '#2c2f33', tile: tile('price-red') }, { h: 0.4, c: '#ffffff' }] },
};

/** A generic station in a brand's two colours: the fascia white over the first colour over the second, the name on it. */
function generic(a: Hex, b: Hex, name?: (typeof TILES)[number], white: Hex = WHITE, hoops?: Hex): Livery {
  const bands: Band[] = [{ k: 0.5, c: a, fin: 'acp' }, { k: 0.5, c: b, fin: 'acp' }];
  const t = name ? tile(name) : undefined;
  const totem: Totem = { kind: 'panel', w: 1.6, d: 0.3, h: 6.0, body: white, posts: 1, post: STEEL,
    panels: [{ h: 1.3, c: a, tile: t }, { h: 1.3, c: '#2c2f33', tile: tile('price-red') }, { h: 0.5, c: b }] };
  return {
    canopy: { fascia: 1.0, bands, soffit: SOFFIT, roof: DECK, corner: 0, ...(t !== undefined ? { logo: { tile: t, at: 'centre', h: 0.42, sides: 'long' } } : {}) },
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
