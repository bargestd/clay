// Cantonments, between Liberation Road, Burma Camp and Labone (M5 Track B, street 5). Inventory and notes:
// docs/hero/cantonments/. Most of it is villas and compounds in gardens, which the procedural kernel draws well; the
// specs here are the towers, the institutions and the stadium. "ref" in each comment says what the spec rests on;
// brands and signs are left out.
import type { Glass, HeroArea, HeroSpec, Hex, Skin } from '../types';

const DARK: Glass = { tint: '#1f262c', refl: 0.5 };
const WHITE = '#efeeea';
const GREY_PANEL: Skin = { kind: 'punched', wall: '#8e9399', finish: 'acp', module: 2.8, win: [1.6, 1.6], sill: 0.9, reveal: 0.12, frame: '#4b5258', glass: { tint: '#2f4a66', refl: 0.45 }, ledge: { d: 0.1, h: 0.2, colour: '#8f9397' } };
const AMBER: Skin = { kind: 'curtain', module: 1.2, mullion: '#8a6a3a', glass: { tint: '#c98a2e', refl: 0.4 } };

/** A white apartment block: punched windows, balconies with glass rails on the long sides. */
const flats = (id: string, name: string, floors: number, wall: Hex = WHITE): HeroSpec => ({
  id, ...(name ? { name } : {}), floors, groundH: 3.8, floorH: 3.2,
  skin: [{ skin: { kind: 'punched', wall, finish: 'render', module: 3.0, win: [1.5, 1.7], sill: 0.8, reveal: 0.15, frame: '#5b5f63', glass: DARK } }],
  balconies: [{ sides: 'longest', floors: [1, floors - 1], every: 2, w: 1, depth: 1.3, slab: wall, rail: 'glass', railColour: '#c8cdd1' }],
  roof: { parapet: 1.0, coping: '#dcdad4' },
});

/** A bare concrete frame (work stopped or still going). */
const frame = (id: string, floors: number): HeroSpec => ({
  id, floors, groundH: 4.0, floorH: 3.3,
  skin: [{ skin: { kind: 'frame', frame: '#a39d91', finish: 'concrete', module: 5, colW: 0.5, colD: 0.05, slabH: 0.3, slabD: 0.1, recess: 3.0, infill: { kind: 'solid', wall: '#5f5a52', finish: 'concrete' } } }],
  roof: { parapet: 0, deck: '#8d887f' },
});

const specs: HeroSpec[] = [
  // Ghana Free Zones Authority head office, Fifth Avenue (2017). ref: Commons "The Ghana Free Zones Authority Head Office
  // Accra.jpg" (Amanda Sumabe, CC BY-SA 4.0): eight storeys of thick white slab bands round rounded corners, ribbon
  // windows between them.
  {
    id: 'w702209758', name: 'Ghana Free Zones Authority', floors: 8, groundH: 4.5, floorH: 3.6, round: 9,
    skin: [{ skin: { kind: 'ribbon', band: '#f2f2ef', finish: 'acp', glassH: 2.1, sill: 0.8, module: 1.6, mullion: '#4b5258', glass: { tint: '#2f3e48', refl: 0.5 }, bandD: 0.5 } }],
    roof: { parapet: 1.2, coping: '#f2f2ef', plant: [{ w: 9, d: 6, h: 3.0, colour: '#dedcd6' }] },
  },
  // The curved glass office on Rangoon Lane. ref: Street View Rangoon Ln Aug 2024 (5.57270,-0.18006 h342): eight storeys
  // of dark blue-black glass with fine horizontal lines on a sinuous plan (the outline), a clear glass ground floor
  // behind a low wall.
  {
    id: 'w1093020713', floors: 8, groundH: 5.0, floorH: 3.5,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 1.8, mullion: '#3a4045', glass: { tint: '#9fb3b8', refl: 0.3, lit: 'always' } } },
      { skin: { kind: 'curtain', module: 1.2, mullion: '#20262b', mullionW: 0.04, glass: { tint: '#1c2833', refl: 0.6 }, transom: 1.75, flush: true } },
    ],
    roof: { parapet: 1.0, coping: '#2a3036' },
  },
  // The office on Dade Street. ref: Street View Dade St Aug 2024 (5.57690,-0.17270 h267): about seven storeys, ribbon
  // glass between grey panel slab edges folded out at angles, a granite base with a terrace under green awnings
  // (left out), louvres on the roof.
  {
    id: 'ob@5207.2,-3661.6', floors: 7, groundH: 4.5, floorH: 3.6,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#4d5257', glass: { tint: '#33424d', refl: 0.35, lit: 'always' }, spandrel: { h: 0.6, colour: '#6e6a66' } } },
      { skin: { kind: 'ribbon', band: '#8f9397', finish: 'acp', glassH: 2.2, sill: 0.7, module: 1.8, mullion: '#3f454a', glass: { tint: '#3a4a55', refl: 0.5 }, bandD: 0.9 } },
    ],
    roof: { parapet: 1.4, coping: '#8f9397', crown: { h: 1.6, skin: { kind: 'solid', wall: '#7c8085', finish: 'louvre' } } },
  },
  // The Bank Hospital (Bank Hospital Road). ref: Street View Aug 2024 (5.58487,-0.16237 h90; 5.58509,-0.16256 h137): six
  // storeys clad in grey panels with rows of windows, a strip of amber glass up the stair, a rounded corner block of
  // blue glass with a band round its top; the Open Buildings footprints split it in four.
  {
    id: 'ob@6432.5,-2752.5', name: 'The Bank Hospital', floors: 7, groundH: 4.5, floorH: 3.6, round: 5,
    skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#9aa3ab', glass: { tint: '#2f55a0', refl: 0.5 }, spandrel: { h: 0.6, colour: '#a7adb2' } } }],
    roof: { parapet: 1.6, coping: '#b7bcc0' },
  },
  ...['ob@6427.1,-2739.7', 'ob@6462.5,-2744.0', 'ob@6410.5,-2750.3'].map((id, k): HeroSpec => ({
    id, name: 'The Bank Hospital', floors: [6, 5, 4][k], groundH: 4.5, floorH: 3.6,
    skin: [{ skin: GREY_PANEL }],
    // the strip of amber glass up the stair, on the road front
    ...(k === 0 ? { parts: [{ anchor: { side: { facing: 270 }, at: 0.55, w: 3.6, d: 3, out: 0.3 }, floors: [0, 5] as [number, number], skin: [{ skin: AMBER }], roof: { parapet: 0.6, coping: '#8f9397' as Hex } }] } : {}),
    roof: { parapet: 1.2, coping: '#8f9397' },
  })),
  // Vanguard Heights, Fifth Circular Road. ref: Street View Fifth Circular Rd Aug 2024 (5.58641,-0.16667 h51): two
  // apartment towers in cream render, about twelve and eight storeys, punched windows, small balconies, stepped tops.
  flats('w428159474', 'Vanguard Heights', 12, '#efe6d2'),
  flats('w428159473', 'Vanguard Heights', 8, '#efe6d2'),
  // The apartment block on Second Cantonments Close. ref: Street View Aug 2024 (5.58123,-0.17939 h318): white, with
  // balconies and glass rails, a set-back top; the height data's 45 m.
  flats('ob@4457.6,-3136.7', '', 13),
  // The frames going up by Twinkle Tots School, Fifth Circular Road. ref: Street View Aug 2024 (5.58415,-0.16634 h219):
  // bare concrete frames of about ten storeys behind hoarding.
  frame('ob@5917.5,-2892.2', 9),
  frame('ob@5892.7,-2889.3', 8),
  // Embassy of the United States (the New Embassy Compound, 2012) and USAID. ref: Street View Old Fort Rd Feb 2016
  // (5.57918,-0.17135 h84): behind a high grey wall, four storeys of beige stone with a regular grid of dark windows and
  // a flat roof; a smaller block beside it.
  {
    id: 'w204723662', name: 'Embassy of the United States', floors: 4, groundH: 5.0, floorH: 4.2,
    skin: [{ skin: { kind: 'punched', wall: '#d8cdb5', finish: 'stone', module: 2.4, win: [1.4, 2.2], sill: 0.8, reveal: 0.3, frame: '#5b5f63', glass: DARK } }],
    roof: { parapet: 1.2, coping: '#c9bea6', plant: [{ w: 12, d: 8, h: 3.0, colour: '#cfc6b3' }] },
  },
  {
    id: 'w204723665', name: 'USAID Ghana and West Africa', floors: 4, groundH: 5.0, floorH: 4.2,
    skin: [{ skin: { kind: 'punched', wall: '#d8cdb5', finish: 'stone', module: 2.4, win: [1.4, 2.2], sill: 0.8, reveal: 0.3, frame: '#5b5f63', glass: DARK } }],
    roof: { parapet: 1.2, coping: '#c9bea6' },
  },
  // El-Wak Stadium (the armed forces' ground). ref: Commons "El Wak Stadium.jpg" (Macabe5387, CC BY-SA 4.0, 2017): a long
  // low stand under a flat roof on slim columns, a two-storey white pavilion (boxes and press) on its middle; the track
  // and pitch are terrain. The Open Buildings heights (36 m) are guesses for "stadium"; the stands are low.
  {
    id: 'w546056473', name: 'El-Wak Stadium', floors: 2, groundH: 4.0, floorH: 3.5,
    skin: [{ skin: { kind: 'open', module: 6.0, colW: 0.35, colour: '#d6d6d2', fascia: 0.9, fasciaColour: '#ecebe7' } }],
    parts: [{ rect: [0, 3, 26, 9], floors: [2, 3], base: 2,
      skin: [{ skin: { kind: 'ribbon', band: '#f1f0ec', finish: 'render', glassH: 1.8, sill: 0.9, module: 1.8, mullion: '#6a7074', glass: DARK, bandD: 0.2 } }],
      roof: { parapet: 0.8, coping: '#e6e5e0' } }],
    roof: { parapet: 0.3, coping: '#ecebe7' },
  },
  ...['w598559587', 'w546056479', 'w598559583', 'w598559581', 'w598559579'].map((id): HeroSpec => ({
    id, name: 'El-Wak Stadium', floors: 2, groundH: 4.0, floorH: 3.0,
    skin: [{ skin: { kind: 'open', module: 6.0, colW: 0.3, colour: '#d6d6d2', fascia: 0.7, fasciaColour: '#ecebe7' } }],
    roof: { parapet: 0.3, coping: '#ecebe7' },
  })),
  // The Bank Hospital's annex, Second Shippi Close. ref: Street View Aug 2024 (5.58332,-0.16116 h228): five storeys of
  // grey panels with slot windows in white frames, a bay of glass framed in the hospital's amber on the left, glass
  // round the right-hand corner (the lettering left out); the height data's 30 m runs high.
  {
    id: 'ob@6508.7,-2977.2', name: 'The Bank Hospital Annex', floors: 5, groundH: 4.5, floorH: 3.8,
    skin: [{ skin: { kind: 'punched', wall: '#8e9399', finish: 'acp', module: 3.2, win: [2.2, 0.45], sill: 1.4, reveal: 0.1, frame: '#f2f2ef', glass: DARK, surround: { w: 0.15, d: 0.06, colour: '#f2f2ef' } } }],
    parts: [
      { anchor: { side: { facing: 48, spread: 60 }, at: 0.2, w: 9, d: 1.0, out: 0.4 }, floors: [0, 4],
        skin: [{ skin: { kind: 'frame', frame: '#e3a52a', finish: 'acp', module: 9, colW: 0.9, colD: 0.2, slabH: 0.5, slabD: 0.05, recess: 0.2,
          infill: { kind: 'curtain', module: 1.0, mullion: '#d9dde1', mullionW: 0.06, glass: { tint: '#3d5f80', refl: 0.5 } } } }], roof: { parapet: 1.2, coping: '#e3a52a' } },
      { anchor: { side: { facing: 48, spread: 60 }, at: 0.88, w: 6, d: 4, out: 0.1 }, floors: [0, 4],
        skin: [{ skin: { kind: 'curtain', module: 1.0, mullion: '#d9dde1', mullionW: 0.06, glass: { tint: '#3d5f80', refl: 0.5 } } }], roof: { parapet: 1.2, coping: '#8e9399' } },
    ],
    roof: { parapet: 1.2, coping: '#8e9399' },
  },
  // The flats on Second Cantonments Close. ref: Street View 24 Second Cantonments Close Aug 2024 (5.58150,-0.17938 h275):
  // about seven storeys of white render round a beige strip up the middle, balconies with glass rails, a white fascia at
  // the top; the height data's 46 m runs high.
  {
    ...flats('ob@4457.6,-3136.7', '', 7),
    parts: [{ anchor: { side: 'longest', at: 0.5, w: 4, d: 3, out: 0.3 }, floors: [0, 6],
      skin: [{ skin: { kind: 'punched', wall: '#cdb89a', finish: 'render', module: 2.0, win: [0.8, 1.4], sill: 1.0, reveal: 0.12, frame: '#5b5f63', glass: DARK } }], roof: { parapet: 1.4, coping: '#cdb89a' } }],
  },
  // The cream flats at 15 Abokobi Road and their neighbour. ref: Street View Aug 2024 (5.58642,-0.16621 h345): about ten
  // storeys of cream render, stacks of rounded balconies on the east side, the top floors stepping back.
  {
    ...flats('w428159474', '', 10, '#e9dfc6'),
    tiers: [{ floors: [0, 8] }, { floors: [9, 9], inset: 2.5 }],
    balconies: [{ sides: 'E', floors: [1, 8], every: 1, w: 1, depth: 1.6, slab: '#e9dfc6', rail: 'glass', railColour: '#c8cdd1' }],
  },
  flats('w428159473', '', 8, '#e9dfc6'),
  // The unfinished block building at 31 Fifth Circular Road (Crystal Court). ref: Street View Aug 2024 (5.58367,-0.16638
  // h275): about eight storeys of bare grey blockwork with openings, the balcony slabs out; the height data's 29 to 32 m
  // about right. Open Buildings splits it in two.
  ...['ob@5917.5,-2892.2', 'ob@5892.7,-2889.3'].map((id): HeroSpec => ({
    id, floors: 8, groundH: 3.8, floorH: 3.2,
    skin: [{ skin: { kind: 'punched', wall: '#8f8b84', finish: 'concrete', module: 3.0, win: [1.4, 1.5], sill: 0.9, reveal: 0.2, frame: '#3a3c3e', glass: { tint: '#1d1f21', refl: 0.05 } } }],
    balconies: [{ sides: 'longest', floors: [1, 7], every: 2, w: 1, depth: 1.4, slab: '#9b978f', rail: 'solid', railColour: '#8f8b84' }],
    roof: { parapet: 0, deck: '#8d887f' },
  })),
];

const area: HeroArea = { id: 'cantonments', name: 'Cantonments', bounds: [4400, -4650, 7800, -1400], specs };
export default area;
