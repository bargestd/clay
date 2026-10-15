// Nsawam Road (N6) at its northern end: Achimota and St John's, from the shops opposite Achimota Mall down past the
// Achimota flyover to the ABC junction, batch 1 (the route streets). Street View look-only, Oct 2024 (two Mar and Apr
// 2016 views for the blocks by the mall's gate). Written from the batch file. Brands, logos, billboards, banners and
// murals are left out; the walls under them are drawn.
//
// Left out (the procedural shell stays): ob@-2272.3,2724.5 (the kiosk at the roundabout under the flyover, south of
// Achiaa House; the big poster frame standing below the deck hides it in its own near and far views and in Achiaa
// House's far view, the only pictures that face it, and Achiaa House itself hides it in that building's near view).
// Skipped: ob@-2516.6,3276.1 (an open yard behind a poster wall in front of Unity House), and ob@-2161.3,2571.7 and
// ob@-2156.5,2567.7 (the rooftop room and telecom mast of the white block w608785301, detected as two footprints of their
// own in front of it; the mast is drawn on w608785301).
import { bld, glass, kernel, shed, skip } from '../kit';
import type { Glass, HeroSpec, Hex, SkinRule } from '../types';

// the green four-storey block at Taifa (two footprints, one building)
const GREEN: Hex = '#a5cb8b';
const RAW_BLOCK: Hex = '#8f8274';
// openings not glazed yet: dark holes, no rooms behind
const HOLE: Glass = { tint: '#1e2124', refl: 0.05, rooms: false, lit: 'never' };
// Achiaa House and the purple glass block's cladding
const PURPLE: Hex = '#7a4ea6';
// the white blocks at the ABC junction
const ABC_WHITE: Hex = '#e6e9e9';
const ABC_TRIM: Hex = '#cfd5d8';
// the peach college block at St John's
const PEACH: Hex = '#e2ae86';

/** The green four-storey block: shops on the ground floor, two floors of green render behind deep balconies with solid
 *  green upstands on thin white posts, the top floor still bare blockwork with empty openings, a dark low hipped roof. */
function greenBlock(id: string, shops: boolean): HeroSpec {
  const skin: SkinRule[] = [];
  if (shops) {
    skin.push({ sides: { facing: 240 }, floors: [0, 0], skin: { kind: 'shops', module: 3.4, pier: GREEN, finish: 'render',
      shutters: ['#8e9294', '#2f3f8a', '#b8322e'], closed: 0.6, glazed: 0.1, openH: 3.0 } });
  }
  skin.push(
    { floors: [3, 3], skin: { kind: 'punched', wall: RAW_BLOCK, finish: 'concrete', module: 3.2, win: [1.6, 1.0], sill: 1.0, reveal: 0.2, frame: RAW_BLOCK, glass: HOLE } },
    { sides: { facing: 240 }, skin: { kind: 'punched', wall: GREEN, finish: 'render', module: 3.4, win: [1.4, 1.3], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: glass('dark'), bars: '#3a3c3e' } },
    { skin: { kind: 'punched', wall: GREEN, finish: 'render', module: 5.0, win: [1.0, 1.1], sill: 1.0, reveal: 0.15, frame: '#3e4246', glass: glass('dark') } },
  );
  return {
    id, floors: 4, groundH: 4.0, floorH: 3.1, skin,
    balconies: [{ sides: { facing: 240 }, floors: [1, 2], every: 1, w: 1, depth: 1.6, slab: GREEN, rail: 'solid', railColour: GREEN }],
    ground: { arcade: [{ sides: { facing: 240 }, floors: 3, module: 4.4, depth: 1.6, colW: 0.25, colour: '#e6e6e1' }] },
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#4e4842', wall: RAW_BLOCK, pitch: 0.18, overhang: 0.9, roofOnly: true },
  };
}

export const specs: HeroSpec[] = [
  // --- Taifa, opposite Achimota Mall ---

  // Three storeys of salmon-peach render facing the road across a wide forecourt: brown roller shutters on the shops
  // below a band of breeze blocks, an open gallery with dark steel railings on the first floor and one with grey railings
  // on the second, square piers up the front, the parapet still raw grey blockwork.
  // ref: SV Oct 2024 (5.64190,-0.24463 h217; 5.64166,-0.24448 h254)
  bld('ob@-2760.1,3487.8', '', { floors: 3, groundH: 4.0, floorH: 3.2, wall: '#e3a678', trim: '#efdcb8', front: { facing: 60 },
    win: 'dark', winW: 1.2, winH: 1.4, module: 3.0, shops: true, shopModule: 4.2, shutters: ['#7c3f2b', '#8a4a33'], shopsClosed: 0.6, shopsGlazed: 0.05,
    balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.4, rail: 'bars', colour: '#5c5f62', slab: '#efdcb8' },
    extra: {
      ground: { arcade: [{ sides: { facing: 60 }, floors: 3, module: 4.4, depth: 1.4, colW: 0.4, colour: '#e3a678' }] },
      roof: { parapet: 1.0, coping: '#a29d93' },
    } }),
  // Three storeys of grey cement render never painted, under a maroon hipped sheet roof with two small gables over the
  // middle bays: windows behind white grilles at the ends, recessed balconies with white railings in the middle, shops
  // under blue and red awnings on the ground floor.
  // ref: SV Oct 2024 (5.64125,-0.24409 h40; 5.64152,-0.24427 h80)
  bld('w698002938', '', { floors: 3, groundH: 3.8, floorH: 3.1, wall: '#bdb7ab', trim: '#b3ada1', front: { facing: 240 },
    win: 'dark', winW: 1.4, winH: 1.4, module: 3.2, bars: '#d9d5cd', shops: true, shutters: ['#3c6e5a', '#2f4f8a', '#8e9294'], shopsClosed: 0.5,
    awnings: ['#2f5aa0', '#c8343a'], balcony: { floors: [1, 2], every: 2, w: 1, depth: 0.6, rail: 'bars', colour: '#e0ded8', slab: '#b3ada1' },
    roof: 'hip', roofColour: '#7d2f30', pitch: 0.3, eaves: 0.6 }),
  // The green four-storey block on the road (with the pharmacy): see greenBlock. Both its footprints carry the same
  // building; this one is the front on the road, the next the deeper part behind it. Its OSM height is the top
  // floor's, which is still bare blockwork in 2024.
  // ref: SV Oct 2024 (5.64111,-0.24400 h44; 5.64132,-0.24414 h91)
  greenBlock('w698001259', true),
  // ref: SV Oct 2024 (5.64105,-0.24396 h46; 5.64125,-0.24409 h81)
  greenBlock('w698001258', false),
  // Its two-storey continuation along the road in the same light green: shops behind blue, grey and timber shutters,
  // a first-floor walkway behind a solid green upstand (a breeze-block panel in it) on slanting white posts, windows
  // behind grilles, a low rusty sheet roof reaching out over the walkway.
  // ref: SV Oct 2024 (5.64091,-0.24387 h38; 5.64111,-0.24400 h88)
  bld('w698001260', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: GREEN, front: { facing: 241 }, win: 'dark', winW: 1.6, winH: 1.3, module: 3.4,
    bars: '#3a3c3e', shops: true, shutters: ['#2f3f8a', '#8e9294', '#c2a77c'], shopsClosed: 0.7, shopsGlazed: 0.05,
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.6, rail: 'solid', colour: GREEN, slab: GREEN },
    roof: 'hip', roofColour: '#8a5f45', pitch: 0.12, eaves: 1.8,
    extra: { ground: { arcade: [{ sides: { facing: 241 }, floors: 2, module: 4.6, depth: 1.6, colW: 0.25, colour: '#e6e6e1' }] } } }),
  // Twyford House (its name in letters across the front; the Ecobank St John's branch and a bathroom showroom on the
  // ground floor): three storeys of khaki render between cream pilasters and floor bands, wide dark-framed windows,
  // strips of green glass block at the corners, a glazed ground floor, a pale green hipped sheet roof with two gables
  // over the front.
  // ref: SV Oct 2024 (5.64063,-0.24370 h41; 5.64084,-0.24383 h80)
  bld('w698001263', 'Twyford House', { floors: 3, groundH: 4.2, floorH: 3.4, wall: '#b8ab90', trim: '#eadfbf', front: { facing: 283, spread: 50 },
    win: 'clear', frame: '#2f3133', winW: 1.8, winH: 1.4, module: 3.6, pilasters: true, ledges: true,
    shops: true, shopModule: 3.6, shopsClosed: 0, shopsGlazed: 0.85,
    roof: 'hip', roofColour: '#8fa08c', pitch: 0.25, eaves: 0.6 }),
  // Behind Twyford House: a low box of cream metal panels with pipes along its top (a plant room behind the
  // forecourt), flat-roofed.
  // ref: SV Oct 2024 (5.64049,-0.24361 h48; 5.64070,-0.24374 h98)
  shed('w698001262', '', 3.0, '#d6c9ae', '#9c968b', { roof: 'flat', wallMat: 'metal' }),
  // In front of the blue-and-white chequered tower (Unity House): a yard of parked cars behind a wall of posters; the
  // tower stands behind it and the ECG office's green roof to the south. Nothing is built on this footprint in 2024.
  // ref: SV Oct 2024 (5.63967,-0.24310 h94; 5.64001,-0.24330 h122)
  skip('ob@-2516.6,3276.1', 'an open yard behind a poster wall in front of unity house'),
  // The taxi drivers' union office at the St John's lorry park: a small single-storey office in blue and white striped
  // panels under a low sheet roof, behind the market stalls.
  // ref: SV Oct 2024 (5.63903,-0.24268 h61; 5.63922,-0.24281 h97)
  kernel('w609574721', "GPRTU of TUC, St Johns Taxi Drivers Local Union, Equity Assurance Company Agency office", 1, '#d5dce4', '#a09687',
    { roof: 'hip', pitch: 0.15, groundH: 3.0, wallMat: 'metal' }),

  // --- the west side by the mall's gate ---

  // Two storeys of cream-yellow render behind a compound wall painted in red and navy zigzags: an open verandah with a
  // solid rendered balustrade across the first floor, brown-framed windows, a flat roof.
  // ref: SV Oct 2024 (5.63774,-0.24196 h228; 5.63749,-0.24181 h264)
  bld('ob@-2467.0,3031.5', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#e9cf8e', trim: '#e0c07c', front: { facing: 64 },
    win: 'dark', frame: '#6b4a35', winW: 1.3, winH: 1.4, module: 3.4,
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.4, rail: 'solid', colour: '#e0c07c' }, parapet: 0.6 }),
  // Three storeys of beige render not yet painted: a bar on the ground floor, a gallery with railings on the first
  // floor, an open loggia with white railings and white louvre windows on the second, a grey hipped metal roof with a
  // blue fascia.
  // ref: SV Oct 2024 (5.63737,-0.24173 h226; 5.63712,-0.24158 h263)
  bld('ob@-2445.3,2998.2', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#cdbea4', front: { facing: 66 },
    win: 'louvre', frame: '#e8e8e4', winW: 1.3, winH: 1.4, module: 3.2, shops: true, shopsClosed: 0.4,
    balcony: { floors: [1, 2], every: 2, w: 1, depth: 1.0, rail: 'bars', colour: '#d9d9d4', slab: '#cdbea4' },
    roof: 'hip', roofColour: '#8e9aa2', pitch: 0.3, eaves: 0.6 }),
  // A narrow three-storey tower of the same beige render between its neighbours, an arched louvre window in its top
  // floor, white-framed blue windows, a steep pyramid roof of grey-blue sheet with a blue fascia.
  // ref: SV Oct 2024 (5.63737,-0.24173 h226), Mar 2016 (5.63729,-0.24172 h235)
  bld('ob@-2432.9,2995.7', '', { floors: 3, groundH: 3.6, floorH: 3.4, wall: '#cfc0a6', front: { facing: 66 },
    win: 'blue', frame: '#e8e8e4', winW: 1.1, winH: 1.3, module: 3.0,
    roof: 'hip', roofColour: '#6f7f8c', pitch: 0.9, eaves: 0.5 }),
  // Three storeys of dark grey render behind pale round columns that rise to the eaves, a continuous balcony with steel
  // railings on each upper floor, green-tinted windows, glazed shopfronts in gold-brown frames on the ground floor, a
  // copper-coloured hipped sheet roof with two gables over the front (an outside stair up the north end). The eaves
  // reach out over the columns, as they do on the street (a shallower overhang hid the roof behind the arcade's top).
  // ref: SV Oct 2024 (5.63725,-0.24166 h228; 5.63700,-0.24150 h267)
  bld('ob@-2431.4,2981.1', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#5e6366', trim: '#4d5154', front: { facing: 66 },
    win: 'green', frame: '#2f3335', winW: 1.2, winH: 1.4, module: 3.6, shops: true, shopModule: 4.2, shutters: ['#9a8256'], shopsClosed: 0.1, shopsGlazed: 0.8,
    balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.6, rail: 'bars', colour: '#c4c6c7', slab: '#4d5154' },
    roof: 'hip', roofColour: '#bb7b58', pitch: 0.3, eaves: 1.9,
    extra: { ground: { arcade: [{ sides: { facing: 66 }, floors: 3, module: 4.2, depth: 1.6, colW: 0.35, colour: '#dcdcd7' }] } } }),

  // --- St John's, below the flyover ramps (most of these are seen from the flyover's deck) ---

  // Three storeys of grey render with patches of new beige plaster: shops with blue doors on a paler ground floor, a
  // first-floor balcony behind a solid grey upstand with windows behind white grilles, a projecting hood over it, a pale
  // grey hipped sheet roof with a small gable in the middle.
  // ref: SV Oct 2024 (5.63576,-0.24073 h259; 5.63547,-0.24056 h292)
  bld('w608787059', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#9ca2a7', trim: '#8f969b', base: '#d3d6d8', front: { facing: 56 },
    win: 'dark', winW: 1.4, winH: 1.4, module: 3.4, bars: '#dedcd6', ledges: true, shops: true, shutters: ['#2f4f9a', '#3a5fa8'], shopsClosed: 0.5,
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.2, rail: 'solid', colour: '#9ca2a7', slab: '#8f969b' },
    roof: 'hip', roofColour: '#9aa0a2', pitch: 0.2, eaves: 0.6 }),
  // Two long storeys of brick-red render behind a yellow and red compound wall ("CRA HOUSE" on a small board): wide
  // groups of glass louvres on the first floor, high louvres and doors below, a low rusty sheet roof.
  // ref: SV Oct 2024 (5.63583,-0.24066 h72; 5.63605,-0.24079 h100)
  bld('w608717084', "Play 'N' Learn Children's Books & Toys", { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#a24a3e', front: { facing: 234 },
    win: 'louvre', frame: '#d8d4cc', winW: 2.4, winH: 1.3, module: 4.6,
    roof: 'hip', roofColour: '#8a5a3e', pitch: 0.15, eaves: 0.5 }),
  // A long two-storey row of shops by the flyover ramp: lock-ups on the ground floor, more shops along an open
  // first-floor gallery with dark railings, a low gabled roof of grey-brown corrugated sheet over both, reaching out
  // over the gallery.
  // ref: SV Oct 2024 (5.63547,-0.24056 h263; 5.63529,-0.24044 h294)
  bld('w608787065', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#dcd8cc', front: { facing: 54 }, win: 'dark', winW: 1.2, winH: 1.8, module: 3.4,
    sill: 0.3, shops: true, shutters: ['#2f6f8f', '#3b7f5f', '#8a8e90'], shopsClosed: 0.5,
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.4, rail: 'bars', colour: '#2e3a3c', slab: '#bdb8ac' },
    roof: 'gable', roofColour: '#80786c', pitch: 0.15, eaves: 1.6 }),
  // A narrow three-storey block of peach render at the end of that row, an outside stair with black steel railings up
  // to a first-floor balcony, a few dark doors and windows, an olive-green hipped sheet roof.
  // ref: SV Oct 2024 (5.63538,-0.24050 h246; 5.63521,-0.24039 h289)
  kernel('w608787066', '', 3, '#ecd0bb', '#8c9258', { roof: 'hip', pitch: 0.25, floorH: 3.0 }),
  // A purple and glass office of two tall storeys on the east side: a glass front curving round its corners between
  // purple cladding, a deep purple band on top (an eyebrow cut into it) hiding a hipped roof, a lattice telecom mast
  // rising from the roof (the bank's logo on the band left out).
  // ref: SV Oct 2024 (5.63525,-0.24030 h48; 5.63546,-0.24043 h78)
  {
    id: 'w608717063', floors: 2, groundH: 4.6, floorH: 4.0,
    skin: [
      { sides: { facing: 239, spread: 60 }, skin: { kind: 'curtain', module: 1.5, mullion: '#4d3570', glass: glass('dark', { tint: '#24313f' }) } },
      { skin: { kind: 'punched', wall: PURPLE, finish: 'acp', module: 3.0, win: [1.4, 2.0], sill: 0.8, reveal: 0.1, frame: '#4d3570', glass: glass('dark') } },
    ],
    roof: { parapet: 0, crown: { h: 3.2, inset: 0, skin: { kind: 'solid', wall: PURPLE, finish: 'acp' } }, antennas: { n: 1, h: 22 } },
  },
  // The five-storey tower behind it (out of the frontage buffer, added from the same picture): a white-panelled ground
  // floor with an ATM and glazed shop windows, four floors of blue glass in a purple frame on the front to the flyover,
  // purple cladding on the other sides, a white panelled band on top (its sign left out).
  // ref: SV Oct 2024 (5.63525,-0.24030 h48)
  {
    id: 'w614973196', floors: 5, groundH: 4.2, floorH: 3.4,
    skin: [
      { floors: [0, 0], skin: { kind: 'punched', wall: '#e8e8e5', finish: 'acp', module: 3.2, win: [2.4, 2.8], sill: 0.4, reveal: 0.1, frame: '#8a8f94', glass: glass('dark') } },
      { sides: { facing: 239, spread: 50 }, skin: { kind: 'curtain', module: 1.4, mullion: '#6b3f93', glass: glass('blue') } },
      { skin: { kind: 'punched', wall: PURPLE, finish: 'acp', module: 4.0, win: [1.2, 1.8], sill: 0.9, reveal: 0.1, frame: '#4d3570', glass: glass('blue') } },
    ],
    roof: { parapet: 0, crown: { h: 2.6, inset: 0, skin: { kind: 'solid', wall: '#ecebe8', finish: 'acp' } } },
  },
  // Achiaa House (its name on the front; an Ecobank sign on its fascia): two storeys of off-white render, a first-floor
  // gallery with blue steel railings in front of tall white-framed windows, a long low hipped roof of grey sheet with
  // solar panels on it, reaching out over the gallery.
  // ref: SV Oct 2024 (5.63504,-0.24028 h216), (5.63463,-0.24002 h269)
  bld('w652491741', 'Achiaa House', { floors: 2, groundH: 3.6, floorH: 3.3, wall: '#e9e7e0', trim: '#d9d6cd', front: { facing: 57 },
    win: 'clear', frame: '#f0efea', winW: 1.4, winH: 2.0, module: 3.0, sill: 0.4, shops: true, shutters: ['#3b5fa0', '#8e9396'],
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.6, rail: 'bars', colour: '#3d5f9e', slab: '#d9d6cd' },
    roof: 'hip', roofColour: '#9b9d9c', pitch: 0.15, eaves: 1.8 }),
  // A long single storey below the flyover, pale walls under a low rusty sheet roof, seen only from the deck.
  // ref: SV Oct 2024 (5.63392,-0.23957 h260; 5.63367,-0.23941 h290)
  kernel('w608785305', '', 1, '#d8d6c2', '#9a7457', { roof: 'hip', pitch: 0.15, groundH: 3.4 }),
  // Four footprints west of the flyover that show only as low rusty roofs among banana plants, palms and big trees: the
  // 11 to 15 m of the height data is the tree canopy. Single storeys under sheet roofs; low confidence on their walls.
  // ref: SV Oct 2024 (5.63376,-0.23946 h248 and h231; 5.63359,-0.23936 h282)
  kernel('w608785304', '', 1, '#d4c7b0', '#8b6448', { roof: 'gable', pitch: 0.2, groundH: 3.2 }),
  kernel('w608785303', '', 1, '#d4c7b0', '#7f6a58', { roof: 'gable', pitch: 0.2, groundH: 3.2 }),
  kernel('w608785302', '', 1, '#d4c7b0', '#8b6448', { roof: 'skillion', pitch: 0.12, groundH: 2.8 }),
  // A new four-storey block going up on the east side in 2024: the ground floor an open concrete frame, the first floor
  // still open, the two floors above glazed in dark glass between the frame's columns and slabs, both ends clad in
  // silver-grey panels with a few square windows, a raw concrete band along the top.
  // ref: SV Oct 2024 (5.63342,-0.23916 h37; 5.63370,-0.23934 h76)
  {
    id: 'w1534950185', floors: 4, groundH: 4.2, floorH: 3.5,
    skin: [
      { floors: [0, 1], skin: { kind: 'frame', frame: '#b3ab9e', finish: 'concrete', module: 4.8, colW: 0.45, colD: 0.08, slabH: 0.4, slabD: 0.1, recess: 3.5,
        infill: { kind: 'solid', wall: '#6f6a62', finish: 'concrete' } } },
      { skin: { kind: 'frame', frame: '#b3ab9e', finish: 'concrete', module: 4.8, colW: 0.45, colD: 0.08, slabH: 0.4, slabD: 0.1, recess: 0.3,
        infill: { kind: 'curtain', module: 1.6, mullion: '#3a3f44', glass: glass('dark') } } },
    ],
    parts: [0.085, 0.915].map((at) => ({
      anchor: { side: { facing: 239 }, at, w: 6.8, d: 13.0, out: 0.1 }, floors: [1, 3] as [number, number],
      skin: [{ skin: { kind: 'punched' as const, wall: '#b8bec5' as Hex, finish: 'acp' as const, module: 4.0, win: [1.0, 1.0] as [number, number], sill: 1.0, reveal: 0.1,
        frame: '#5d6166' as Hex, glass: glass('dark') } }],
      roof: { parapet: 1.0, coping: '#b8bec5' as Hex },
    })),
    roof: { parapet: 1.0, coping: '#b0a898' },
  },
  // A small single storey hidden in the trees behind the roadside shacks (a rusty roof glimpsed). Low confidence.
  // ref: SV Oct 2024 (5.63367,-0.23941 h240)
  kernel('w615184101', '', 1, '#d4c7b0', '#8b6448', { roof: 'skillion', pitch: 0.12, groundH: 2.6 }),
  // The rooftop room and the mast of the white block behind (next spec), seen by the footprint data as buildings of
  // their own in front of it.
  skip('ob@-2161.3,2571.7', 'the rooftop room of the white block w608785301, a duplicate'),
  // Two storeys of white render beside the flyover deck: shops on the ground floor, a gallery with maroon steel
  // railings along the first floor in front of brown doors, a pale blue band at the slabs, a roof terrace behind
  // maroon railings with column stubs and their bars waiting for another storey, an open concrete room on the roof
  // carrying a lattice telecom mast. The building seems to stand 15 m or so nearer the road than this footprint.
  // ref: SV Oct 2024 (5.63350,-0.23930 h221; 5.63333,-0.23920 h256; 5.63341,-0.23925 h239)
  bld('w608785301', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#ebe9e3', trim: '#a9bccb', front: { facing: 69 },
    win: 'dark', frame: '#6b4a34', winW: 1.1, winH: 2.1, module: 4.0, sill: 0.2, shops: true, shopsClosed: 0.4,
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.5, rail: 'bars', colour: '#7b302b', slab: '#a9bccb' },
    extra: {
      roof: { parapet: 0.5, coping: '#ebe9e3' },
      parts: [{ anchor: { side: { facing: 69 }, at: 0.55, w: 12, d: 8, out: -2 }, floors: [2, 2],
        skin: [{ skin: { kind: 'frame', frame: '#b3ada3', finish: 'concrete', module: 3.6, colW: 0.35, colD: 0.05, slabH: 0.3, slabD: 0.1, recess: 2.0,
          infill: { kind: 'solid', wall: '#8f887d', finish: 'concrete' } } }],
        roof: { parapet: 0.3, coping: '#b3ada3', antennas: { n: 1, h: 18 } } }],
    } }),
  skip('ob@-2156.5,2567.7', 'the telecom mast base on the white block w608785301, a duplicate'),
  // Three storeys of peach render (a college's banners on the front): galleries with black lattice railings on the
  // first and second floors in front of cream walls and dark windows, a parapet of peach breeze blocks round the roof,
  // a stair head on top, shops and a reception on the ground floor.
  // ref: SV Oct 2024 (5.63286,-0.23891 h256; 5.63314,-0.23908 h214)
  bld('ob@-2138.0,2519.2', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: PEACH, trim: '#e9c4a2', front: { facing: 57 },
    win: 'dark', winW: 1.2, winH: 1.5, module: 3.2, shops: true, shopsClosed: 0.3, shopsGlazed: 0.3,
    balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.5, rail: 'lattice', colour: '#2b2b2b', slab: PEACH }, parapet: 1.0, plant: 1 }),
  // Its back wing, the same peach render with small windows and the breeze-block parapet.
  // ref: SV Oct 2024 (5.63286,-0.23891 h242; 5.63314,-0.23908 h210)
  bld('ob@-2141.6,2505.7', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: PEACH, trim: '#e9c4a2', win: 'dark', winW: 1.0, winH: 1.2, module: 3.4, parapet: 1.0 }),

  // --- down to the ABC junction ---

  // A single storey with a tall gabled front, painted teal (a mural over its upper wall left out), big windows, a pale
  // blue hipped sheet roof with a water tank, in a car park on the east side.
  // ref: SV Oct 2024 (5.63182,-0.23815 h52; 5.63203,-0.23829 h85)
  kernel('w608705191', 'Samsung Retail Shop', 1, '#2f8c99', '#6b96bd', { roof: 'hip', pitch: 0.35, groundH: 4.4 }),
  // Narpo Hotels (its name on the front): four storeys of cream render; the end towards the road has wide windows of
  // blue glass in white frames and a stepped parapet over one bay rising above the eaves; the long south-east side has
  // pairs of smaller blue windows and air-conditioners on thin ledges; a red-brown hipped sheet roof.
  // ref: SV Oct 2024 (5.63125,-0.23789 h242; 5.63100,-0.23773 h278)
  {
    id: 'w697398539', name: 'Narpo Hotels', floors: 4, groundH: 3.6, floorH: 3.2,
    skin: [
      { sides: { facing: 43 }, skin: { kind: 'punched', wall: '#ecebe4', finish: 'render', module: 3.9, win: [3.0, 2.0], sill: 0.7, reveal: 0.12, frame: '#eceae4', glass: glass('blue'), lights: 3 } },
      { sides: { facing: 134 }, skin: { kind: 'punched', wall: '#ecebe4', finish: 'render', module: 3.2, win: [1.6, 1.5], sill: 0.9, reveal: 0.15, frame: '#eceae4', glass: glass('blue'), lights: 2 } },
      { skin: { kind: 'punched', wall: '#ecebe4', finish: 'render', module: 4.5, win: [1.2, 1.3], sill: 0.9, reveal: 0.15, frame: '#eceae4', glass: glass('blue') } },
    ],
    parts: [{ anchor: { side: { facing: 43 }, at: 0.3, w: 8.5, d: 1.0, out: 0.15 }, floors: [4, 4], floorH: 2.6, base: 4,
      skin: [{ skin: { kind: 'solid', wall: '#ecebe4', finish: 'render' } }], roof: { parapet: 0, coping: '#ecebe4' } }],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#8a5a48', wall: '#ecebe4', pitch: 0.25, overhang: 0.8, roofOnly: true },
  },
  // A row of timber and metal lock-up kiosks on the gravel by the road, rusty and grey-green sheet roofs; these four
  // footprints are four of them.
  // ref: SV Oct 2024 (5.63040,-0.23727 h55)
  kernel('w614879978', 'ABC Junction Mini Cargo Hiring Company', 1, '#6f5b49', '#7e8c84', { roof: 'gable', pitch: 0.15, groundH: 2.8, wallMat: 'metal' }),
  // ref: SV Oct 2024 (5.63010,-0.23706 h54)
  kernel('w615189146', 'Sisters Special Food', 1, '#5d554c', '#7d8a80', { roof: 'gable', pitch: 0.15, groundH: 2.8, wallMat: 'metal' }),
  // ref: SV Oct 2024 (5.62974,-0.23682 h52; 5.62992,-0.23694 h93)
  kernel('w614879995', 'Rebigin Boutique', 1, '#8d6249', '#8a6c55', { roof: 'gable', pitch: 0.12, groundH: 2.8, wallMat: 'metal' }),
  // ref: SV Oct 2024 (5.62967,-0.23678 h56)
  kernel('w609535457', '', 1, '#93664a', '#8a6c55', { roof: 'flat', groundH: 2.6, wallMat: 'metal' }),
  // At the ABC junction: two storeys of white render with a blue tint, shops under green and blue awnings, a gallery on
  // slim columns with dark steel railings along the first floor, a thin roof slab overhanging.
  // ref: SV Oct 2024 (5.62943,-0.23661 h48; 5.62967,-0.23678 h82)
  bld('w609152336', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: ABC_WHITE, trim: ABC_TRIM, front: { facing: 238 },
    win: 'dark', winW: 1.3, winH: 1.4, module: 3.6, shops: true, shutters: ['#6a4c8a', '#8e9294'], awnings: ['#2f8a5a', '#5b8fc0'],
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.5, rail: 'bars', colour: '#3a3d40', slab: ABC_TRIM }, parapet: 0.3,
    extra: { tiers: [{ floors: [0, 1], cap: { d: 0.7, h: 0.25, colour: '#b9a68e' } }] } }),
  // Two storeys of white render on the road side, open grassland behind: shops below, slim columns and a first-floor
  // gallery with red-brown balusters on one half, red-framed windows between red pilasters on the other, a terracotta
  // hipped roof.
  // ref: SV Oct 2024 (5.62940,-0.23669 h259; 5.62916,-0.23653 h291)
  bld('w611255421', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#ebe5d8', trim: '#a23d30', front: { facing: 56 },
    win: 'dark', frame: '#9c3a2e', winW: 1.4, winH: 1.4, module: 2.6, pilasters: true, shops: true, shopsGlazed: 0.3,
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.2, rail: 'bars', colour: '#a23d30', slab: '#e3ddd0' },
    roof: 'hip', roofColour: '#a8553e', roofMat: 'tile', pitch: 0.4, eaves: 0.6 }),
  // The three-storey end of the white block at the ABC junction, in the same white: balconies with dark railings on the
  // first and second floors, a thin brown-edged roof slab overhanging.
  // ref: SV Oct 2024 (5.62930,-0.23653 h52; 5.62955,-0.23670 h85)
  bld('w609149374', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: ABC_WHITE, trim: ABC_TRIM, front: { facing: 237 },
    win: 'dark', winW: 1.3, winH: 1.4, module: 3.6, shops: true, shutters: ['#8e9294', '#2f6fa0'],
    balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.4, rail: 'bars', colour: '#3a3d40', slab: ABC_TRIM }, parapet: 0.3,
    extra: { tiers: [{ floors: [0, 2], cap: { d: 0.7, h: 0.25, colour: '#b9a68e' } }] } }),
  // The ABC junction stop: an open shelter of steel posts under a red sheet roof, poster boards and benches beneath.
  // ref: SV Oct 2024 (5.62930,-0.23653 h47; 5.62955,-0.23670 h105)
  {
    id: 'w614891502', name: 'ABC', floors: 1, groundH: 2.8,
    skin: [{ skin: { kind: 'open', module: 3.0, colW: 0.12, colour: '#4d5154', fascia: 0.35, fasciaColour: '#b4393b' } }],
    roof: { parapet: 0, deck: '#b4393b' },
  },
  // Two storeys of beige render behind a grey compound wall, blue-glazed windows, a dark green hipped sheet roof with
  // a water tank. ref: SV (no date, 5.62924,-0.23658 h244; 5.62900,-0.23643 h277)
  bld('w611255417', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#dccbb2', front: { facing: 55 },
    win: 'blue', frame: '#e8e6e0', winW: 1.2, winH: 1.3, module: 3.6,
    roof: 'hip', roofColour: '#3f6a50', pitch: 0.28, eaves: 0.6 }),
  // A pale blue metal kiosk with a low rusty roof in the row of kiosks south of the junction.
  // ref: SV Oct 2024 (5.62911,-0.23640 h53)
  kernel('w614891504', 'Nhyiraba Catering Services', 1, '#78a8bd', '#8a6d55', { roof: 'flat', groundH: 2.6, wallMat: 'metal' }),
];
