// Airport City (M5 Track B, street 1): Liberation Road to the Airport Bypass, Airport Road (the Marriott) to South
// Liberation Link. Inventory and map: docs/hero/airport-city/; reference notes per building (what was seen, where,
// how sure): docs/hero/airport-city/notes.md. Floors are counted from Street View and photos; "ref" in each comment
// says what the spec rests on.
import type { CurtainSkin, Glass, HeroArea, HeroSpec, Hex } from '../types';

// glass and metal seen across the district
const BLUE: Glass = { tint: '#2c63a6', refl: 0.6 };              // reflective blue (CBG, NIB, UMB)
const BLUE_SOFT: Glass = { tint: '#3a6f9c', refl: 0.5 };
const DARK: Glass = { tint: '#26323b', refl: 0.4 };
const GREEN: Glass = { tint: '#4f8a72', refl: 0.42 };
const OFFICE_WIN: Glass = { tint: '#2f4656', refl: 0.38 };
const ALU = '#aab3bb', ALU_DARK = '#4a4f55', WHITE_ACP = '#eeeeec';

const blueCurtain = (module = 1.4, glass: Glass = BLUE): CurtainSkin =>
  ({ kind: 'curtain', module, mullion: '#a1b3c4', mullionW: 0.05, mullionD: 0.06, transom: 1.95, glass });

// common typologies for the second pass (satellite-led, low confidence unless the comment says otherwise)
const officeBlock = (id: string, name: string, floors: number, band: Hex, glass: Glass, extra: Partial<HeroSpec> = {}): HeroSpec => ({
  id, name, floors, groundH: 4.5, floorH: 3.6,
  skin: [{ skin: { kind: 'ribbon', band, finish: 'acp', glassH: 2.0, sill: 0.9, module: 1.6, mullion: '#5f6468', glass, bandD: 0.15 } }],
  roof: { parapet: 1.1, plant: [{ w: Math.min(10, floors * 2), d: 6, h: 3 }] }, ...extra,
});
const flatBlock = (id: string, name: string, floors: number, wall: Hex, extra: Partial<HeroSpec> = {}): HeroSpec => ({
  id, name, floors, groundH: 4.0, floorH: 3.2,
  skin: [{ skin: { kind: 'punched', wall, finish: 'render', module: 3.2, win: [1.5, 1.5], sill: 0.9, reveal: 0.16, frame: '#4b4f53', glass: OFFICE_WIN, lights: 2 } }],
  roof: { parapet: 1.0 }, ...extra,
});
const metalShed = (id: string, name: string, h: number, wall: Hex, extra: Partial<HeroSpec> = {}): HeroSpec => ({
  id, name, floors: 1, groundH: h,
  skin: [{ floors: [0, 0], skin: { kind: 'solid', wall, finish: 'ribbed' } }],
  roof: { parapet: 0.8, coping: '#9ea3a8', deck: '#a7abae' }, ...extra,
});
const shade = (id: string, name: string, h: number, roof: Hex): HeroSpec => ({
  id, name, floors: 1, groundH: h,
  skin: [{ floors: [0, 0], skin: { kind: 'open', module: 6, colW: 0.3, colour: '#8d9297', fascia: 0.6, fasciaColour: roof } }],
  roof: { parapet: 0, deck: roof },
});
// Airport Residential: pitched-roof houses go through the procedural kernel with their real roof, colours and height;
// flat-roofed villas and apartment blocks are authored
const tileHouse = (id: string, name: string, floors: number, roofColour: Hex, wall: Hex, roof: 'hip' | 'gable' = 'hip'): HeroSpec => ({
  id, name, floors, groundH: 3.3, floorH: 3.1, skin: [], procedural: { roof, roofMat: 'tile', roofColour, wall, pitch: 0.42 },
});
const villa = (id: string, name: string, floors: number, wall: Hex, extra: Partial<HeroSpec> = {}): HeroSpec => ({
  id, name, floors, groundH: 3.6, floorH: 3.2,
  skin: [{ skin: { kind: 'punched', wall, finish: 'render', module: 3.4, win: [2.0, 1.8], sill: 0.7, reveal: 0.14, frame: '#3b3f43', glass: { tint: '#2f3e48', refl: 0.4, lit: 'busy' }, lights: 2 } }],
  roof: { parapet: 1.0, coping: '#d9d6cf' }, ...extra,
});
const estateBlock = (id: string, floors: number, extra: Partial<HeroSpec> = {}): HeroSpec => ({
  id, name: 'Apartment estate, Drake Close', floors, groundH: 3.4, floorH: 3.1,
  skin: [{ skin: { kind: 'punched', wall: '#ebe3cf', finish: 'render', module: 3.0, win: [1.6, 1.6], sill: 0.9, reveal: 0.15, frame: '#5a5e62', glass: { tint: '#33434e', refl: 0.35, lit: 'busy' }, lights: 2 } }],
  roof: { parapet: 1.0, coping: '#e0d8c3', deck: '#c9c2b0', plant: floors >= 4 ? [{ w: 3.5, d: 3, h: 2.8, colour: '#e8e0cc' }] : undefined }, ...extra,
});

const siteFrame = (id: string, floors: number): HeroSpec => ({
  id, name: 'Construction site (Airport City north)', floors, groundH: 4.5, floorH: 3.8,
  skin: [{ floors: [0, 30], skin: { kind: 'frame', frame: '#a8a296', finish: 'concrete', module: 7, colW: 0.6, colD: 0.05, slabH: 0.35, slabD: 0.15, recess: 5,
    infill: { kind: 'solid', wall: '#6a655d', finish: 'concrete' } } }],
  roof: { parapet: 0, antennas: { n: 6, h: 2.2 } },
});

const specs: HeroSpec[] = [
  // #1 "Atlantic Towers" (OSM name). ref: Street View Liberation Rd, Aug 2024, three views.
  {
    id: 'w400795311', name: 'Atlantic Towers', floors: 16, groundH: 5, floorH: 3.75,
    tiers: [
      { floors: [0, 1], cap: { d: 2.4, h: 0.45, colour: '#ecebe7' } },
      { floors: [2, 15], cap: { d: 1.1, h: 0.5, colour: '#e3e3e0' } },
    ],
    skin: [
      { floors: [0, 1], skin: { kind: 'curtain', module: 2.6, mullion: ALU_DARK, mullionW: 0.09, glass: { tint: '#7f97a3', refl: 0.2, lit: 'always' } } },
      // the south end is a silver-grey curtain wall with vertical fins (Liberation Rd 5.60243,-0.17804 h60, Aug 2024)
      { sides: 'S', skin: { kind: 'curtain', module: 1.5, mullion: '#b8bec4', mullionW: 0.08, glass: { tint: '#5d7f9a', refl: 0.5 },
        fins: { every: 1, depth: 0.28, w: 0.09, colour: '#c3c8cd' } } },
      { skin: { kind: 'punched', wall: '#c8ccd0', finish: 'acp', module: 3.1, win: [1.3, 1.95], perModule: 2, sill: 0.85, reveal: 0.1, frame: '#3a4046', glass: { tint: '#2d4a66', refl: 0.48 }, sillBox: false } },
    ],
    parts: [
      // the west third of the south end keeps the grey cladding (Liberation Rd 5.60195,-0.17855 h27 fov 22, Aug 2024)
      { anchor: { side: 'S', at: 0.17, w: 10, d: 9, out: 0.15 }, floors: [2, 15],
        skin: [{ skin: { kind: 'punched', wall: '#c8ccd0', finish: 'acp', module: 3.1, win: [1.3, 1.95], perModule: 2, sill: 0.85, reveal: 0.1, frame: '#3a4046', glass: { tint: '#2d4a66', refl: 0.48 }, sillBox: false } }], roof: { parapet: 1.2 } },
      // the glass blade rising past the roof at the south-west corner
      { anchor: { side: 'S', at: 0.5, w: 7, d: 1.2, out: 0.3 }, floors: [16, 16], floorH: 6, base: 16, skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#b8bec4', glass: { tint: '#5d7f9a', refl: 0.5, rooms: false } } }], roof: { parapet: 0 } },
    ],
    roof: { parapet: 1.2, plant: [{ w: 14, d: 9, h: 3.8, at: [-6, 0] }] },
  },

  // #3 Consolidated Bank Ghana HQ. ref: Street View N Liberation Link Aug 2024; Commons "Airport City Accra.jpg".
  {
    id: 'w343681376', name: 'Consolidated Bank Ghana HQ', floors: 13, groundH: 5, floorH: 3.8,
    skin: [
      { floors: [0, 1], skin: { kind: 'ribbon', band: WHITE_ACP, finish: 'acp', glassH: 2.6, sill: 0.8, module: 1.4, mullion: '#9aa8b4', glass: BLUE, bandD: 0.12 } },
      { skin: blueCurtain(1.4) },
    ],
    roof: { parapet: 1.4, coping: '#9fb1c2', plant: [{ w: 12, d: 7, h: 3.5 }] },
  },
  // #91 CBG's two-storey podium wing towards N Liberation Link, with the arched portico. ref: as #3.
  {
    id: 'ob@4734.9,-1144.8', name: 'Consolidated Bank Ghana HQ, podium', floors: 2, groundH: 5, floorH: 4.4,
    skin: [{ skin: { kind: 'ribbon', band: WHITE_ACP, finish: 'acp', glassH: 2.6, sill: 0.8, module: 1.4, mullion: '#9aa8b4', glass: BLUE, bandD: 0.12 } }],
    ground: { arcade: [{ sides: 'S', at: 0.5, w: 13, floors: 2, module: 4.3, depth: 3.2, colW: 0.75, colour: '#f3f1ec', arch: true }] },
    roof: { parapet: 1.0, coping: '#f1f0ec' },
  },

  // #4 One Airport Square. ref: Street View Feb 2016 (two sides), Commons photos. Plates step out ~0.45 m a floor.
  {
    id: 'w374926578', name: 'One Airport Square', floors: 10, groundH: 5.5, floorH: 4.3,
    tiers: [
      { floors: [0, 0] },
      ...Array.from({ length: 9 }, (_, k) => ({ floors: [k + 1, k + 1] as [number, number], inset: -0.45 * k })),
    ],
    skin: [
      { floors: [0, 0], skin: { kind: 'solid', wall: '#8e9091', finish: 'louvre' } },
      { skin: { kind: 'diagrid', colour: '#bdb5a6', finish: 'concrete', module: 4.6, slabH: 0.75, slabD: 0.7, strut: 0.5, recess: 2.4, lean: 0.45,
        infill: { kind: 'curtain', module: 1.5, mullion: '#454b50', mullionW: 0.06, mullionD: 0.08, glass: { tint: '#5d737c', refl: 0.32, roomPanes: 3 } } } },
    ],
    roof: { parapet: 1.1, deck: '#8f9a84', plant: [{ w: 16, d: 10, h: 3.2 }] },
  },

  // #2 Empire Business Centre (Google label). ref: Street View Airport Bypass Aug 2024 (east face); satellite.
  {
    id: 'w523334752', name: 'Empire Business Centre', floors: 13, groundH: 4.5, floorH: 3.8,
    skin: [
      { floors: [0, 1], skin: { kind: 'solid', wall: '#6e6460', finish: 'stone' } },
      { floors: [12, 12], skin: { kind: 'curtain', module: 1.5, mullion: '#2c3136', glass: DARK } },
      { skin: { kind: 'punched', wall: '#e5e6e4', finish: 'acp', module: 1.7, win: [0.55, 2.3], perModule: 2, sill: 0.6, reveal: 0.12, frame: '#dadada', glass: DARK, sillBox: false } },
    ],
    parts: [
      { anchor: { side: 'E', at: 0.35, w: 21, d: 1.5, out: 1.3 }, floors: [3, 8],
        skin: [{ skin: { kind: 'ribbon', band: '#8a8d91', finish: 'acp', glassH: 1.7, sill: 1.0, module: 2.6, mullion: '#3d4247', glass: DARK, bandD: 0.15 } }], roof: { parapet: 0 } },
    ],
    roof: { parapet: 1.2, plant: [{ w: 12, d: 10, h: 3.5 }] },
  },

  // #6 National Investment Bank tower. ref: Street View N Liberation Link Aug 2024; Commons "Airport City, Accra Ghana.jpg".
  {
    id: 'w163072386', name: 'National Investment Bank', floors: 13, groundH: 5, floorH: 3.8,
    tiers: [{ floors: [0, 1] }, { floors: [2, 12], inset: 1.2 }],
    skin: [
      { floors: [0, 1], skin: { kind: 'punched', wall: '#f3f1ec', finish: 'render', module: 4.2, win: [1.6, 2.4], sill: 0.7, reveal: 0.2, frame: '#5a6672', glass: { tint: '#45627a', refl: 0.35 } } },
      { skin: blueCurtain(1.3) },
    ],
    ground: { arcade: [
      { sides: 'S', floors: 2, module: 4.2, depth: 3.0, colW: 0.6, colour: '#f4f2ee', arch: true },
      { sides: 'W', floors: 2, module: 4.2, depth: 3.0, colW: 0.6, colour: '#f4f2ee', arch: true },
    ] },
    roof: { parapet: 1.3, coping: '#a1b3c4' },
  },

  // #8 Telecel Ghana HQ. ref: user photosphere at the HQ; Commons "Airport City Accra.jpg".
  {
    id: 'w163072383', name: 'Telecel Ghana HQ', floors: 12, groundH: 5.5, floorH: 3.9, round: 4,
    skin: [
      { skin: { kind: 'ribbon', band: '#f1f1ef', finish: 'acp', glassH: 2.5, sill: 0.95, module: 1.5, mullion: '#8d98a2', glass: { tint: '#2f6aa1', refl: 0.5 }, bandD: 0.28 } },
    ],
    roof: { parapet: 1.5, coping: '#e9e9e7', plant: [{ w: 9, d: 7, h: 3.2 }] },
  },

  // #11 Atlantic Tower (the crescent). ref: Commons "UMB Head Office.png"; Street View through trees, Aug 2024.
  {
    id: 'w400795306', name: 'Atlantic Tower', floors: 7, groundH: 4.5, floorH: 3.5,
    skin: [{ skin: { kind: 'punched', wall: '#c3adb0', finish: 'render', module: 3.2, win: [1.9, 1.6], sill: 0.9, reveal: 0.16, frame: '#3a3a3c', glass: OFFICE_WIN, lights: 2 } }],
    roof: { parapet: 1.1, coping: '#b49ea1' },
  },

  // #26 UMB Head Office (round). ref: Commons "UMB Head Office.png".
  {
    id: 'ob@4700.6,-696.3', name: 'UMB Head Office', floors: 11, groundH: 5, floorH: 3.8,
    skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#6f8fae', mullionW: 0.06, glass: { tint: '#2b6cb0', refl: 0.58 },
      fins: { every: 4, depth: 0.9, w: 0.35, colour: '#8b2d3b', above: 5.5 } } }],
    roof: { parapet: 1.0, coping: '#7d2a36' },
  },

  // #7 Stanbic Heights, main block ("Icon House" in OSM). ref: Street View N Liberation Link 5.59965,-0.17814 h120 fov 45
  // (north-west) and 5.59951,-0.17740 h225 (east), Aug 2024; satellite. A curved bay in the middle of the north face with
  // stacked balconies under a white steel sail on an inclined mast, a vertical sign blade, beige render wings with a
  // ledge at every floor, a taupe east box with paired windows and a blue glass slot, a glazed set-back top floor.
  {
    id: 'w343681373', name: 'Stanbic Heights', floors: 11, groundH: 5, floorH: 3.5,
    tiers: [{ floors: [0, 9] }, { floors: [10, 10], inset: 1.6 }],
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.8, mullion: '#4b4f53', glass: { tint: '#8ea2aa', refl: 0.18, lit: 'always' } } },
      { floors: [10, 10], skin: { kind: 'curtain', module: 1.6, mullion: '#3b4147', glass: { tint: '#33505f', refl: 0.45 } } },
      { sides: { facing: 35, spread: 12 }, skin: { kind: 'punched', wall: '#9d9381', finish: 'render', module: 4.2, win: [1.5, 1.7], perModule: 2, sill: 0.8, reveal: 0.2, frame: '#2f3337', glass: { tint: '#2f4656', refl: 0.4 }, ledge: { d: 0.25, h: 0.18 } } },
      { skin: { kind: 'punched', wall: '#ddcfb4', finish: 'render', module: 3.2, win: [1.8, 1.6], sill: 0.85, reveal: 0.2, frame: '#e6e6e4', glass: { tint: '#3d5566', refl: 0.38 }, lights: 2, ledge: { d: 0.45, h: 0.2, colour: '#e6dac3' } } },
    ],
    parts: [
      // the curved bay with its balconies, and the sail above it
      { anchor: { side: 'N', at: 0.5, w: 20, d: 8, out: 4 }, round: 9.5, floors: [1, 10],
        skin: [{ skin: { kind: 'punched', wall: '#e1d4ba', finish: 'render', module: 2.6, win: [1.8, 2.1], sill: 0.5, reveal: 0.15, frame: '#d9d9d7', glass: { tint: '#3d5566', refl: 0.4 } } }],
        balconies: [{ every: 1, w: 1, depth: 1.25, slab: '#ece3d1', rail: 'glass', railColour: '#e8e8e8' }],
        roof: { parapet: 1.0, sail: { side: 'N', w: 18, d: 9, out: 10, h: 2.2, rise: 5.5, colour: '#f1f2f2' } } },
      // the blue glass slot beside the east box
      { anchor: { side: { facing: 35, spread: 12 }, at: 0.1, w: 3.2, d: 3, out: 0.25 }, floors: [0, 10],
        skin: [{ floors: [0, 40], skin: { kind: 'curtain', module: 1.6, mullion: '#2d4a6a', glass: { tint: '#2c63a6', refl: 0.55 } } }], roof: { parapet: 0.6 } },
    ],
    blades: [{ side: 'N', at: 0.18, floors: [2, 9], w: 1.6, d: 3.5, colour: '#f2f2f0' }],
    roof: { parapet: 1.1, deck: '#8f8b83', plant: [{ w: 9, d: 6, h: 3.2, at: [-12, -6] }] },
  },
  // #40 Stanbic Heights annex along N Liberation Link. ref: Street View 5.59965,-0.17814 h125 (Aug 2024), satellite.
  // A dark brown stone retaining wall raises it and its forecourt; cream render with grey glazing, a sloped glass
  // canopy over the top-floor terrace.
  {
    id: 'w343681374', name: 'Stanbic Heights annex', floors: 4, groundH: 4.5, floorH: 3.8, plinth: 3.5,
    plinthWall: { colour: '#5a4636', finish: 'stone' },
    skin: [{ skin: { kind: 'ribbon', band: '#e6dcc8', finish: 'render', glassH: 2.1, sill: 0.9, module: 2.0, mullion: '#6b7176', glass: { tint: '#56656e', refl: 0.32 }, bandD: 0.15 } }],
    ground: { terrace: [{ sides: { facing: 28, spread: 20 }, d: 6, wall: '#5a4636', rail: '#d9d9d9' }] },
    roof: { parapet: 1.1, coping: '#e2d8c4', canopy: { overhang: 2.6, rise: 1.2, t: 0.25, colour: '#8d9297', h: 2.8 } },
  },

  // #10 Ibis Styles. ref: Street View Liberation Rd Aug 2024 (west face, zoomed).
  {
    id: 'w400795310', name: 'Ibis Styles Accra Airport', floors: 13, groundH: 5, floorH: 3.3,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#2f3133', glass: { tint: '#8ea3ab', refl: 0.15, lit: 'always' } } },
      { skin: { kind: 'mosaic', module: 1.0, rows: 1, stagger: true, colours: ['#e9e9e7', '#d2d3d4', '#d2d3d4', '#b3b5b7', '#8d9093', '#5f6265'], finish: 'acp',
        windows: { every: 4, stagger: true, w: 1.0, h: 1.35, sill: 0.85, frame: '#2b2b2b', glass: { tint: '#2a3238', refl: 0.3 } } } },
    ],
    ground: { canopies: [{ sides: 'E', at: 0.5, w: 10, depth: 3.5, h: 4.2, colour: '#8cc63f', posts: false }] },
    roof: { parapet: 1.0, coping: '#d4d5d6', plant: [{ w: 10, d: 6, h: 3 }] },
  },
  // #24 the Ibis annex. ref: satellite and the same views.
  {
    id: 'ob@4670.0,-955.9', name: 'Ibis Styles annex', floors: 9, groundH: 5, floorH: 3.3,
    skin: [{ skin: { kind: 'mosaic', module: 1.0, rows: 1, stagger: true, colours: ['#e9e9e7', '#d2d3d4', '#b3b5b7', '#8d9093', '#5f6265'], finish: 'acp',
      windows: { every: 4, stagger: true, w: 1.0, h: 1.35, sill: 0.85, frame: '#2b2b2b', glass: { tint: '#2a3238', refl: 0.3 } } } }],
    roof: { parapet: 1.0 },
  },

  // #20 Accra Marriott Hotel. ref: Street View Liberation Rd roundabout Aug 2024 (through trees).
  {
    id: 'w400795308', name: 'Accra Marriott Hotel', floors: 7, groundH: 5.5, floorH: 3.6,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#4b4c4a', glass: { tint: '#8ea0a6', refl: 0.2, lit: 'always' } } },
      { skin: { kind: 'frame', frame: '#cfbb9c', finish: 'stone', module: 3.6, colW: 0.75, colD: 0.35, slabH: 0.9, slabD: 0.06,
        infill: { kind: 'curtain', module: 1.2, mullion: '#5b5f5f', glass: { tint: '#3f5058', refl: 0.35 } } } },
    ],
    roof: { parapet: 0.8, canopy: { overhang: 3.2, rise: 1.6, t: 0.6, colour: '#5d5650', h: 1.8 } },
  },

  // #33 Marina Mall and its tower. ref: Street View Airport Bypass Aug 2024; Commons "Accra Airport city.jpg".
  {
    id: 'w313071709', name: 'Marina Mall', floors: 2, groundH: 5.5, floorH: 5,
    skin: [{ skin: { kind: 'ribbon', band: '#dcdcd9', finish: 'acp', glassH: 3.2, sill: 0.4, module: 2.6, mullion: '#5d6266', glass: { tint: '#5e8578', refl: 0.3, lit: 'always' }, bandD: 0.2 } }],
    parts: [
      { anchor: { side: 'S', at: 0.3, w: 30, d: 19 }, round: 6, floors: [2, 9],
        skin: [{ skin: { kind: 'frame', frame: '#f2f2f0', finish: 'acp', module: 1.6, colW: 0.22, colD: 0.14, slabH: 0.7, slabD: 0.14,
          infill: { kind: 'curtain', module: 1.6, mullion: '#e8e8e8', mullionW: 0.04, glass: GREEN } } }],
        roof: { parapet: 1.2, mast: { h: 12 } } },
      { anchor: { side: 'N', at: 0.8, w: 15, d: 13, out: 2 }, round: 7, floors: [0, 1],
        skin: [{ floors: [0, 1], skin: { kind: 'curtain', module: 1.8, mullion: '#1e2226', glass: { tint: '#1b1f23', refl: 0.5, rooms: false } } }],
        roof: { parapet: 1.5, coping: '#1e2226' } },
    ],
    roof: { parapet: 1.3, deck: '#7f7d78' },
  },

  // #23 CalBank / Société Générale block. ref: Commons "Accra Airport city.jpg" (blue and grey, far right); satellite. Low confidence.
  {
    id: 'w400795307', name: 'CalBank / Société Générale', floors: 9, groundH: 5, floorH: 3.8,
    skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#8b97a2', glass: { tint: '#3b6ea5', refl: 0.48 }, spandrel: { h: 1.0, colour: '#7d8a96' } } }],
    roof: { parapet: 1.2, plant: [{ w: 12, d: 8, h: 3.5 }] },
  },

  // #17 The Palms by Eagles (formerly Holiday Inn). ref: Street View Airport Bypass 5.60060,-0.17560 h275 Aug 2024 (beige
  // through trees); Commons "Airport-City-Accra.jpg" (aerial at night: a cream hotel with two towers). Medium confidence.
  {
    id: 'w163072387', name: 'The Palms by Eagles', floors: 10, groundH: 5, floorH: 3.3,
    skin: [{ skin: { kind: 'punched', wall: '#dcc9a8', finish: 'render', module: 3.6, win: [1.5, 1.6], sill: 0.85, reveal: 0.18, frame: '#5b5048', glass: { tint: '#3a4a52', refl: 0.32, lit: 'busy' }, lights: 2 } }],
    roof: { parapet: 1.1, coping: '#cdb996', plant: [{ w: 8, d: 6, h: 4, colour: '#d6c3a2' }] },
  },
  // #9, #14, #16: the Palms' other wings (Open Buildings footprints). ref: as #17, satellite.
  ...['ob@4839.4,-1063.1', 'ob@4818.7,-1057.8', 'ob@4856.1,-1062.9'].map((id, k): HeroSpec => ({
    id, name: `The Palms by Eagles, wing ${k + 1}`, floors: [12, 11, 10][k], groundH: 5, floorH: 3.3,
    skin: [{ skin: { kind: 'punched', wall: '#dcc9a8', finish: 'render', module: 3.6, win: [1.5, 1.6], sill: 0.85, reveal: 0.18, frame: '#5b5048', glass: { tint: '#3a4a52', refl: 0.32, lit: 'busy' }, lights: 2 } }],
    roof: { parapet: 1.1, coping: '#cdb996' },
  })),

  // #34 Société Générale / Africa World Airlines ("UNA" in OSM). ref: Street View Airport Bypass 5.60220,-0.17563 h250 and
  // 5.60166,-0.17555 h262, Aug 2024. Gold aluminium frames and blue glass bands, a red steel frame on the roof.
  {
    id: 'w343681375', name: 'Société Générale / Africa World Airlines', floors: 5, groundH: 5, floorH: 4.2,
    skin: [{ skin: { kind: 'ribbon', band: '#d6a032', finish: 'acp', glassH: 2.7, sill: 0.7, module: 1.6, mullion: '#2c3e57', glass: { tint: '#2e5f9c', refl: 0.5 }, bandD: 0.3 } }],
    roof: { parapet: 1.2, coping: '#c9952e', plant: [{ w: 2.5, d: 16, h: 8, colour: '#b3202a', screen: true }] },
  },

  // #22 and #15: the round concrete frame and its block, unfinished in Aug 2024. ref: Street View Liberation Rd Aug 2024.
  ...[['ob@4659.9,-886.7', 12], ['ob@4672.7,-853.0', 12]].map(([id, fl]): HeroSpec => ({
    id: id as string, name: 'Unfinished concrete frame (Liberation Rd)', floors: fl as number, groundH: 4.2, floorH: 3.4,
    skin: [{ floors: [0, 30], skin: { kind: 'frame', frame: '#9a948a', finish: 'concrete', module: 5.5, colW: 0.55, colD: 0.05, slabH: 0.32, slabD: 0.2, recess: 4.5,
      infill: { kind: 'solid', wall: '#55514b', finish: 'concrete' } } }],
    roof: { parapet: 0 },
  })),

  // #13 Opeibea House (west of Liberation Rd). ref: Street View Liberation Rd 5.59905,-0.17900 h255, Aug 2024.
  // Stepped 1970s-80s block: beige concrete bands and dark brown strip windows, terraces at the top, a cluster of masts.
  {
    id: 'w157012701', name: 'Opeibea House', floors: 9, groundH: 4.2, floorH: 3.6,
    tiers: [{ floors: [0, 6] }, { floors: [7, 7], inset: 2.2 }, { floors: [8, 8], inset: 4.2 }],
    skin: [{ skin: { kind: 'ribbon', band: '#cbbca6', finish: 'concrete', glassH: 1.45, sill: 1.05, module: 1.6, mullion: '#3b2f27', glass: { tint: '#4a3426', refl: 0.42 }, bandD: 0.22 } }],
    roof: { parapet: 1.0, coping: '#bfae96', antennas: { n: 7, h: 11 } },
  },
  // #21 The Grand Oyeema. ref: same view (right). White slab, punched windows in a grid, an open frame on the roof.
  {
    id: 'w1243174820', name: 'The Grand Oyeema', floors: 10, groundH: 4.5, floorH: 3.4,
    skin: [{ skin: { kind: 'punched', wall: '#efefec', finish: 'render', module: 2.6, win: [1.5, 1.7], sill: 0.85, reveal: 0.15, frame: '#9da3a8', glass: { tint: '#3f5a6c', refl: 0.35 }, lights: 2 } }],
    roof: { parapet: 1.2, crown: { h: 2.6, inset: 0.2, skin: { kind: 'frame', frame: '#f2f2f0', module: 2.6, colW: 0.25, colD: 0.1, slabH: 0.35, slabD: 0.1, infill: { kind: 'solid', wall: '#4b4f53' } } } },
  },
  // #31 Silver Star Tower. ref: Street View Liberation Rd 5.60002,-0.17878 h60, Aug 2024. The OSM footprint is the
  // two-storey showroom; the tower stands on its north-west part with a wider two-storey cap.
  {
    id: 'w163072384', name: 'Silver Star Tower', floors: 2, groundH: 5.5, floorH: 4.5,
    skin: [{ skin: { kind: 'frame', frame: '#f2f2f0', finish: 'acp', module: 6, colW: 0.45, colD: 0.3, slabH: 0.8, slabD: 0.3,
      infill: { kind: 'curtain', module: 2.0, mullion: '#4f5458', glass: { tint: '#7d98a6', refl: 0.25, lit: 'always' } } } }],
    parts: [
      { anchor: { side: 'W', at: 0.3, w: 19, d: 19, out: 0 }, floors: [2, 10], floorH: 3.7,
        skin: [{ skin: { kind: 'frame', frame: '#d7dadc', finish: 'acp', module: 3.2, colW: 0.9, colD: 0.45, slabH: 0.4, slabD: 0.05,
          infill: { kind: 'curtain', module: 1.6, mullion: '#5c6f80', glass: { tint: '#3d6a93', refl: 0.5 } } } }], roof: { parapet: 0 } },
      { anchor: { side: 'W', at: 0.3, w: 23, d: 21, out: 2 }, floors: [11, 12], floorH: 3.7, base: 2,
        skin: [{ skin: { kind: 'ribbon', band: '#e2e4e6', finish: 'acp', glassH: 2.0, sill: 0.8, module: 1.6, mullion: '#5c6f80', glass: { tint: '#3d6a93', refl: 0.5 }, bandD: 0.1 } }],
        roof: { parapet: 0.6, canopy: { overhang: 1.2, t: 0.45, colour: '#e9ebec', h: 0.8 } } },
    ],
    roof: { parapet: 0.9 },
  },

  // #18 (El Padrino, The Lenox). ref: satellite (a slab with a rounded north end, pale roof); low confidence until a
  // street view is found (the internal roads only have 2016 imagery, when it was a site).
  {
    id: 'w1308447520', name: 'El Padrino / The Lenox block', floors: 9, groundH: 5, floorH: 3.6, round: 10,
    skin: [{ skin: { kind: 'ribbon', band: '#eeeeeb', finish: 'acp', glassH: 2.2, sill: 0.9, module: 1.5, mullion: '#6d7780', glass: { tint: '#3b5a73', refl: 0.42 }, bandD: 0.2 } }],
    roof: { parapet: 1.2, coping: '#e6e6e3', plant: [{ w: 10, d: 7, h: 3.5 }] },
  },
  // #46 the big site north of Atlantic Tower: a concrete frame going up in the satellite view.
  {
    id: 'ob@4791.5,-828.3', name: 'Construction site (Airport City north)', floors: 3, groundH: 4.5, floorH: 3.8,
    skin: [{ floors: [0, 30], skin: { kind: 'frame', frame: '#a8a296', finish: 'concrete', module: 7.5, colW: 0.6, colD: 0.05, slabH: 0.35, slabD: 0.15, recess: 6,
      infill: { kind: 'solid', wall: '#6a655d', finish: 'concrete' } } }],
    roof: { parapet: 0, antennas: { n: 10, h: 2.2 } },
  },
  // #36, #38 Airport View Hotel (west of Liberation Rd at the Airport roundabout). ref: Street View 5.60570,-0.17730 h222, Aug 2024.
  ...['w1244069151', 'ob@4637.2,-538.3'].map((id): HeroSpec => ({
    id, name: 'Airport View Hotel', floors: 6, groundH: 4.5, floorH: 3.3,
    skin: [
      { sides: 'longest', skin: { kind: 'punched', wall: '#e9e9e6', finish: 'render', module: 3.4, win: [1.6, 1.7], sill: 0.8, reveal: 0.15, frame: '#5f6468', glass: { tint: '#3d5263', refl: 0.35, lit: 'busy' }, lights: 2 } },
      { skin: { kind: 'solid', wall: '#5b6066', finish: 'acp', panel: [1.2, 1.1] } },
    ],
    roof: { parapet: 1.4, coping: '#3d6fb6' },
  })),
  // #5 the residential tower going up behind Airport View Hotel (55 m in the height raster). ref: same view; low confidence.
  {
    id: 'w1238360471', name: 'Residential tower (under construction)', floors: 16, groundH: 4.2, floorH: 3.2,
    skin: [{ skin: { kind: 'punched', wall: '#e4e1da', finish: 'render', module: 3.2, win: [2.2, 2.1], sill: 0.4, reveal: 0.15, frame: '#8a8f93', glass: { tint: '#405766', refl: 0.3 } } }],
    balconies: [{ sides: 'longest', every: 2, w: 1, depth: 1.4, slab: '#e9e6df', rail: 'glass', railColour: '#c8cdd1' }],
    roof: { parapet: 1.1 },
  },

  // #32 Ministry of Foreign Affairs and Regional Integration. ref: satellite z20.3 at 5.6040,-0.1796: an H-shaped block of
  // wings under slate-violet metal hip roofs (the roofs follow the wings), cream walls (low confidence on the walls).
  // Pitched roofs go through the procedural kernel with these settings for now.
  { id: 'w232684179', name: 'Ministry of Foreign Affairs', floors: 5, groundH: 4.2, floorH: 3.6, skin: [],
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#5d5a78', wall: '#ece4d0', pitch: 0.3 } },

  // ---------------------------------------------------------------- second pass (8 Oct, evening)
  // #19 Nester Square and its tower #12 (the Open Buildings footprint over its curved south-west end). ref: satellite
  // (a curved, banded tower over a lower block; Absa and Qatar Airways in the base). No street coverage. Low confidence.
  officeBlock('w537231691', 'Nester Square', 4, '#e9e9e6', { tint: '#3e5a72', refl: 0.42 }),
  { id: 'ob@4754.7,-1271.1', name: 'Nester Square tower', floors: 11, groundH: 4.5, floorH: 3.6, round: 11,
    skin: [{ skin: { kind: 'ribbon', band: '#eeeeeb', finish: 'acp', glassH: 2.3, sill: 0.8, module: 1.5, mullion: '#4c5a66', glass: { tint: '#33536e', refl: 0.5 }, bandD: 0.2 } }],
    roof: { parapet: 1.2, plant: [{ w: 8, d: 6, h: 3.2 }] } },
  // #27 and #37 beside One Airport Square (#37 carries "Horizons Offices" in the satellite labels). Low confidence.
  officeBlock('ob@4740.4,-1095.6', 'Office block south of One Airport Square', 8, '#e6e6e3', { tint: '#2f5f8f', refl: 0.5 }),
  officeBlock('ob@4684.9,-1021.2', 'Horizons offices', 5, '#c9ccd0', { tint: '#3a4d5c', refl: 0.42 }),
  // #43, #45, #49: more of the construction site north of Atlantic Tower (satellite).
  siteFrame('ob@4783.7,-849.6', 4), siteFrame('ob@4799.3,-869.5', 4), siteFrame('ob@4770.8,-864.3', 3),
  // #59 the Palms by Eagles' garden wing, #51 its block towards the bypass, #65 Bank of Africa beside it.
  { ...flatBlock('ob@4844.9,-1023.5', 'The Palms by Eagles, garden wing', 3, '#dcc9a8'), roof: { parapet: 1.0, coping: '#cdb996' } },
  flatBlock('w667439199', 'The Palms by Eagles, bypass block', 4, '#dcc9a8'),
  officeBlock('ob@4796.9,-1010.7', 'Bank of Africa', 3, '#f0efeb', { tint: '#2f5f8f', refl: 0.45 }),
  // #69 CFAO Mobility: a car showroom and workshop shed; glass towards the bypass, ribbed metal elsewhere, solar panels on
  // the roof (satellite).
  { id: 'w448357587', name: 'CFAO Mobility showroom', floors: 1, groundH: 9,
    skin: [{ sides: 'E', floors: [0, 0], skin: { kind: 'curtain', module: 2.6, mullion: '#3e4246', glass: { tint: '#9fb2ba', refl: 0.2, lit: 'always' } } },
      { floors: [0, 0], skin: { kind: 'solid', wall: '#c9cdd1', finish: 'ribbed' } }],
    roof: { parapet: 0.9, coping: '#9ea3a8', deck: '#2d3b4d' } },
  // the airport cargo village east of the bypass (satellite): customs (#48 GRA), the cargo sheds and offices.
  officeBlock('w163072382', 'Ghana Revenue Authority (cargo customs)', 3, '#ebe9e2', { tint: '#3e5363', refl: 0.38 }),
  metalShed('w598559572', 'Airport cargo shed', 13, '#cdd1d5'),
  { ...metalShed('ob@5011.2,-1413.7', 'Cargo terminal block', 11, '#d4d7da'),
    parts: [{ anchor: { side: 'W', at: 0.2, w: 14, d: 12, out: 0.5 }, floors: [1, 5], floorH: 3.6, base: 1,
      skin: [{ skin: { kind: 'ribbon', band: '#eeeeeb', finish: 'acp', glassH: 1.8, sill: 1.0, module: 1.6, mullion: '#4c5a66', glass: { tint: '#33536e', refl: 0.45 }, bandD: 0.15 } }], roof: { parapet: 1.0 } }] },
  officeBlock('ob@4986.2,-1473.3', 'Cargo village office', 6, '#e8e7e2', { tint: '#3e5363', refl: 0.4 }),
  metalShed('w242360039', 'Cargo village shed', 11, '#c4c9ce'),
  metalShed('w1068436501', 'Airport warehouse', 12, '#cfd3d6'),
  flatBlock('w598559568', 'Cargo village block', 3, '#e4e1d8'),
  { ...flatBlock('w598559570', 'Cargo village block (unfinished)', 3, '#b8b2a7'), roof: { parapet: 0, antennas: { n: 4, h: 1.8 } } },
  { ...flatBlock('ob@5009.1,-787.3', 'Bypass frontage block (unfinished)', 3, '#b8b2a7'), roof: { parapet: 0, antennas: { n: 5, h: 1.8 } } },
  flatBlock('w626883869', 'Cargo village offices', 3, '#ebe8de'),
  // airport car-park shades (#82-#84) and the Airport Shell station canopy (#102) with its shop and food court (#100).
  shade('w1338018704', 'Airport car-park shade', 3.2, '#e8e8e6'), shade('w1338018705', 'Airport car-park shade', 3.2, '#e8e8e6'),
  shade('w1338018706', 'Airport car-park shade', 3.2, '#e8e8e6'),
  { id: 'w604081147', name: 'Airport Shell canopy', floors: 1, groundH: 5.8,
    skin: [{ floors: [0, 0], skin: { kind: 'open', module: 8, colW: 0.6, colour: '#f2f2f0', fascia: 1.2, fasciaColour: '#f6c900', stripe: '#d81e05' } }],
    roof: { parapet: 0, deck: '#e9e9e6' } },
  flatBlock('w604081145', 'Airport Shell shop and food court', 2, '#f2f1ec'),

  // the Opeibea side of Liberation Rd (glimpses through trees and billboards from Liberation Rd, Aug 2024; satellite).
  officeBlock('w1335966840', 'Office block, Opeibea (Standard Chartered ATM)', 7, '#8f959b', { tint: '#2f4d66', refl: 0.42 }),
  { ...flatBlock('w1243174819', 'Millennium Heights', 6, '#efe8d8'), balconies: [{ sides: 'longest', every: 2, w: 1, depth: 1.3, slab: '#efe8d8', rail: 'bars', railColour: '#d9d9d9' }] },
  { id: 'ob@4489.1,-938.0', name: 'Tower under construction (Liberation Rd west)', floors: 7, groundH: 4.2, floorH: 3.4,
    skin: [{ floors: [0, 30], skin: { kind: 'frame', frame: '#a39d93', finish: 'concrete', module: 5, colW: 0.5, colD: 0.05, slabH: 0.32, slabD: 0.2, recess: 3,
      infill: { kind: 'solid', wall: '#4f7a53', finish: 'louvre' } } }], roof: { parapet: 0 } },
  officeBlock('ob@4518.3,-971.0', "Smollensky's block", 5, '#ece9e2', { tint: '#3d5566', refl: 0.38 }),
  flatBlock('w1335969459', 'Opeibea block', 3, '#e6dfcf'),
  officeBlock('w1335969460', 'Opeibea offices', 3, '#f1f0ec', { tint: '#4d6070', refl: 0.35 }),
  flatBlock('w1335966839', 'Opeibea block', 3, '#e2dccd'),
  flatBlock('ob@4414.4,-1069.6', 'Opeibea block', 4, '#ece6d6'),

  // ---------------------------------------------------------------- Airport Residential (Drake Close to Dr Amilcar Cabral Rd,
  // Agostinho Neto Rd). ref: satellite z20.5 (8 Oct) at 5.6063,-0.1796, 5.6060,-0.1784 and 5.6071,-0.1786; map
  // docs/hero/airport-city/map-nw-north.png. Footprints matched to the satellite by shape; colours and roof forms from it.
  // The walled apartment estate south of Drake Close: four 4-storey cream blocks with stair bulkheads (62, 56, 61, 89),
  // lower linked wings, a larger square block (77), low blocks along the south wall.
  estateBlock('w1238713376', 4), estateBlock('w1259367259', 4), estateBlock('ob@4487.1,-419.3', 4), estateBlock('ob@4430.7,-388.2', 4),
  estateBlock('w1238713372', 3), estateBlock('ob@4442.6,-387.0', 3), estateBlock('w1238713197', 3), estateBlock('ob@4442.6,-417.6', 2),
  estateBlock('w1238713196', 2), estateBlock('w1238713375', 2), estateBlock('ob@4459.1,-401.8', 2), estateBlock('ob@4503.3,-399.5', 2),
  estateBlock('w1238713198', 2), estateBlock('ob@4504.2,-410.3', 2), estateBlock('w1361259614', 3), estateBlock('w1238713373', 1),
  estateBlock('ob@4379.4,-419.6', 1), estateBlock('w1238713199', 2), estateBlock('ob@4524.6,-368.7', 1),
  // north of Drake Close: villas with dark red tile hip roofs and their outbuildings
  ...(['w984917465', 'w984917464', 'w984917467', 'w984917469', 'w984917466', 'w984917468'] as const).map((id, k) =>
    tileHouse(id, 'Villa, Drake Close', 2, (['#7a2e24', '#8a3426', '#6e2a22'] as Hex[])[k % 3], (['#efe6d2', '#f2efe8', '#e9dcc2'] as Hex[])[k % 3])),
  ...(['w984917462', 'w984917460', 'w984917461'] as const).map((id) => tileHouse(id, 'Boys quarters, Drake Close', 1, '#7a2e24', '#ece4d2', 'gable')),
  // Pinnacle Place (Goldkey Properties): four flat-roofed apartment blocks around a pool, north-east of Agostinho Neto Rd
  ...([['w1238713654', 4], ['w1238713655', 4], ['w1180702249', 4], ['w1238713653', 3]] as const).map(([id, fl]) =>
    villa(id, 'Pinnacle Place apartments', fl, '#e7e7e3', { roof: { parapet: 1.1, coping: '#9fa4a8', deck: '#8e9396', plant: [{ w: 3.5, d: 3, h: 2.8 }] },
      balconies: [{ sides: 'longest', every: 2, w: 1, depth: 1.3, slab: '#ecebe7', rail: 'glass', railColour: '#d5dadc' }] })),
  tileHouse('w1238713656', 'Mobius Property office', 2, '#9a3d2b', '#efe8da'),
  villa('w1180702253', 'Office block, Agostinho Neto Rd', 4, '#ebe8e0', { roof: { parapet: 1.1, deck: '#9b9a94', plant: [{ w: 6, d: 4, h: 3 }] } }),
  villa('w1180702246', 'CRIBS office block', 3, '#e4e4de', { roof: { parapet: 1.0, deck: '#8d9b86' } }),
  villa('w1244071692', 'House, Liberation Rd side', 2, '#efece4'),
  villa('w1180702247', 'Annex', 2, '#ece8de'), villa('w1180702248', 'Annex', 2, '#ece8de'), villa('ob@4662.3,-304.4', 'Annex', 2, '#ece8de'),
  villa('w1180702254', 'Annex', 2, '#ece8de'), villa('w1244071693', 'Store', 1, '#e1ddd2'),
  tileHouse('w1238713652', 'House, north lane', 2, '#7f3127', '#f0ebe0'), tileHouse('w1180702257', 'House, north lane', 2, '#7f3127', '#efe4cf'),
  tileHouse('w519339264', 'House by Liberation Rd', 1, '#a2492f', '#efe6d6'),
  // between Drake Close and Dr Amilcar Cabral Rd, east of Agostinho Neto Rd
  tileHouse('w519339267', 'Embassy of Spain', 2, '#6f2a22', '#efe7d6'),
  ...(['w1238713200', 'w1238714206', 'ob@4574.4,-442.3'] as const).map((id) => tileHouse(id, 'Goldfields Guesthouse', 2, '#a83a2c', '#f3f1ea')),
  ...([['w1238714204', 2], ['w1238714205', 2], ['ob@4561.9,-465.4', 1], ['w1238714203', 2], ['ob@4565.5,-483.9', 1], ['w1238713201', 2], ['ob@4613.9,-488.2', 2]] as const)
    .map(([id, fl], k) => villa(id, 'Villa, Agostinho Neto Rd', fl, (['#f1efe9', '#e6e3dc', '#ecebe6'] as Hex[])[k % 3],
      { roof: { parapet: 0.9, deck: '#a9a59b', solar: k % 2 === 0 ? { rows: 2, cols: 6 } : undefined } })),
  villa('ob@4540.6,-484.9', 'Apartment block, Agostinho Neto Rd', 4, '#e9e7e1', { roof: { parapet: 1.0, deck: '#a9a59b', solar: { rows: 3, cols: 6 } } }),
  villa('ob@4618.4,-390.7', 'Lodge', 1, '#e3d9c4'),
  villa('w1180702255', 'Samsung head office', 2, '#eceae4', { roof: { parapet: 1.0, deck: '#9eaa9a' } }),
  villa('ob@4671.5,-394.1', 'Samsung head office annex', 2, '#e6e4de'),
  villa('ob@4638.3,-416.5', 'Office villa, Liberation Rd side', 3, '#ebe9e3'), villa('w1180702256', 'Office villa, Liberation Rd side', 2, '#e9e1cd'),
  villa('w1180702252', 'GCB bank branch', 2, '#f1f0eb', { roof: { parapet: 1.1, coping: '#e2a33a' } }),
  // south of Dr Amilcar Cabral Rd, west of Agostinho Neto Rd (same satellite as the Ministry): Palm Court Apartments, four
  // three-storey blocks under dark maroon tile hips around a pool; two houses with orange tile hips; the Ministry's
  // annexes east of the road under the same violet roofs.
  ...(['ob@4439.9,-685.0', 'ob@4417.1,-670.5', 'ob@4406.7,-704.4', 'ob@4435.5,-713.8'] as const).map((id) => tileHouse(id, 'Palm Court Apartments', 3, '#6c2a24', '#efe6d3')),
  tileHouse('ob@4400.7,-623.8', 'House, Dr Amilcar Cabral Rd', 2, '#c8692f', '#f0e8d8'),
  tileHouse('ob@4388.6,-658.7', 'House, Dr Amilcar Cabral Rd', 2, '#c26431', '#efe9dd'),
  { id: 'w1238360468', name: 'Ministry of Foreign Affairs annex', floors: 2, groundH: 3.6, floorH: 3.4, skin: [],
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#5d5a78', wall: '#ece4d0', pitch: 0.3 } },
  { id: 'w1238360472', name: 'Ministry of Foreign Affairs annex', floors: 2, groundH: 3.6, floorH: 3.4, skin: [],
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#5d5a78', wall: '#ece4d0', pitch: 0.3 } },
];

const area: HeroArea = {
  id: 'airport-city',
  name: 'Airport City',
  bounds: [3870, -1550, 5770, 120],
  specs,
};
export default area;

