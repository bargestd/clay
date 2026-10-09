// East Legon, Shiashie and the Spintex end (M5 Track B, street 5). Inventory and notes: docs/hero/east-legon/. Most of
// it is villas and compounds, which the procedural kernel draws well; the specs here are the apartment towers, the
// hotel, the museum, the mall and the big boxes on Spintex Road. "ref" in each comment says what the spec rests on;
// brands, signs and brand colours are left out.
import type { Glass, HeroArea, HeroSpec, Hex } from '../types';

const DARK: Glass = { tint: '#1f262c', refl: 0.5 };

/** An apartment block: punched windows, stacked balconies with glass rails on the long sides. */
const flats = (id: string, name: string, floors: number, wall: Hex = '#f1f0ec', slab: Hex = wall, every = 2): HeroSpec => ({
  id, ...(name ? { name } : {}), floors, groundH: 3.8, floorH: 3.2,
  skin: [{ skin: { kind: 'punched', wall, finish: 'render', module: 3.0, win: [1.5, 1.6], sill: 0.9, reveal: 0.15, frame: '#5b5f63', glass: DARK } }],
  balconies: [{ sides: 'longest', floors: [1, floors - 1], every, w: 1, depth: 1.4, slab, rail: 'glass', railColour: '#c8cdd1' }],
  roof: { parapet: 1.1, coping: '#dcdad4' },
});

const specs: HeroSpec[] = [
  // The Gallery (Shiashie, by the Tetteh Quarshie interchange). ref: Street View Sept 2024 (5.62637,-0.17169 h133): white
  // apartment towers of nine to twelve storeys, punched windows with air-conditioning units, stacks of balconies with
  // glass rails, a terrace on the roof.
  flats('w741876792', 'The Gallery', 12),
  flats('w741876794', 'The Gallery', 11),
  flats('ob@5366.8,1762.4', 'The Gallery', 10),
  flats('w741876793', 'The Gallery', 9),
  // Oasis Park Residences. ref: Street View Sept 2024 (5.62687,-0.16959 h326): eight storeys of white render, the
  // balconies stacked in projecting frames of terracotta render with glass rails.
  flats('w741163073', 'Oasis Park Residences', 8, '#f1f0ec', '#d98a5f', 1),
  // The apartment block beside Clifton Place. ref: Street View Sept 2024 (5.62664,-0.17171 h37): white, with balconies,
  // under a brown tile hip roof.
  { ...flats('w712906986', 'Clifton Place Apartments', 7), roof: { parapet: 0, hip: { pitch: 0.35, overhang: 0.6, colour: '#7a4a3a', finish: 'tile' } } },
  // Mensvic Grand Hotel, Lome Street. ref: Street View Lome St Sept 2024 (5.63669,-0.17192 h338): seven storeys of tan
  // render striped with terracotta bands at every floor, a stack of round balconies on the corner, dark glass in a dark
  // frame up the stair, a pergola on the roof.
  {
    id: 'w1272181539', name: 'Mensvic Grand Hotel', floors: 7, groundH: 4.2, floorH: 3.3,
    skin: [{ skin: { kind: 'punched', wall: '#d9c4a2', finish: 'render', module: 3.0, win: [1.3, 1.6], sill: 0.9, reveal: 0.15, frame: '#4b3f36', glass: DARK, ledge: { d: 0.08, h: 0.35, colour: '#b5653f' } } }],
    balconies: [{ sides: 'shortest', floors: [1, 6], every: 3, w: 1, depth: 1.6, slab: '#e3d2b4', rail: 'solid', railColour: '#e3d2b4' }],
    roof: { parapet: 1.0, coping: '#b5653f' },
  },
  // Despite Automobile Museum. ref: Commons "Despite Automobile Museum.jpg" (Juapa Home, CC0, 2026): three storeys of
  // glass behind close white fins, a deep red band along the roof, a corner pavilion of blue glass; a lawn in front.
  {
    id: 'w1193024102', name: 'Despite Automobile Museum', floors: 3, groundH: 5.5, floorH: 4.5,
    skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#e9e9e6', glass: { tint: '#4c6e86', refl: 0.5 }, fins: { every: 1, depth: 0.7, w: 0.45, colour: '#f2f2ef' } } }],
    roof: { parapet: 1.8, coping: '#a3262a' },
  },
  // A&C Mall. ref: Commons "A&C Mall- East Legon.jpg" (Jeremiahthegr8, CC BY 4.0, 2024, from the air): white blocks of
  // shops and offices round a car park, under red hip roofs almost covered in solar panels.
  {
    id: 'w177953977', name: 'A&C Mall', floors: 3, groundH: 4.5, floorH: 3.8,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#5d6266', glass: { tint: '#33424d', refl: 0.35, lit: 'always' } } },
      { skin: { kind: 'ribbon', band: '#f1f0ec', finish: 'render', glassH: 1.8, sill: 0.9, module: 1.8, mullion: '#6a7074', glass: DARK, bandD: 0.2 } },
    ],
    roof: { parapet: 0, hip: { pitch: 0.25, overhang: 0.8, colour: '#2c3644', finish: 'metal' } },
  },
  // The furniture store on Spintex Road. ref: Street View Spintex Rd Aug 2024 (5.63321,-0.13754 h19): a windowless box
  // of three tall storeys clad in panels (its brand red and signs left out: neutral grey here), a glazed entrance.
  {
    id: 'ob@9140.7,2619.5', floors: 3, groundH: 5.0, floorH: 4.6,
    skin: [{ skin: { kind: 'solid', wall: '#9a9ea2', finish: 'acp', panel: [3.0, 1.5], joint: '#86898c' } }],
    roof: { parapet: 1.2, coping: '#86898c' },
  },
  // The office block on Boundary Road (the "60 m tower on Ange Hill Street" of the first pass). ref: Street View Boundary
  // Road Sept 2024 (5.62825,-0.17115 h352): about nine storeys, the west half grey-brown tile with punched windows, the
  // east half a face of blue glass, a white pier at the east corner; the height data's 60 m is too high.
  {
    id: 'w1431912227', floors: 9, groundH: 4.2, floorH: 3.4,
    skin: [{ skin: { kind: 'punched', wall: '#8f857c', finish: 'tile', module: 2.4, win: [1.5, 1.6], sill: 0.9, reveal: 0.12, frame: '#e9e9e6', glass: DARK } }],
    parts: [{ anchor: { side: 'S', at: 0.72, w: 14, d: 8, out: 0.3 }, floors: [0, 8],
      skin: [{ skin: { kind: 'curtain', module: 1.4, mullion: '#9aa7b2', mullionW: 0.08, glass: { tint: '#2f6db8', refl: 0.55 } } }], roof: { parapet: 1.2, coping: '#e9e9e6' } }],
    roof: { parapet: 1.2, coping: '#e9e9e6' },
  },
  // The block at 36 Garden Road by A&C Mall (the "towers near the Despite museum" of the first pass). ref: Street View
  // Sept 2024 (5.64261,-0.15204 h342): five storeys, two of shops behind a dark band, three of flats in charcoal render
  // with a lighter middle and balconies with black rails; the height data's 33 to 40 m is far too high. The second
  // footprint is its back.
  ...['w1194104113', 'w1194104136'].map((id): HeroSpec => ({
    id, floors: 5, groundH: 4.2, floorH: 3.3,
    skin: [{ floors: [1, 1], skin: { kind: 'ribbon', band: '#3a3c3f', finish: 'render', glassH: 2.0, sill: 0.6, module: 2.0, mullion: '#2a2c2e', glass: DARK, bandD: 0.4 } },
      { skin: { kind: 'punched', wall: '#45484c', finish: 'render', module: 3.0, win: [1.4, 1.5], sill: 0.9, reveal: 0.15, frame: '#2a2c2e', glass: DARK } }],
    ground: { skin: [{ skin: { kind: 'curtain', module: 2.4, mullion: '#2a2c2e', mullionW: 0.2, glass: DARK } }] },
    balconies: [{ sides: 'longest', floors: [2, 4], every: 3, w: 1, depth: 1.2, slab: '#3a3c3f', rail: 'bars', railColour: '#1d1e20' }],
    roof: { parapet: 1.0, coping: '#3a3c3f' },
  })),
  // The unfinished frame off Spintex Road behind the containers (the "twin towers" of the first pass: Open Buildings
  // found it twice). ref: Street View Spintex Road Aug 2024 (5.62832,-0.14917 h337): a bare concrete frame of about ten
  // storeys, open floors on columns; the height data's 43 to 45 m runs high.
  ...['ob@7826.9,2063.9', 'ob@7823.3,2045.6'].map((id): HeroSpec => ({
    id, floors: 10, groundH: 4.0, floorH: 3.3,
    skin: [{ skin: { kind: 'frame', frame: '#a9a398', finish: 'concrete', module: 5, colW: 0.5, colD: 0.05, slabH: 0.35, slabD: 0.3, recess: 4.0, infill: { kind: 'solid', wall: '#6f6a62', finish: 'concrete' } } }],
    ground: { skin: [{ skin: { kind: 'frame', frame: '#a9a398', finish: 'concrete', module: 5, colW: 0.5, colD: 0.05, slabH: 0.35, slabD: 0.3, recess: 4.0, infill: { kind: 'solid', wall: '#6f6a62', finish: 'concrete' } } }] },
    roof: { parapet: 0, deck: '#8d887f' },
  })),
  // The office building at 80 Spintex Road (a GCB branch on its ground floor). ref: Street View Aug 2024 (5.63264,-0.13890
  // h158): seven storeys, two wings with rounded ends in bands of blue glass and mauve cladding, round a dark grey middle
  // with square white-framed windows (the signs left out).
  {
    id: 'w692395003', floors: 7, groundH: 4.5, floorH: 3.6,
    skin: [{ skin: { kind: 'ribbon', band: '#b8a3b4', finish: 'acp', glassH: 2.0, sill: 0.8, module: 1.5, mullion: '#3d5f8a', glass: { tint: '#2f6db8', refl: 0.55 }, bandD: 0.1 } }],
    parts: [{ anchor: { side: { facing: 338, spread: 60 }, at: 0.5, w: 14, d: 6, out: 0.1 }, floors: [1, 6],
      skin: [{ skin: { kind: 'punched', wall: '#4d5155', finish: 'acp', module: 3.0, win: [1.4, 1.4], sill: 1.0, reveal: 0.15, frame: '#f2f2ef', glass: DARK, surround: { w: 0.18, d: 0.08, colour: '#f2f2ef' } } }],
      roof: { parapet: 1.0, coping: '#4d5155' } }],
    roof: { parapet: 1.0, coping: '#9a8798' },
  },
  // Radford University College, Lagos Avenue. ref: a visitor's photo sphere on Lagos Avenue (5.63768,-0.17136 h300, look
  // only): about eight storeys of blue glass between tall orange piers, beside a white block of punched windows; the
  // height data's 28 to 35 m about right.
  {
    id: 'ob@5363.0,3081.7', name: 'Radford University College', floors: 8, groundH: 4.5, floorH: 3.6,
    skin: [{ skin: { kind: 'curtain', module: 1.6, mullion: '#d9dde1', mullionW: 0.1, glass: { tint: '#3a7cc4', refl: 0.5 },
      fins: { every: 3, depth: 0.6, w: 0.5, colour: '#e0702a', above: 1.5 } } }],
    roof: { parapet: 1.2, coping: '#f1f0ec' },
  },
  {
    id: 'ob@5377.7,3116.6', floors: 7, groundH: 4.5, floorH: 3.4,
    skin: [{ skin: { kind: 'punched', wall: '#eceae4', finish: 'render', module: 2.8, win: [1.4, 1.5], sill: 0.9, reveal: 0.15, frame: '#5b5f63', glass: DARK } }],
    roof: { parapet: 1.1, coping: '#dcdad4' },
  },
];

const area: HeroArea = { id: 'east-legon', name: 'East Legon', bounds: [4650, 1430, 9980, 5100], specs };
export default area;
