// Graphic Road, the low frontage 1 (kiosks, sheds, one- and two-storey shops within 12 m of the road), from the
// Obetsebi Lamptey flyover east past the Accra Brewery and the Graphic works to the Kojo Thompson Road end (the route
// streets). Street View look-only, Feb 2016, Aug, Sept and Oct 2024. Written from the batch file. Brands, billboards
// and painted adverts are left out; the wall under them is drawn.
// Not drawn from a spec (the procedural shell stays): ob@364.2,-6075.4, a small outline behind the cream compound wall
// opposite the brewery gate, not to be seen over the wall from either side.
import { bld, frame, glass, kernel, shed, skip } from '../kit';
import type { Hex, HeroSpec, Side } from '../types';

// The market blocks by the Brewery Road junction: three storeys of raw grey-beige render, a roller shutter in every bay
// on every floor of the street fronts, open walkways with steel railings along the upper floors.
const market = (id: string, o: { wall: Hex; front: Side; shutters: Hex[]; rail: Hex; depth: number; finish?: 'render' | 'concrete';
  awnings?: Hex[]; cap?: number; plinth?: number }): HeroSpec => ({
  id, floors: 3, groundH: 3.6, floorH: 3.3,
  ...(o.plinth ? { plinth: o.plinth, plinthWall: { colour: '#dcdcd7' as Hex, finish: 'tile' as const } } : {}),
  skin: [
    { sides: o.front, skin: { kind: 'shops', module: 3.6, pier: o.wall, finish: o.finish ?? 'render', shutters: o.shutters, openH: 2.8, closed: 0.75, glazed: 0 } },
    { skin: { kind: 'punched', wall: o.wall, finish: o.finish ?? 'render', module: 5.0, win: [1.0, 1.2], sill: 1.2, frame: '#3e4246', glass: glass('dark') } },
  ],
  balconies: [{ sides: o.front, floors: [1, 2], every: 1, w: 1, depth: o.depth, slab: o.wall, rail: 'bars', railColour: o.rail }],
  ...(o.awnings ? { ground: { canopies: [{ sides: o.front, depth: 1.3, h: 3.0, colour: o.awnings[0], colours: o.awnings, slope: 0.35, finish: 'fabric' as const }] } } : {}),
  ...(o.cap ? { tiers: [{ floors: [0, 2] as [number, number], cap: { d: o.cap, h: 0.3, colour: o.wall } }] } : {}),
  roof: { parapet: 0.3, coping: o.wall },
});

// The Accra Brewery's front on Graphic Road: low white walls over a red-painted base, a red coping, flat roofs behind.
const brewFront = (id: string): HeroSpec => ({
  id, floors: 1, groundH: 2.2, plinth: 0.9, plinthWall: { colour: '#b8483f', finish: 'render' },
  skin: [{ skin: { kind: 'solid', wall: '#e9e7e1', finish: 'render' } }],
  roof: { parapet: 0.3, coping: '#b8483f' },
});

// The brewery's old gabled warehouses, their gable ends on the road: white walls about five metres high with big
// green-glazed windows in brown frames, grey-beige corrugated roofs, the gable triangles clad in the same sheet.
const SHEET: Hex = '#a39b8c';
const brewShed = (id: string, along: boolean, module: number, winW: number): HeroSpec => {
  const s = bld(id, '', { floors: 1, groundH: 5.4, wall: '#e8e7e2', win: 'green', winW, winH: 1.8, sill: 1.9, module, frame: '#5b4434',
    front: { facing: 15 }, gables: { n: 1, pitch: 0.6, colour: SHEET, finish: 'ribbed', along, overhang: 0.3, ends: SHEET } });
  return s;
};

// A frame whose ground floor is open too (a frame's ground floor otherwise gets lobby glazing): its own skin, given
// explicitly from the ground floor up.
const openFrame = (s: HeroSpec): HeroSpec => ({ ...s, skin: [{ floors: [0, s.floors - 1], skin: s.skin[0].skin }] });

export const specs: HeroSpec[] = [
  // Under the flyover at the circle: a long row of single-storey tyre and parts shops under rusty sheet roofs, blue,
  // green and grey walls, an awning or two (2016); in 2024 only glimpsed over the flyover rail. Low confidence.
  // ref: SV Feb 2016 (5.56106,-0.22900 h180), Aug 2024 (5.56085,-0.22849 h267)
  kernel('w879757414', '', 1, '#a7a596', '#7d5c47', { roof: 'hip', pitch: 0.15, eaves: 0.5, groundH: 3.2 }),
  // An unfinished concrete frame (a yellow two-storey shop in 2016): the ground floor open with cars parked under the
  // first-floor slab, the first floor part walled in blockwork, and on top a storey of bare block walls going up with
  // no roof yet, rebar sticking out of the piers. ref: SV Aug 2024 (5.56090,-0.22859 h189), Mar 2016 (5.56071,-0.22833 h273)
  openFrame(frame('w879757410', 2, { infill: '#8e8a82', frame: '#a8a397', extra: { roof: { parapet: 2.4, coping: '#a39f95', deck: '#8d887f' } } })),
  // A small hut by the railway crossing at the brewery: grimy white walls, a door and one small window, a pyramid roof
  // of brown clay tiles. ref: SV Sept 2024 (5.55573,-0.22013 h189) and (5.55562,-0.21988 h272)
  kernel('w1318141072', '', 1, '#d8d4c8', '#8b5a45', { roof: 'hip', roofMat: 'tile', pitch: 0.5, eaves: 0.5, groundH: 2.8 }),
  // A workshop shelter opposite the Auto Center Ghana vaults: a rusty sheet roof on steel posts and trusses, hung all
  // round with blue tarpaulins down to the ground (drawn as its blue walls, since the posts do not show).
  // ref: SV Sept 2024 (5.55591,-0.22002 h41) and (5.55598,-0.22019 h87)
  kernel('w772708966', '', 1, '#3e6fb0', '#7a5a45', { roof: 'gable', pitch: 0.1, eaves: 0.4, groundH: 3.4 }),
  skip('w1318141098', 'a market stall under a tarpaulin on poles, not a building'),
  // A bus shelter on a tiled plinth: a flat roof with a deep fascia band on slim posts, panels at the back and the ends
  // (all covered in a water brand's advert, left out: drawn in plain pale grey).
  // ref: SV Sept 2024 (5.55545,-0.21933 h223) and (5.55541,-0.21914 h272)
  { id: 'w1318302122', floors: 1, groundH: 3.2,
    skin: [{ skin: { kind: 'open', module: 4.4, colW: 0.15, colour: '#cfd2d4', fascia: 0.9, fasciaColour: '#e3e5e6' } }],
    roof: { parapet: 0, deck: '#cfd2d4' } },
  // Behind the shelter: a single storey of bare grey blockwork patched with red brick, a flat roof. Low confidence.
  // ref: SV Sept 2024 (5.55545,-0.21933 h217)
  kernel('w772710589', '', 1, '#a29d92', '#8c8880', { roof: 'flat', roofMat: 'concrete', wallMat: 'block', groundH: 3.0 }),
  // A metal kiosk beside the shelter: a blue steel frame round a silver roller shutter, a rusty sheet roof on top.
  // ref: SV Sept 2024 (5.55545,-0.21933 h202)
  kernel('w1318302121', '', 1, '#aeb2b5', '#8a6b55', { roof: 'skillion', pitch: 0.08, eaves: 0.3, wallMat: 'metal', groundH: 2.7 }),
  // A public toilet and bath house: cream walls over a dark red-brown dado, a rusty gabled sheet roof and a lower lean-to
  // in front. ref: SV Sept 2024 (5.55543,-0.21923 h186) and (5.55537,-0.21897 h257)
  kernel('w772708971', '', 1, '#e6d29b', '#7d5a42', { roof: 'gable', pitch: 0.25, eaves: 0.4, groundH: 2.9 }),
  // Its lean-to: the same cream walls under a low rusty sheet roof. Low confidence.
  // ref: SV Sept 2024 (5.55543,-0.21923 h195)
  kernel('w772708973', '', 1, '#e6d29b', '#7d5a42', { roof: 'skillion', pitch: 0.12, eaves: 0.3, groundH: 2.5 }),
  // A small room of white render on a blue base, one window, a rusty sheet roof, among the crate stalls.
  // ref: SV Sept 2024 (5.55539,-0.21905 h200)
  kernel('w772708972', '', 1, '#e4e2dc', '#7f6450', { roof: 'skillion', pitch: 0.1, eaves: 0.3, groundH: 2.7 }),
  skip('w772710583', 'a tent stall against the market block in 2024, not a building'),
  // A market block of three storeys in raw grey-beige render: roller shutters in every bay, a walkway with steel
  // railings along the first and second floors at the corner to the junction, green awnings over the ground-floor
  // shops, small dark windows on the side walls. ref: SV Sept 2024 (5.55537,-0.21897 h182), Aug 2024 (5.55536,-0.21870 h239)
  market('w772710579', { wall: '#bfb5a3', front: { facing: 20, spread: 50 }, shutters: ['#a3a7aa', '#93989c'], rail: '#c3c6c7', depth: 1.5, awnings: ['#3f8a5c'] }),
  // The next market block east, the same: three storeys of raw grey-beige render, grey roller shutters along every floor
  // of the front, walkways with steel railings on the upper floors, green and blue awnings over the ground floor.
  // ref: SV Sept 2024 (5.55533,-0.21876 h201) and (5.55539,-0.21905 h128)
  market('w772710580', { wall: '#bbb1a0', front: { facing: 340 }, shutters: ['#9fa3a6', '#8e9397'], rail: '#c3c6c7', depth: 1.6, awnings: ['#3f8a5c', '#2f63a8'] }),
  // A third market block, unpainted grey concrete: shutters on all three floors, beige-painted balustrades along the
  // first and second floors wrapping the cut west corner, the roof slab overhanging, tiled steps along the front.
  // ref: SV Sept 2024 (5.55532,-0.21866 h133) and (5.55529,-0.21847 h221)
  market('w772835810', { wall: '#aaa69c', finish: 'concrete', front: { facing: 345, spread: 40 }, shutters: ['#a0a4a6', '#8f9497'], rail: '#d4c7a3', depth: 1.4,
    cap: 1.6, plinth: 0.45 }),
  // The Accra Brewery's front by the traffic lights (three outlines behind one front): low white walls over a red base
  // band and red piers, a small barred window, a red coping and flat roofs behind; a billboard frame stands in front.
  // ref: SV Sept 2024 (5.55528,-0.21837 h197), (h192) and (h157)
  brewFront('w772836432'),
  brewFront('w772836431'),
  brewFront('w1318302163'),
  // The westernmost of the brewery's gabled warehouses, two big windows under its gable.
  // ref: SV Sept 2024 (5.55517,-0.21805 h221) and (5.55512,-0.21783 h268)
  brewShed('w770241974', false, 4.8, 1.8),
  // The next, wider gable: three big windows of green glass in brown frames, small vents high in the sheet gable.
  // ref: SV Sept 2024 (5.55517,-0.21805 h164) and (5.55512,-0.21783 h253)
  brewShed('w770241973', true, 5.0, 2.3),
  // The third gable, the same. ref: SV Sept 2024 (5.55514,-0.21794 h170) and (5.55509,-0.21771 h249)
  brewShed('w770241972', true, 4.8, 2.2),
  // A two-storey office block at the east end of the row: white render, big green-glazed windows in brown frames on both
  // floors, a string course between them, a gabled grey sheet roof running back from the road (a company billboard on
  // its front left out). ref: SV Sept 2024 (5.55509,-0.21771 h220) and (5.55502,-0.21744 h261)
  bld('w236177437', '', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#e9e8e3', trim: '#dedcd6', ledges: true, win: 'green', winW: 2.2, winH: 1.5,
    sill: 1.0, module: 4.6, frame: '#4d3a2e', front: { facing: 15 }, gables: { n: 1, pitch: 0.3, colour: '#9a9285', finish: 'ribbed', along: true } }),
  // The Graphic works' long front on the road: one tall storey glazed right along in green glass on a grid of white
  // mullions, behind an arcade of cream columns with red bands and shallow arches (drawn round) under a white fascia; a
  // low red-brown sheet roof behind. ref: SV Sept 2024 (5.55507,-0.21762 h142) and (5.55495,-0.21714 h243)
  bld('w236177440', '', { floors: 1, groundH: 5.2, wall: '#ecebe6', front: { facing: 16 }, roof: 'hip', roofColour: '#8e5140', pitch: 0.15, eaves: 2.9,
    arcade: { depth: 2.6, module: 5.4, colour: '#eadfc8', arch: true },
    extra: { skin: [
      { sides: { facing: 16 }, floors: [0, 0], skin: { kind: 'curtain', module: 1.35, mullion: '#e7e8e5', mullionW: 0.09, glass: glass('green', { lit: 'busy' }), transom: 2.6 } },
      { skin: { kind: 'punched', wall: '#ecebe6', module: 5.0, win: [1.4, 1.2], sill: 1.6, frame: '#4a3d33', glass: glass('green') } },
    ] } }),
  // Across the road, the brewery's long low shed: white walls with piers every few metres, a big low-pitched roof of
  // weathered grey asbestos sheet with deep eaves and a raised ridge vent. ref: SV Oct 2024 (5.55514,-0.21754 h81) and
  // (5.55501,-0.21704 h315)
  shed('w626380528', '', 2.6, '#dcdad2', '#6f706c', { roof: 'gable', wallMat: 'render', pitch: 0.22 }),
  // A walk-in ATM booth by the brewery gate, painted all over in its bank's blue (the logo left out), a flat roof with
  // a blue fascia. ref: SV Sept 2024 (5.55468,-0.21611 h253) and (5.55476,-0.21642 h181)
  { id: 'ob@398.1,-6127.4', floors: 1, groundH: 3.0, skin: [{ skin: { kind: 'solid', wall: '#2453a6', finish: 'acp' } }], roof: { parapet: 0.4, coping: '#2453a6' } },
  // Behind the pink compound wall: an unfinished single storey of grey concrete, its flat roof slab bristling with
  // starter bars for the floor to come. ref: SV Oct 2024 (5.55490,-0.21620 h344)
  kernel('w888016534', '', 1, '#a8a398', '#8f8b84', { roof: 'flat', roofMat: 'concrete', groundH: 3.4 }),
  // A gatehouse at a works entrance: white render, one window, a hipped roof of red-brown standing-seam sheet with deep
  // eaves. ref: SV Sept 2024 (5.55445,-0.21521 h208) and (5.55438,-0.21494 h266)
  kernel('w772859658', '', 1, '#e9e8e3', '#a54a38', { roof: 'hip', pitch: 0.3, eaves: 0.8, groundH: 3.0 }),
  // Behind the pink wall: an old single-storey block of weathered grey concrete with a flat roof, grass growing on it.
  // ref: SV Feb 2016 (5.55451,-0.21509 h30), Oct 2024 (5.55462,-0.21539 h94)
  kernel('ob@546.7,-6126.3', '', 1, '#8f8b82', '#7c7a70', { roof: 'flat', roofMat: 'concrete', groundH: 3.3 }),
  // A long store on the road: low walls of ochre-yellow render with piers, a big rusty gabled sheet roof with a raised
  // ridge vent in the middle. ref: SV Oct 2024 (5.55449,-0.21508 h67) and (5.55459,-0.21532 h97)
  shed('w772859650', '', 2.9, '#d4b263', '#80604a', { roof: 'gable', wallMat: 'render', pitch: 0.28 }),
  // An old colonial office on a raised base: grimy cream render, big window openings behind grilles of square bars, a
  // rusty-brown hipped sheet roof with deep eaves and two small chimneys (a club's plaque on the wall).
  // ref: SV Oct 2024 (5.55431,-0.21447 h317) and (5.55435,-0.21465 h62)
  bld('w772859656', '', { floors: 1, groundH: 4.8, wall: '#e2dccd', win: 'dark', bars: '#3b3b3a', winW: 2.4, winH: 1.9, sill: 1.9, module: 4.4,
    frame: '#4a4642', front: { facing: 194 }, roof: 'hip', roofColour: '#7a5947', pitch: 0.22, eaves: 0.9 }),
  // A gatehouse at the corner behind the market women's pitches: cream render, a window and a door, a hipped roof of
  // red-brown standing-seam sheet with deep eaves. ref: SV Sept 2024 (5.55426,-0.21443 h197) and (5.55433,-0.21472 h128)
  kernel('w772859657', '', 1, '#e2ddd0', '#a3503a', { roof: 'hip', pitch: 0.35, eaves: 0.8, groundH: 3.1 }),
  // Down the slope behind the road's railing: a low building under a red standing-seam roof, seen from above.
  // ref: SV Oct 2024 (5.55430,-0.21429 h358); hidden behind the colonial block from (5.55433,-0.21455 h66)
  kernel('w772859663', '', 1, '#dcd8ce', '#b0463b', { roof: 'skillion', pitch: 0.1, eaves: 0.4, groundH: 2.8 }),
  // A small single storey at the back of a fenced lot, tan walls under a low rusty skillion roof. Low confidence.
  // ref: SV Sept 2024 (5.55420,-0.21407 h168) and (5.55421,-0.21379 h246)
  kernel('w772861893', '', 1, '#c9ab92', '#7d6f62', { roof: 'skillion', pitch: 0.1, eaves: 0.3, groundH: 2.6 }),
  // A yard of old single-storey workshops behind a wall: yellow render, green fascia boards, rusty sheet roofs (the east
  // part derelict, its roof fallen in on the trusses), a long shelter on posts along the front under the trees.
  // ref: SV Oct 2024 (5.55438,-0.21345 h347) and (5.55429,-0.21384 h41)
  kernel('w626380516', '', 1, '#d9c06a', '#7a5844', { roof: 'hip', pitch: 0.2, eaves: 0.6, groundH: 3.0 }),
  skip('w772859669', 'demolished: an open lot behind a mesh fence in 2024'),
  // Behind the compound wall with razor wire: a single storey of cream render, its gable end with a stepped parapet, a
  // dark grey sheet roof. ref: SV Oct 2024 (5.55447,-0.21323 h322) and (5.55435,-0.21352 h35)
  kernel('ob@738.8,-6131.3', '', 1, '#e0d6b8', '#5e6264', { roof: 'gable', pitch: 0.25, eaves: 0.4, groundH: 3.4 }),
  // The block behind it, the same cream render and dark grey sheet roof over a verandah with red-painted railings.
  // ref: SV Oct 2024 (5.55447,-0.21323 h341) and (5.55438,-0.21345 h26)
  kernel('w626380512', '', 1, '#e0d6b8', '#5e6264', { roof: 'gable', pitch: 0.2, eaves: 0.6, groundH: 3.6 }),
  // A low shed just behind the tall compound wall, only its rusty sheet roof showing over the razor wire.
  // ref: SV Oct 2024 (5.55469,-0.21283 h329)
  kernel('w772863472', '', 1, '#d8d0bc', '#7c5a45', { roof: 'gable', pitch: 0.2, eaves: 0.4, groundH: 2.6 }),
  // A warehouse behind a concrete compound wall: ochre-yellow render, two gabled bays end-on to the road under rusty
  // red-brown sheet roofs with dark fascias, a small hooded vent high in each gable.
  // ref: SV Sept 2024 (5.55465,-0.21274 h137) and (5.55480,-0.21245 h191)
  bld('w236177458', '', { floors: 1, groundH: 5.0, wall: '#d6bf7f', blank: 'all', gables: { n: 2, pitch: 0.35, colour: '#7b4b3b', finish: 'ribbed', along: true } }),
];
