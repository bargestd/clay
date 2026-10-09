// Central Accra: High Street, Makola and the old CBD (M5 Track B, street 5). "ref" in each comment says what the spec
// rests on; signs and brands are left out.
import type { Glass, HeroArea, HeroSpec, Hex } from '../types';

const DARK: Glass = { tint: '#1f262c', refl: 0.5 };
const stone = (wall: Hex, module: number, win: [number, number], glass: Glass, frame: Hex = '#5b5f63', extra = {}) =>
  ({ kind: 'punched' as const, wall, finish: 'stone' as const, module, win, sill: 0.9, reveal: 0.3, frame, glass, ...extra });

const specs: HeroSpec[] = [
  // Bank of Ghana head office. ref: Commons "Bank of Ghana High Street.jpg" (Natsubee, CC BY-SA 3.0): the tower, twelve
  // storeys (OSM) of glass behind full-height white concrete fins on its long sides, solid beige ends with small square
  // windows; in front of it the annex, white stone panels with grids of glass block, brick-red bands at the top and tall
  // grey steel gates; the satellite for which footprint is which.
  {
    id: 'w775888064', name: 'Bank of Ghana', floors: 12, groundH: 4.5, floorH: 3.5,
    skin: [
      { sides: 'shortest', skin: stone('#d9cdb4', 3.0, [1.0, 1.0], DARK, '#6b6458', { finish: 'render' }) },
      { skin: { kind: 'curtain', module: 1.2, mullion: '#5d656c', glass: { tint: '#2c3d48', refl: 0.45 }, fins: { every: 1, depth: 0.9, w: 0.22, colour: '#e9e7e2' } } },
    ],
    roof: { parapet: 1.4, coping: '#e2ddd2', plant: [{ w: 10, d: 7, h: 3.2, colour: '#d9cdb4' }] },
  },
  {
    id: 'w775929486', name: 'Bank of Ghana annex', floors: 9, groundH: 5.0, floorH: 3.4,
    skin: [
      { floors: [0, 1], skin: { kind: 'solid', wall: '#d6d4cf', finish: 'stone', panel: [1.8, 0.9], joint: '#bdbab3' } },
      { skin: stone('#d6d4cf', 6.0, [3.6, 2.8], { tint: '#b9c7c9', refl: 0.25 }, '#c9cccc', { ledge: { d: 0.1, h: 0.6, colour: '#9c4f3a' } }) },
    ],
    roof: { parapet: 1.2, coping: '#9c4f3a' },
  },
  // Cathedral Church of the Most Holy Trinity (1894), High Street. ref: Commons "Anglican Holy Trinity Cathedral
  // Accra.jpg" (Guido Sohne, CC BY-SA 2.0): warm sandstone rubble walls with dressed quoins, narrow lancet windows, a
  // deep arched recess in the west gable, small gabled bays along the aisles; steep roofs of green-grey shingles (drawn
  // by the kernel over the authored walls). OSM maps it as building parts: the nave and the tower.
  {
    id: 'p775888068', name: 'Holy Trinity Cathedral', floors: 2, groundH: 4.5, floorH: 3.5,
    skin: [{ skin: stone('#b98a5a', 3.2, [0.7, 2.8], DARK, '#7a5a3c', { surround: { w: 0.18, d: 0.08, colour: '#d2b48a' } }) }],
    roof: { parapet: 0 },
    procedural: { roof: 'gable', roofMat: 'tile', roofColour: '#6f8478', wall: '#b98a5a', pitch: 1.0, roofOnly: true },
  },
  {
    id: 'p1443189771', name: 'Holy Trinity Cathedral, tower', floors: 3, groundH: 4.5, floorH: 3.8,
    skin: [{ skin: stone('#b98a5a', 2.4, [0.6, 2.0], DARK, '#7a5a3c', { surround: { w: 0.18, d: 0.08, colour: '#d2b48a' } }) }],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'tile', roofColour: '#6f8478', wall: '#b98a5a', pitch: 1.4, roofOnly: true },
  },
  // Premier Towers (the banks on its podium). ref: Street View Pension Dr Sept 2024 (5.55268,-0.19962 h185): a podium of
  // three storeys in pinkish render with deep bands of dark windows, the tower above it set back: reflective blue glass
  // between grey solid flanks, a railing round the roof and a mast (about 61 m).
  {
    id: 'w156362145', name: 'Premier Towers', floors: 3, groundH: 4.5, floorH: 3.8,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#3d3530', glass: { tint: '#2a2f33', refl: 0.4, lit: 'always' } } },
      { skin: { kind: 'ribbon', band: '#d7a98d', finish: 'render', glassH: 1.9, sill: 1.0, module: 2.4, mullion: '#3e4246', glass: DARK, bandD: 0.5 } },
    ],
    // the tower set back on the podium: blue glass on its long faces (north and south), grey flanks east and west
    parts: [{ inset: 9, floors: [3, 15], floorH: 3.6, base: 3,
      skin: [
        ...[85, 265].map((facing) => ({ sides: { facing }, skin: { kind: 'solid' as const, wall: '#a7a49b' as Hex, finish: 'acp' as const, panel: [1.5, 1.2] as [number, number], joint: '#8f8c84' as Hex } })),
        { skin: { kind: 'curtain', module: 1.5, mullion: '#8a939b', mullionW: 0.1, glass: { tint: '#3f6c9a', refl: 0.45 }, spandrel: { h: 0.35, colour: '#8a939b' } } },
      ],
      roof: { parapet: 1.2, coping: '#8f8c84', mast: { h: 9, at: [4, 0] } } }],
    roof: { parapet: 0.9, coping: '#c99a7e' },
  },
  // The car park on Pension Drive (shops below). ref: as above (h354, h290): six levels of open decks, their white
  // concrete edges and railings stepping along the curved front, columns inside, shops on the ground floor.
  {
    id: 'w395250893', floors: 6, groundH: 4.0, floorH: 3.3,
    skin: [
      { floors: [0, 0], skin: { kind: 'punched', wall: '#f0efea', finish: 'render', module: 3.2, win: [2.2, 2.6], sill: 0.3, reveal: 0.12, frame: '#4b4f53', glass: { tint: '#3b4249', refl: 0.25, lit: 'always' } } },
      { skin: { kind: 'frame', frame: '#efeee9', finish: 'concrete', module: 5.0, colW: 0.6, colD: 0.1, slabH: 0.9, slabD: 0.6, recess: 3.0, infill: { kind: 'solid', wall: '#55595d', finish: 'concrete' } } },
    ],
    balconies: [{ sides: 'all', floors: [1, 5], every: 1, w: 1, depth: 0.4, slab: '#efeee9', rail: 'bars', railColour: '#8e9296' }],
    roof: { parapet: 1.1, coping: '#efeee9' },
  },
  // Social Security and National Insurance Trust. ref: as above (h290): a long block of six storeys behind a grid of
  // beige concrete sunshades (an egg-crate of slab edges and fins) over dark windows.
  {
    id: 'w306115135', name: 'Social Security and National Insurance Trust', floors: 6, groundH: 4.0, floorH: 3.5,
    skin: [{ skin: { kind: 'frame', frame: '#c9b79a', finish: 'concrete', module: 1.6, colW: 0.22, colD: 0.6, slabH: 0.3, slabD: 0.6, recess: 0.5,
      infill: { kind: 'punched', wall: '#b8a68a', finish: 'render', module: 1.6, win: [1.2, 1.6], sill: 0.8, reveal: 0.1, frame: '#4b4f53', glass: DARK } } }],
    roof: { parapet: 1.0, coping: '#bfae92' },
  },
  // An abandoned concrete frame of twelve storeys off Starlets 91 Road. ref: Street View Sept 2024 (5.55080,-0.20226
  // h175).
  {
    id: 'w156362151', floors: 12, groundH: 4.0, floorH: 3.3,
    skin: [{ skin: { kind: 'frame', frame: '#a39d91', finish: 'concrete', module: 5, colW: 0.6, colD: 0.05, slabH: 0.35, slabD: 0.15, recess: 4.0,
      infill: { kind: 'solid', wall: '#5f5a52', finish: 'concrete' } } }],
    roof: { parapet: 0, deck: '#8d887f' },
  },
  // Cedi House, Liberia Road. ref: Street View Liberia Rd Mar 2016 (5.55583,-0.20186 h221; no newer pano here, the
  // building unchanged): fourteen storeys of beige spandrel bands with vertical louvre fins between them, dark corner
  // columns; a heavy beige podium band cantilevered over a recessed glazed ground floor; the name on the crown left out.
  {
    id: 'p775666404', name: 'Cedi House', floors: 14, groundH: 4.5, floorH: 3.2,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#3e3a35', glass: { tint: '#2a2f33', refl: 0.4, lit: 'always' } } },
      { floors: [1, 2], skin: { kind: 'solid', wall: '#bdb4a3', finish: 'concrete', panel: [3.0, 1.6], joint: '#a8a090' } },
      { skin: { kind: 'curtain', module: 1.2, mullion: '#7a6f62', glass: { tint: '#3b4650', refl: 0.4 }, fins: { every: 1, depth: 0.35, w: 0.08, colour: '#cfc8bb' }, spandrel: { h: 1.0, colour: '#c2b8a4' } } },
    ],
    blades: [42, 222].flatMap((facing) => [0.02, 0.98].map((at) => ({ side: { facing }, at, floors: [3, 13] as [number, number], w: 1.2, d: 0.4, colour: '#5a4636' as Hex }))),
    roof: { parapet: 1.6, coping: '#bdb4a3' },
  },
  // Makola Shopping Mall, Kojo Thompson Road. ref: Street View Sept 2024 (5.54690,-0.20693 h77): five storeys of shop
  // galleries round the block, cantilevered slabs with cream lattice balustrades, salmon render behind; the shop signs
  // left out.
  {
    id: 'w775919000', name: 'Makola Shopping Mall', floors: 6, groundH: 4.0, floorH: 3.6,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 3.0, mullion: '#55595e', glass: { tint: '#3b4249', refl: 0.25, lit: 'always' } } },
      { skin: { kind: 'punched', wall: '#d9a07a', finish: 'render', module: 3.0, win: [2.0, 2.4], sill: 0.4, reveal: 0.1, frame: '#5b4b3c', glass: { tint: '#3b4249', refl: 0.25 } } },
    ],
    balconies: [{ sides: 'all', floors: [1, 5], every: 1, w: 1, depth: 2.0, slab: '#e3c8a8', rail: 'solid', railColour: '#e8c9a0' }],
    roof: { parapet: 1.0, coping: '#d9a07a' },
  },
  // Cocoa House (Cocobod's head office). ref: Street View Kwame Nkrumah Ave Oct 2024 (5.55162,-0.21078 h256): seven
  // storeys of pink render in a cream frame of projecting slab edges and piers, louvred lower panes, a deep roof on
  // piers over an open top level, dark red columns along the recessed ground floor; the sign left out.
  {
    id: 'w388245712', name: 'Cocoa House, Cocobod', floors: 7, groundH: 4.5, floorH: 3.4,
    skin: [
      { sides: 'shortest', skin: { kind: 'punched', wall: '#d9aaa2', finish: 'render', module: 3.0, win: [1.0, 1.2], sill: 1.0, reveal: 0.15, frame: '#e9e5dc', glass: DARK, ledge: { d: 0.6, h: 0.3, colour: '#eadccc' } } },
      { skin: { kind: 'frame', frame: '#eadccc', finish: 'concrete', module: 3.0, colW: 0.35, colD: 0.4, slabH: 0.35, slabD: 0.6, recess: 0.6,
        infill: { kind: 'punched', wall: '#d9aaa2', finish: 'render', module: 3.0, win: [1.6, 1.9], sill: 0.7, reveal: 0.1, frame: '#e9e5dc', glass: DARK, lights: 2 } } },
    ],
    ground: { arcade: [{ sides: 'longest', floors: 1, module: 4.5, depth: 1.6, colW: 0.6, colour: '#7a3b33' }] },
    roof: { parapet: 0.3, canopy: { overhang: 1.6, t: 0.5, colour: '#eadccc', h: 2.6 } },
  },
  // Wesley Cathedral, Hansen Road. ref: Street View Sept 2024 (5.54117,-0.21529 h72): Gothic revival in warm sandstone
  // rubble, the gable with tall lancets and pinnacles on its buttresses, paired lancets along the aisles, dark roofs
  // (drawn by the kernel over the authored walls).
  {
    id: 'w177958837', name: 'Wesley Cathedral', floors: 2, groundH: 5.0, floorH: 4.5,
    skin: [{ skin: stone('#a87a52', 3.0, [0.8, 3.0], DARK, '#5a4636', { surround: { w: 0.2, d: 0.1, colour: '#c69e70' } }) }],
    roof: { parapet: 0 },
    procedural: { roof: 'gable', roofMat: 'tile', roofColour: '#5a4d46', wall: '#a87a52', pitch: 0.9, roofOnly: true },
  },
  // 28 High Street. ref: Street View High St Sept 2024 (5.53953,-0.20790 h310): about ten storeys behind a hoarding (works
  // or abandoned): the south-west face a grid of green glass; on the south-east front a red band with round porthole
  // windows (drawn as small square ones), then silver panel bands with ribbon glazing round a rounded corner.
  {
    id: 'w546664070', floors: 10, groundH: 4.5, floorH: 3.5, round: 4,
    skin: [{ skin: { kind: 'ribbon', band: '#c3c7ca', finish: 'acp', glassH: 1.6, sill: 0.9, module: 1.8, mullion: '#4b5258', glass: { tint: '#3c5a63', refl: 0.5 }, bandD: 0.35 } }],
    parts: [
      { anchor: { side: { facing: 213 }, at: 0.45, w: 22, d: 8, out: 0.6 }, floors: [0, 9],
        skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#6b7a73', glass: { tint: '#5f8f7e', refl: 0.45 } } }], roof: { parapet: 0.6, coping: '#7d8a84' } },
      { anchor: { side: { facing: 123 }, at: 0.47, w: 6, d: 4, out: 0.7 }, floors: [0, 9],
        skin: [{ skin: { kind: 'punched', wall: '#c8302c', finish: 'acp', module: 3.0, win: [1.3, 1.3], sill: 1.2, reveal: 0.2, frame: '#e9e9e6', glass: { tint: '#2f3a40', refl: 0.4 } } }], roof: { parapet: 0.8, coping: '#b02a26' } },
    ],
    roof: { parapet: 1.0, coping: '#b9bdc0' },
  },

  // --- 9 Oct, from photos on the web and Street View (Kobina asked for the CBD buildings still missing) ---
  // GCB Bank tower by Makola, Kojo Thompson Road. ref: Commons "Ghana Commercial Bank Building.jpg" and "... 2.jpg"
  // (Fquasie, CC BY-SA 4.0, 2021): nine storeys over a two-storey podium, each floor a deep white slab band with a
  // chamfered edge over a recessed strip of dark windows, the short ends solid; plant and a mast on the roof.
  {
    id: 'p772926509', name: 'GCB Bank Makola', floors: 11, groundH: 4.5, floorH: 3.4,
    skin: [
      { sides: 'shortest', skin: { kind: 'solid', wall: '#e4e3df', finish: 'render' } },
      { skin: { kind: 'ribbon', band: '#dcdcd8', finish: 'concrete', glassH: 1.7, sill: 1.0, module: 1.5, mullion: '#4f565c', glass: DARK, bandD: 0.7 } },
    ],
    roof: { parapet: 1.2, coping: '#d0d0cc', plant: [{ w: 9, d: 6, h: 3.0, colour: '#d6d6d2' }], mast: { h: 10, at: [6, 0] } },
  },
  {
    id: 'p772926510', name: 'GCB Bank Makola, banking hall', floors: 2, groundH: 4.5, floorH: 3.6,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#d9dadb', mullionW: 0.15, glass: { tint: '#33424d', refl: 0.35, lit: 'always' } } },
      { skin: { kind: 'ribbon', band: '#e6e6e2', finish: 'concrete', glassH: 1.6, sill: 1.0, module: 1.8, mullion: '#8d9397', glass: { tint: '#5d6f78', refl: 0.4 }, bandD: 0.3 } },
    ],
    roof: { parapet: 1.0, coping: '#d0d0cc' },
  },
  // GCB Bank, High Street (beside the Bank of Ghana). ref: Street View Prof. Atta Mills High St Sept 2024 (5.54341,
  // -0.20530 h1; 5.54343,-0.20505 h300) and Commons "GCB, Accra Street.jpg" (jbdodane, CC BY 2.0, 2013): three storeys of
  // blue reflective glass between white fins that taper upwards, a white fascia, a set-back top floor with a mast; a
  // stone wall and planting in front.
  {
    id: 'w307127234', name: 'GCB Bank High Street', floors: 3, groundH: 4.5, floorH: 4.0,
    skin: [{ skin: { kind: 'curtain', module: 2.6, mullion: '#c9ccce', mullionW: 0.08, glass: { tint: '#3d74a8', refl: 0.6 }, fins: { every: 1, depth: 0.8, w: 0.55, colour: '#e8e9e8' }, spandrel: { h: 0.5, colour: '#e8e9e8' } } }],
    parts: [{ inset: 5, floors: [3, 3], floorH: 3.6, base: 3,
      skin: [{ skin: { kind: 'ribbon', band: '#dfe0df', finish: 'acp', glassH: 1.6, sill: 1.0, module: 1.8, mullion: '#7d8287', glass: { tint: '#3d74a8', refl: 0.55 }, bandD: 0.2 } }],
      roof: { parapet: 0.8, coping: '#cfd1d0', mast: { h: 9, at: [3, 0] } } }],
    roof: { parapet: 1.4, coping: '#eceded' },
  },
  // Akosa Plaza, Asafoatse Nettey Road. ref: Street View Asafoatse Nettey Rd Sept 2024 (5.54225,-0.20814 h31; 5.54231,
  // -0.20786 h309): six storeys of grey stone piers and silver panels, recessed balconies with steel bar rails between
  // them, blue glass on the top two floors, glass shopfronts on a granite base.
  {
    id: 'w775906489', name: 'Akosa Plaza', floors: 6, groundH: 4.5, floorH: 3.4,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#6d7277', mullionW: 0.12, glass: { tint: '#2f4a66', refl: 0.4, lit: 'always' } } },
      { floors: [4, 5], skin: { kind: 'curtain', module: 1.4, mullion: '#a9aeb2', glass: { tint: '#3f6a92', refl: 0.6 }, spandrel: { h: 0.4, colour: '#b6b9bb' } } },
      { skin: { kind: 'frame', frame: '#9c9d9b', finish: 'stone', module: 3.6, colW: 0.9, colD: 0.5, slabH: 0.45, slabD: 0.35, recess: 1.4,
        infill: { kind: 'curtain', module: 1.8, mullion: '#5d6266', glass: DARK } } },
    ],
    balconies: [{ floors: [1, 3], every: 1, w: 1, depth: 0.3, slab: '#9c9d9b', rail: 'bars', railColour: '#b9bcbf' }],
    roof: { parapet: 1.2, coping: '#b6b9bb' },
  },
  // The new block on Asafoatse Nettey Road, by the post office (under construction in the Open Buildings data). ref:
  // Street View Asafoatse Nettey Rd Sept 2024 (5.54193,-0.20973 h49): six storeys finished, grey stone piers and yellow
  // slab bands framing bays of silver-framed glass, a glazed corner, shops under a yellow fascia; grey blockwork party
  // walls.
  {
    id: 'w775906482', floors: 6, groundH: 4.5, floorH: 3.6,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 3.0, mullion: '#4d5257', mullionW: 0.12, glass: { tint: '#3b4249', refl: 0.25, lit: 'always' }, spandrel: { h: 0.9, colour: '#e0b232' } } },
      { skin: { kind: 'curtain', module: 1.6, mullion: '#b5b9bc', glass: { tint: '#5f7380', refl: 0.45 }, spandrel: { h: 0.7, colour: '#e0b232' }, fins: { every: 2, depth: 0.5, w: 0.9, colour: '#8d8b86' } } },
    ],
    roof: { parapet: 1.0, coping: '#8d8b86' },
  },
  // The block on Bishop Lamaire Lake and Lutterodt Street. ref: Street View Sept 2024 (5.54189,-0.20706 h237; 5.54059,
  // -0.20782 h17): seven storeys of cream panels in a relief of small pyramids, cantilevered balconies with sloping
  // soffits, a granite ground floor with blue-framed windows.
  {
    id: 'r7809204', floors: 7, groundH: 4.5, floorH: 3.3,
    skin: [
      { floors: [0, 0], skin: stone('#8e8a84', 3.6, [2.6, 2.6], { tint: '#33424d', refl: 0.3, lit: 'always' }, '#3c5f8c') },
      { skin: { kind: 'punched', wall: '#e7d8b8', finish: 'stone', module: 3.0, win: [1.6, 1.6], sill: 0.9, reveal: 0.25, frame: '#6b6458', glass: DARK } },
    ],
    balconies: [{ sides: 'longest', floors: [1, 6], every: 3, w: 2, depth: 1.3, slab: '#e8dcc2', rail: 'bars', railColour: '#8e9296' }],
    roof: { parapet: 1.0, coping: '#d9cbae' },
  },
  // Hall of Trade Unions (TUC), Liberia Lane. ref: Street View Liberia Ln Jan 2016 (5.55537,-0.20486 h7) and the Daily
  // Graphic's photo of Feb 2019 (Enoch Darfah Frimpong; looked at only): six storeys, the long faces a white concrete
  // egg-crate of fins and slab edges with windows set back, the ends tan render with small square windows, an open white
  // frame along the roof.
  {
    id: 'w775668176', name: 'Hall of Trade Unions', floors: 6, groundH: 3.8, floorH: 3.3,
    skin: [
      { sides: 'shortest', skin: { kind: 'punched', wall: '#c99a5a', finish: 'render', module: 3.0, win: [0.9, 0.9], sill: 1.2, reveal: 0.15, frame: '#5b5f63', glass: DARK } },
      { skin: { kind: 'frame', frame: '#ecebe6', finish: 'concrete', module: 1.8, colW: 0.22, colD: 0.55, slabH: 0.3, slabD: 0.55, recess: 0.7,
        infill: { kind: 'curtain', module: 0.9, mullion: '#cfcfca', glass: { tint: '#4c5a62', refl: 0.3 } } } },
    ],
    roof: { parapet: 0.4, coping: '#ecebe6', crown: { h: 2.6, skin: { kind: 'open', module: 3.6, colW: 0.35, colour: '#ecebe6', fascia: 0.5, fasciaColour: '#ecebe6' } } },
  },
  // The government block on Treasury Road. ref: Street View Treasury Rd Jan 2016 (5.54981,-0.20105 h79): about six
  // storeys of cream render with deep-set windows in rows, a stair at the front (its sign left out).
  {
    id: 'w883917425', floors: 6, groundH: 4.0, floorH: 3.4,
    skin: [{ skin: { kind: 'punched', wall: '#e8dcbf', finish: 'render', module: 3.0, win: [1.6, 1.5], sill: 0.9, reveal: 0.35, frame: '#5b5f63', glass: DARK, ledge: { d: 0.15, h: 0.25, colour: '#d6c8a8' } } }],
    roof: { parapet: 1.0, coping: '#d6c8a8' },
  },
  // Accra Technical University (Barnes Road). ref: Commons "Accra Technical University Ghana.jpg" (Amuzujoe), "Accra
  // Technical University 2.jpg" and "... 01.jpg" (Serieminou), "View on Accra Technical University.jpg" (Saliousoft), all
  // CC BY-SA 4.0: three- to six-storey blocks of cream render with blue window frames, open galleries behind solid
  // balustrades on one long side; storeys from OSM or the height data.
  ...([
    ['w307927604', 'Accra Technical University BTech Block', 6], ['w775671615', 'Accra Technical University Old Hostel', 6], ['w307927507', 'Accra Technical University Engineering Block', 5],
    ['w966050643', '', 5], ['w307927466', '', 5], ['w307927475', '', 5], ['w882485050', '', 5], ['w881451663', '', 5],
    ['w307927571', 'Accra Technical University New IT Block', 4], ['w775671634', 'Accra Technical University Fashion Block', 4], ['w307927631', 'Accra Technical University SRC Complex', 4],
    ['w307927639', '', 4], ['w307927682', 'Accra Technical University Administration', 3], ['w775671633', '', 3], ['w1105437714', 'Accra Technical University Learning Center', 3],
  ] as [string, string, number][]).map(([id, name, floors]): HeroSpec => ({
    id, ...(name ? { name } : {}), floors, groundH: 3.6, floorH: 3.4,
    skin: [{ skin: { kind: 'punched', wall: '#efe3c4', finish: 'render', module: 3.2, win: [1.8, 1.5], sill: 0.9, reveal: 0.15, frame: '#2f5f9e', glass: DARK } }],
    balconies: [{ sides: 'longest', floors: [1, floors - 1], every: 1, w: 1, depth: 1.8, slab: '#f1ece0', rail: 'solid', railColour: '#e8e2d2' }],
    roof: { parapet: 0.9, coping: '#d9cba8' },
  })),
  // The New Hostel: six storeys round a courtyard, the same cream and blue (the kernel draws the courtyard ring).
  {
    id: 'r4250578', name: 'Accra Technical University New Hostel', floors: 6, groundH: 3.6, floorH: 3.1, skin: [],
    procedural: { roof: 'flat', wall: '#efe3c4', wallMat: 'render' },
  },
  // The GCB branch at 38 Kwame Nkrumah Avenue (Adabraka). ref: Street View (5.55454,-0.21151 h74, low resolution): four
  // storeys of dark blue glass between broad beige stone piers, a stone crown over the middle (its emblem left out).
  {
    id: 'w772867057', floors: 4, groundH: 4.5, floorH: 3.6,
    skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#3d4a5a', mullionW: 0.08, glass: { tint: '#24406a', refl: 0.55 },
      fins: { every: 5, depth: 0.9, w: 1.0, colour: '#cbb89a', above: 2.2 } } }],
    roof: { parapet: 1.4, coping: '#cbb89a' },
  },
  // Environmental Protection Agency, opposite the Registrar General's Department. ref: Street View Starlets 91 Rd Sept
  // 2024 (5.55125,-0.19981 h0; through trees): about six storeys of cream render with long bands of windows under a
  // salmon top. Low confidence: no clear view.
  {
    id: 'w175996698', name: 'Environmental Protection Agency', floors: 6, groundH: 4.0, floorH: 3.4,
    skin: [
      { floors: [5, 5], skin: { kind: 'ribbon', band: '#d9a58c', finish: 'render', glassH: 1.5, sill: 0.9, module: 1.8, mullion: '#5b5f63', glass: DARK, bandD: 0.15 } },
      { skin: { kind: 'ribbon', band: '#ece4d2', finish: 'render', glassH: 1.6, sill: 0.9, module: 1.8, mullion: '#5b5f63', glass: DARK, bandD: 0.2 } },
    ],
    roof: { parapet: 1.0, coping: '#d9a58c' },
  },
];

const area: HeroArea = { id: 'cbd', name: 'Central Accra', bounds: [500, -8200, 2350, -5950], specs };
export default area;
