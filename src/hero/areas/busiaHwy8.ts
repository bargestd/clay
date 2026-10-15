// Dr. Busia High Street from Odorkor to Darkuman Junction, the low frontage 2 (the route streets): the kiosks, lock-up
// rows, container shops and stall shelters along both sides, and the one- and two-storey shop blocks between them.
// Street View look-only, Aug and Sept 2024 (one Feb 2016 view). Written from the batch file. Brands, logos, billboards,
// signboards and painted adverts are left out; the wall under them is drawn. Roofs on posts are open structures, so
// their posts are drawn.
import { bld, glass, kernel, skip } from '../kit';
import type { Finish, Hex, HeroSpec, PunchedSkin, SkinRule } from '../types';

/** Extra skin rules ahead of a spec's own (the first match wins): an upper floor of roller shutters, a bare top storey. */
const withRules = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });

/** A roof on posts (a verandah in front of a shop, a stall shelter, an awning frame): posts at `module`, a fascia band,
 *  no walls. */
const onPosts = (id: string, h: number, post: Hex, fascia: Hex, deck: Hex, o: { module?: number; colW?: number; fasciaH?: number } = {}): HeroSpec => ({
  id, floors: 1, groundH: h,
  skin: [{ skin: { kind: 'open', module: o.module ?? 3.5, colW: o.colW ?? 0.14, colour: post, fascia: o.fasciaH ?? 0.3, fasciaColour: fascia } }],
  roof: { parapet: 0, deck },
});

/** A one-storey kiosk, container shop or row of lock-ups: the street front a row of openings (shutters down, open shops,
 *  a few glazed fronts), the other walls blank, a flat roof or a low sheet roof by the roof kernel, and a sheet lean-to
 *  on two posts along the front when there is one. */
function lockups(id: string, o: { facing: number; wall: Hex; h?: number; finish?: Finish; module?: number; shutters?: Hex[]; closed?: number; glazed?: number;
  awnings?: Hex[]; roof?: 'flat' | 'skillion' | 'gable' | 'hip'; roofColour?: Hex; pitch?: number; eaves?: number; lean?: { depth: number; colour: Hex };
  plinth?: number }): HeroSpec {
  const h = o.h ?? 3.0;
  const s = bld(id, '', { floors: 1, groundH: h, wall: o.wall, finish: o.finish, front: { facing: o.facing }, blank: { facing: (o.facing + 180) % 360, spread: 130 },
    shops: true, shopModule: o.module ?? 3.0, shutters: o.shutters, shopsClosed: o.closed ?? 0.6, shopsGlazed: o.glazed ?? 0, awnings: o.awnings,
    roof: o.roof ?? 'flat', roofColour: o.roofColour, pitch: o.pitch ?? 0.08, eaves: o.eaves ?? 0.4, parapet: 0.3 });
  if (o.lean) {
    s.ground = { ...s.ground, canopies: [...(s.ground?.canopies ?? []),
      { sides: { facing: o.facing }, depth: o.lean.depth, h: h - 0.35, t: 0.08, colour: o.lean.colour, posts: true, finish: 'sheet' }] };
  }
  if (o.plinth) { s.plinth = o.plinth; s.plinthWall = { colour: '#b9b4aa' }; }
  return s;
}

/** Bare blockwork with empty window holes (an unfinished storey). */
const BARE: PunchedSkin = { kind: 'punched', wall: '#a39d92', finish: 'concrete', module: 3.0, win: [1.4, 1.5], sill: 0.9, reveal: 0.2, frame: '#a39d92', lights: 1,
  glass: glass('dark', { refl: 0.02, rooms: false, lit: 'never' }) };

export const specs: HeroSpec[] = [
  // ---- Odorkor, south side, east of the junction (looking south from the road)

  // The verandah in front of the electronics shop: a lean-to of rusty corrugated sheet on timber posts over the tiled
  // step, a brown awning hung along its front edge, a cage of bars at one end and a timber lattice at the other.
  // ref: SV Sept 2024 (5.57994,-0.26414 h202), (5.58002,-0.26388 h243)
  onPosts('w1365012938', 3.0, '#6b5a4a', '#5c3d33', '#9a6a52', { module: 3.8, colW: 0.15, fasciaH: 0.7 }),
  // Two storeys of pale blue render: the ground floor shop behind the verandah, the upper floor glazed nearly all the
  // way along the front in tall brown-framed panes of dark bronze glass, a thin parapet; small windows, breeze-block
  // panels and an outside stair on the side. ref: SV Sept 2024 (5.57994,-0.26414 h179), (5.58002,-0.26388 h229)
  bld('w1365012904', '', { floors: 2, groundH: 3.4, floorH: 3.4, wall: '#c9d6e4', trim: '#bccada', win: 'bronze', frame: '#7a5a34', winW: 1.3, winH: 2.3, sill: 0.6,
    module: 1.5, front: { facing: 329 }, shops: true, shopModule: 3.0, shutters: ['#6a6e72'], shopsClosed: 0.3, shopsGlazed: 0.4, parapet: 0.5 }),
  // A container shop painted orange (a beauty salon) behind stacked tyres, under a green sheet awning on green steel
  // posts over a tiled step. ref: SV Sept 2024 (5.57997,-0.26404 h175), (5.58003,-0.26382 h238)
  lockups('w1365012907', { facing: 338, wall: '#d27a35', finish: 'ribbed', h: 2.9, module: 2.2, shutters: ['#c46a2a'], closed: 1, lean: { depth: 1.6, colour: '#3f8a62' } }),
  // A stall shelter: a roof of rusty corrugated sheets on four timber posts, open all round.
  // ref: SV Sept 2024 (5.57997,-0.26404 h151), (5.58003,-0.26382 h242)
  onPosts('w1365012906', 2.6, '#6b5a48', '#8a6a55', '#8d6a52', { module: 2.0, colW: 0.12, fasciaH: 0.15 }),
  // Behind the shelter, shacks of blue-painted and white sheet with grey doors under low rusty sheet roofs.
  // ref: SV Sept 2024 (5.57997,-0.26404 h177), (5.58004,-0.26372 h230)
  kernel('w1365012933', '', 1, '#5f84ad', '#8b6450', { roof: 'skillion', pitch: 0.08, groundH: 2.8, eaves: 0.4, wallMat: 'metal' }),
  // Behind the roadside kiosks: a teal-painted sheet building with a band of grilles under its green sheet roof.
  // ref: SV Sept 2024 (5.57999,-0.26396 h169), (5.58004,-0.26372 h231)
  kernel('w1365012905', '', 1, '#3f8a80', '#3f8f68', { roof: 'hip', pitch: 0.2, groundH: 3.0, eaves: 0.4, wallMat: 'metal' }),
  // An open provisions shop with red-painted timber walls under a low hipped roof of rusty corrugated sheet with deep
  // eaves. ref: SV Sept 2024 (5.57999,-0.26396 h154), (5.58004,-0.26372 h239)
  kernel('w1365012908', '', 1, '#9a3f3a', '#8d5a44', { roof: 'hip', pitch: 0.25, groundH: 2.7, eaves: 0.7, wallMat: 'metal' }),
  // A narrow deep lock-up (a nail salon) with a brown roller shutter in a maroon frame, steel shelves in front, a flat
  // roof (the big signboard on its steel frame left out). ref: SV Sept 2024 (5.58002,-0.26388 h154), (5.58010,-0.26360 h232)
  lockups('w1365012909', { facing: 345, wall: '#7a3b34', h: 3.0, module: 3.6, shutters: ['#6a4a3c'], closed: 1 }),
  // Two storeys of cream render gone grey: shops behind a purple-blue awning on the ground floor, pink and lilac walls,
  // a balcony with a steel rail across the first floor in front of large barred windows, a deep overhanging roof slab
  // carrying the shop signs (left out). ref: SV Sept 2024 (5.58004,-0.26372 h180), (5.58011,-0.26354 h239) (Feb 2016)
  bld('w1365012836', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#ddd2b8', trim: '#c9bfa6', base: '#c97a8e', win: 'dark', bars: '#3a3a3a', winW: 1.6, winH: 1.4,
    module: 3.5, front: { facing: 339 }, shops: true, shopModule: 3.2, shutters: ['#6a4fa0', '#5a5a5a'], shopsClosed: 0.2, shopsGlazed: 0.2, awnings: ['#6a62b0'],
    balcony: { floors: [1, 1], depth: 1.4, rail: 'bars', colour: '#4a4a4a' }, parapet: 0.9,
    extra: { tiers: [{ floors: [0, 1], cap: { d: 0.8, h: 0.5, colour: '#c9bfa6' } }] } }),

  // ---- Odorkor, north side, opposite

  // An eatery of red-brown painted timber, its front open over timber half-walls, under a low gabled sheet roof
  // painted coral red (the long signboard along the front left out).
  // ref: SV Aug 2024 (5.58034,-0.26387 h332), (5.58027,-0.26413 h52)
  kernel('w1365012888', '', 1, '#74392a', '#c0584c', { roof: 'gable', pitch: 0.2, groundH: 3.0, eaves: 0.5 }),
  // A pub behind a front of timber lattice screens on dark posts, deep and narrow, under a low rusty sheet roof hidden
  // behind its black signboard (left out). ref: SV Aug 2024 (5.58036,-0.26378 h336), (5.58030,-0.26404 h47)
  kernel('w1365012886', '', 1, '#9a7a58', '#8a6a55', { roof: 'skillion', pitch: 0.08, groundH: 3.2, eaves: 0.5 }),

  // ---- Odorkor, south side, west of the junction

  // A two-storey shopping block (Feb 2016): shops with glazed fronts and some shutters on a raised walk along the front,
  // a gallery with a steel rail on the first floor in front of more shops, cream render, a brown sheet roof with very
  // deep eaves over the gallery and a steep gable over the middle bay (the gable not drawn); stairs up the east end.
  // ref: SV Feb 2016 (5.58017,-0.26335 h116), (5.58022,-0.26316 h220)
  bld('w621523812', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#ddd0b0', trim: '#c8b894', win: 'dark', winW: 1.4, winH: 1.6, module: 3.6,
    front: { facing: 343 }, shops: true, shopModule: 3.6, shutters: ['#5a6f8a', '#8a8d90'], shopsClosed: 0.2, shopsGlazed: 0.5,
    balcony: { floors: [1, 1], depth: 1.4, rail: 'bars', colour: '#4a4a4a' }, roof: 'hip', roofColour: '#6a5a50', pitch: 0.35, eaves: 1.6, extra: { plinth: 0.6, plinthWall: { colour: '#b9b2a4' } } }),
  // A long two-storey row of lock-ups: steel doors in blue, grey, teal and beige under blue and beige awnings, a gallery
  // on the first floor between square columns with a steel rail, grey-cream render, a heavy flat roof edge (the
  // billboard frame on the roof left out). ref: SV Aug 2024 (5.58032,-0.26270 h220), (5.58035,-0.26238 h248)
  bld('w1365023947', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#d4cec0', trim: '#c4bdac', win: 'dark', winW: 1.2, winH: 2.0, sill: 0.3, module: 3.4,
    front: { facing: 339 }, shops: true, shopModule: 3.2, shutters: ['#3f5f9a', '#6a6e72', '#3f7f72', '#c9c4b8'], shopsClosed: 0.9, shopsGlazed: 0,
    awnings: ['#3f6fb0', '#cdbb9c'], awningD: 1.6, balcony: { floors: [1, 1], depth: 1.6, rail: 'bars', colour: '#3f3f3f' }, parapet: 0.8,
    extra: { tiers: [{ floors: [0, 1], cap: { d: 0.5, h: 0.4, colour: '#c4bdac' } }] } }),
  // Two storeys of yellow render: lock-ups with brown steel doors under sheet lean-tos in blue, rose and blue (one with
  // a red fringe), a first-floor balcony screened with brown metal slats between pink columns, blue glass in the windows,
  // a gabled roof of red-brown tile-profile sheet with small gables over the front.
  // ref: SV Aug 2024 (5.58035,-0.26238 h233), (5.58034,-0.26215 h257)
  bld('w1365023946', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#dcc27e', trim: '#d6a493', win: 'blue', winW: 1.0, winH: 1.2, module: 3.2, frame: '#3a3a3a',
    pilasters: true, front: { facing: 353 }, shops: true, shopModule: 3.0, shutters: ['#6a4535', '#5e3d30'], shopsClosed: 0.95, shopsGlazed: 0,
    awnings: ['#3b62a8', '#b7867a', '#5a7fb5'], awningD: 2.2, balcony: { floors: [1, 1], depth: 1.5, rail: 'solid', colour: '#7a5a48' },
    roof: 'gable', roofColour: '#8a4a3a', pitch: 0.35, eaves: 1.6 }),
  // The same builder's yellow two-storey at the side street: brown-doored lock-ups under a blue lean-to, the first floor
  // recessed behind brown slatted rails, a gabled roof edged in blue with its gable end to the side street (the purple
  // sheet kiosk at its corner has no footprint). ref: SV Aug 2024 (5.58034,-0.26215 h210), (5.58033,-0.26195 h256)
  bld('w1364780704', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#dcc68a', win: 'blue', winW: 1.0, winH: 1.2, module: 3.2, frame: '#3a3a3a',
    front: { facing: 354 }, shops: true, shopModule: 3.0, shutters: ['#6a4535'], shopsClosed: 0.95, shopsGlazed: 0, awnings: ['#3f63a8'], awningD: 2.0,
    balcony: { floors: [1, 1], depth: 1.4, rail: 'solid', colour: '#7a5a48' }, roof: 'gable', roofColour: '#5874a6', pitch: 0.3, eaves: 1.5 }),

  // ---- North side, by the billboards

  // A chop bar shack: walls of blue-and-white striped tarpaulin over timber, a glazed counter, a frieze of blue timber
  // zig-zags under a low grey sheet roof. ref: SV Aug 2024 (5.58069,-0.26204 h2), (5.58067,-0.26234 h61)
  kernel('ob@-4663.1,-3228.5', '', 1, '#7393ba', '#8f9192', { roof: 'skillion', pitch: 0.06, groundH: 2.8, eaves: 0.4, wallMat: 'metal' }),
  skip('ob@-4652.2,-3233.0', 'a canvas tent over the food stalls beside the bread kiosk, not a building'),

  // ---- South side, past the side street

  // Two storeys: lock-ups with brown and green steel doors under a blue tarpaulin awning, an upper floor of off-white
  // render with a green awning over its door and a rusty red steel rail along a first-floor balcony, a low gabled grey
  // sheet roof with its gable end east; an outside stair up the east end (not drawn), a billboard panel on that end
  // (left out). ref: SV Aug 2024 (5.58029,-0.26166 h235), (5.58024,-0.26145 h265)
  bld('w1365023935', '', { floors: 2, groundH: 3.4, floorH: 3.0, wall: '#e3e0d6', trim: '#cfcac0', base: '#d8cfa6', win: 'dark', winW: 1.0, winH: 1.3, module: 3.4,
    front: { facing: 1 }, shops: true, shopModule: 3.4, shutters: ['#5a3b30', '#4f7a5a', '#5e4034'], shopsClosed: 0.9, shopsGlazed: 0,
    awnings: ['#2f62b0', '#2f7a55'], awningD: 2.0, balcony: { floors: [1, 1], depth: 1.2, rail: 'bars', colour: '#8a3a2e' },
    roof: 'gable', roofColour: '#8e9192', pitch: 0.15, eaves: 0.5 }),
  // w1365081949 stands behind the blue sheet kiosk and the alley beside the two-storey above; only a strip of its low
  // grey roof shows over the kiosk in both pictures: left to the procedural shell.

  // A row of lock-ups under salmon and grey sheet lean-tos (a phone shop, a cosmetics shop, teal and brown steel doors)
  // with, at the back of the plot, a two-storey house of bare cement block under a bright blue gabled sheet roof.
  // ref: SV Sept 2024 (5.58022,-0.26135 h222), (5.58012,-0.26108 h268)
  bld('w1365081953', '', { floors: 1, groundH: 3.2, wall: '#d8c79a', front: { facing: 12 }, blank: { facing: 192, spread: 130 }, shops: true, shopModule: 3.0,
    shutters: ['#3f8f84', '#6a4535', '#3f7a52'], shopsClosed: 0.5, shopsGlazed: 0.1, awnings: ['#c8705e', '#cfccc4'], awningD: 2.2, parapet: 0,
    extra: { parts: [{ anchor: { side: { facing: 192 }, at: 0.4, w: 7.0, d: 5.5 }, floors: [1, 1],
      skin: [{ skin: { kind: 'punched', wall: '#a49d90', finish: 'concrete', module: 3.0, win: [1.0, 1.2], sill: 1.0, reveal: 0.15, frame: '#3e4246', glass: glass('dark') } }],
      roof: { gables: { n: 1, pitch: 0.4, colour: '#2f6bd0', along: true, overhang: 0.4 } } }] } }),
  // A lock-up painted orange and red, open, behind a lean-to of grey corrugated sheet on timber posts, tyres stacked
  // under it. ref: SV Sept 2024 (5.58019,-0.26126 h205), (5.58009,-0.26100 h274)
  lockups('w1365078639', { facing: 1, wall: '#c8703c', h: 3.0, module: 2.2, shutters: ['#3a3a3a'], closed: 0.3, lean: { depth: 2.6, colour: '#b9bcbc' } }),
  // A row of lock-ups of cream render, blue and purple steel doors, most of them open (mattresses, toilet rolls,
  // fridges), behind a lean-to of rusty sheet on timber posts; a flat roof (a billboard frame on it left out).
  // ref: SV Sept 2024 (5.58015,-0.26118 h219), (5.58005,-0.26091 h266)
  lockups('w1365078637', { facing: 4, wall: '#ddd3bf', h: 3.2, module: 3.0, shutters: ['#33508f', '#4a3a7a', '#2f5f9f'], closed: 0.4,
    lean: { depth: 3.0, colour: '#8f6a52' } }),
  // The east end of the same row: purple-doored lock-ups and, at the corner, a red steel container behind a black grille
  // gate. ref: SV Sept 2024 (5.58012,-0.26108 h211), (5.58005,-0.26091 h271)
  lockups('w1365078640', { facing: 1, wall: '#d8cdb8', h: 3.0, module: 2.9, shutters: ['#5a3f7a', '#a8442f'], closed: 0.7, lean: { depth: 2.4, colour: '#8f6a52' } }),

  // ---- North side, under the big trees

  // A kiosk of white-painted sheet whose roof is still bare timber rafters, against a teal-green sheet shed with a flat
  // sheet roof. ref: SV Aug 2024 (5.58047,-0.26102 h45), (5.58056,-0.26131 h92)
  kernel('ob@-4540.6,-3259.2', '', 1, '#d9d8d0', '#8a8e8a', { roof: 'flat', groundH: 2.7, wallMat: 'metal' }),
  // A lotto kiosk: blue sheet walls inside a cage of white steel grilles, blue tarpaulin wrapped along the roof edge,
  // a flat roof with white timber eaves. ref: SV Aug 2024 (5.58043,-0.26093 h3), (5.58053,-0.26121 h89)
  kernel('w1364932786', '', 1, '#3d6fa8', '#8d8e8a', { roof: 'flat', groundH: 3.0, wallMat: 'metal' }),

  // ---- South side, Kwashieman

  // w1365081945 lies behind the roadside kiosks (a blue container, a small shop under a grey gabled sheet roof and a
  // cream timber barber's) and its steps; it does not show in either picture: left to the procedural shell.

  // A row of lock-ups on a raised concrete base: a grey roller shutter, white steel grille doors, an orange roller
  // shutter and brown timber doors, under a rusty corrugated roof with a timber fascia.
  // ref: SV Sept 2024 (5.57997,-0.26074 h229), (5.57979,-0.26042 h285)
  lockups('ob@-4515.5,-3330.5', { facing: 27, wall: '#d6d0c2', h: 3.0, module: 2.0, shutters: ['#9a9d9f', '#e6e4de', '#e0622c', '#5a3a2c'], closed: 1,
    roof: 'skillion', roofColour: '#a06a4a', eaves: 0.6, plinth: 0.5 }),
  // A shop of ochre-yellow render with brown double doors, behind a lean-to of green-grey sheet on posts.
  // ref: SV Sept 2024 (5.57943,-0.25984 h201), (5.57933,-0.25965 h279)
  lockups('w1364813353', { facing: 31, wall: '#d9b04a', h: 3.4, module: 3.2, shutters: ['#4a2f28'], closed: 1, lean: { depth: 2.4, colour: '#6f8f7a' } }),
  // One storey of white render on a raised base with steps: a glazed clothes shop behind black railings with an
  // orange-red fascia, a lock-up with teal doors, blue-doored shops under a blue lean-to; a flat roof.
  // ref: SV Sept 2024 (5.57943,-0.25984 h173), (5.57927,-0.25955 h266)
  bld('w1364813352', '', { floors: 1, groundH: 3.4, wall: '#e2ddd2', front: { facing: 32 }, shops: true, shopModule: 3.5, shutters: ['#4fb3a8', '#2f5fa8', '#3a5f9a'],
    shopsClosed: 0.6, shopsGlazed: 0.2, awnings: ['#d9472f', '#2f62b0'], awningD: 1.6, parapet: 0.6, extra: { plinth: 0.6, plinthWall: { colour: '#c2bcb0' } } }),
  // A two-storey shop block on a long flight of steps: blue and grey steel doors and glazed shops (a pharmacy) on the
  // ground floor in tan render, a gallery with a solid tan balustrade along the first floor, behind it pale blue walls
  // with grey roller shutters (stores to let), and three grey sheet gables facing the road over deep eaves; an outside
  // red steel stair at the west end (not drawn). ref: SV Sept 2024 (5.57921,-0.25945 h246), (5.57904,-0.25918 h278)
  withRules(bld('w1364813350', '', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#b4cbd6', base: '#cbb796', trim: '#c9b28f', win: 'dark', frame: '#8a8f94',
    winW: 1.4, winH: 1.6, module: 3.6, front: { facing: 30 }, shops: true, shopModule: 3.6, shutters: ['#5f8fc0', '#6d7276'], shopsClosed: 0.5, shopsGlazed: 0.35,
    balcony: { floors: [1, 1], depth: 1.6, rail: 'solid', colour: '#c9b28f' }, gables: { n: 3, pitch: 0.6, colour: '#8d949a', overhang: 0.8 }, extra: { plinth: 1.0, plinthWall: { colour: '#c4b394' } } }),
  [{ sides: { facing: 30 }, floors: [1, 1], skin: { kind: 'shops', module: 3.6, pier: '#b4cbd6', shutters: ['#8f9498', '#9a9fa3'], closed: 0.85, glazed: 0.05, openH: 2.6 } }]),
  // A kiosk of rendered block painted bright green with blue and lilac panels, a flat slab roof with a deep green
  // cornice, on a raised step painted blue (the box billboard on its roof left out).
  // ref: SV Sept 2024 (5.57915,-0.25935 h221), (5.57898,-0.25907 h281)
  kernel('ob@-4365.2,-3424.1', '', 1, '#64b04c', '#5aa046', { roof: 'flat', roofMat: 'concrete', groundH: 3.4 }),
  // A tile shop walled in rust-red corrugated sheet, a glazed aluminium door and window, a grille bay (the large sign
  // board on its roof left out). ref: SV Sept 2024 (5.57909,-0.25925 h232), (5.57893,-0.25900 h288)
  lockups('w1365802121', { facing: 30, wall: '#a5482e', finish: 'ribbed', h: 3.2, module: 2.8, shutters: ['#a5482e'], closed: 0.4, glazed: 0.6 }),
  // The one-storey building behind that tile shop and the next: cream render, a flat roof with a rusty sheet fascia.
  // ref: SV Sept 2024 (5.57904,-0.25918 h237), (5.57889,-0.25893 h280)
  kernel('w1364813349', '', 1, '#cdc1a8', '#9a948a', { roof: 'flat', roofMat: 'concrete', groundH: 3.4 }),
  // A second tile shop in front of it: open front with tiles and appliances on show, a cream fabric awning along the
  // front (its lettering left out), a flat roof edged in rusty sheet. ref: SV Sept 2024 (5.57904,-0.25918 h227), (5.57889,-0.25893 h288)
  lockups('w1365802120', { facing: 30, wall: '#cfc3a8', h: 3.4, module: 2.1, closed: 0, glazed: 0.1, awnings: ['#e6dfcf'] }),
  // A narrow two-storey house of salmon-pink render, bare block on its side wall: a barber's under a rusty lean-to on
  // posts at the front, a projecting first-floor room with a window, a low sheet roof with a deep fascia; an outside
  // stair beside it. ref: SV Sept 2024 (5.57904,-0.25918 h199), (5.57889,-0.25893 h276)
  bld('w1364813348', '', { floors: 2, groundH: 3.2, floorH: 3.0, wall: '#e3b39b', win: 'dark', winW: 1.6, winH: 1.4, module: 2.8, front: { facing: 33 },
    shops: true, shopModule: 2.6, shopsClosed: 0.2, shopsGlazed: 0, roof: 'hip', roofColour: '#8a7a6a', pitch: 0.2, eaves: 0.6,
    extra: { ground: { canopies: [{ sides: { facing: 33 }, depth: 2.4, h: 2.8, t: 0.08, colour: '#9a6448', posts: true, finish: 'sheet' }] } } }),
  // A lock-up of grey render with grey steel double doors and a glazed clothes boutique beside it, under a lean-to of
  // salmon-pink corrugated sheet on timber rafters. ref: SV Sept 2024 (5.57898,-0.25907 h187), (5.57885,-0.25886 h280)
  lockups('w1364813347', { facing: 34, wall: '#8d938f', h: 3.2, module: 3.0, shutters: ['#5c6268'], closed: 0.6, glazed: 0.4,
    roof: 'skillion', roofColour: '#c07868', eaves: 0.8 }),

  // ---- North side, Kwashieman

  // A kiosk cluster at the corner: a food kiosk of painted timber under a red-brown gabled sheet roof and a glazed white
  // kiosk beside it. ref: SV Aug 2024 (5.57943,-0.25921 h13), (5.57954,-0.25938 h100)
  kernel('w1364813330', '', 1, '#e4e1d8', '#8a4a3a', { roof: 'gable', pitch: 0.3, groundH: 2.6, eaves: 0.4, wallMat: 'metal' }),
  // Two storeys of yellow render with a third of bare blockwork going up on top (empty window holes, a steel roof truss
  // over it left out): shops under a blue-framed fascia and blue tarpaulin awnings, barred windows on the first floor
  // under a projecting yellow cornice. ref: SV Aug 2024 (5.57922,-0.25884 h354), (5.57937,-0.25910 h87)
  withRules(bld('w1364813326', '', { floors: 3, groundH: 4.0, floorH: 3.2, wall: '#e6c24e', trim: '#dcb848', win: 'dark', bars: '#3a3a3a', winW: 1.4, winH: 1.4,
    module: 3.0, front: { facing: 212 }, shops: true, shopModule: 3.4, shutters: ['#3f5f9a', '#6a6e72'], shopsClosed: 0.3, shopsGlazed: 0.3,
    awnings: ['#2f62b0'], awningD: 2.4, parapet: 0, extra: { tiers: [{ floors: [0, 1], cap: { d: 0.5, h: 0.35, colour: '#dcb848' } }, { floors: [2, 2] }] } }),
  [{ floors: [2, 2], skin: BARE }]),

  // ---- South side, towards Darkuman Junction

  // A white steel-doored lock-up and a glazed shop in white aluminium frames, under a rusty sheet lean-to roof (the
  // shop's signboard over it left out). ref: SV Sept 2024 (5.57893,-0.25900 h196), (5.57878,-0.25875 h278)
  lockups('w1365802127', { facing: 34, wall: '#dcd6ca', h: 3.2, module: 3.0, shutters: ['#e4e2dc'], closed: 0.5, glazed: 0.5, roof: 'skillion', roofColour: '#8f5a42',
    eaves: 0.7 }),
  // One storey of off-white render with a cream base, up two steps: a lock-up with dark steel doors under a blue
  // scalloped awning and a wreath-maker's shop under a cream one; a flat roof.
  // ref: SV Sept 2024 (5.57889,-0.25893 h192), (5.57874,-0.25868 h278)
  lockups('w1365802125', { facing: 32, wall: '#e4dfd2', h: 3.4, module: 3.2, shutters: ['#3d4248'], closed: 0.7, glazed: 0.1, awnings: ['#2f5fa8', '#e8e2cc'],
    plinth: 0.4 }),
  // A green sheet awning on timber posts in front of the yellow block below, over the clothes and kitchenware stalls.
  // ref: SV Sept 2024 (5.57878,-0.25875 h170), (5.57863,-0.25850 h287)
  onPosts('w1365815790', 3.3, '#6b5a48', '#4f9a3a', '#4f9a3a', { module: 3.5, colW: 0.12, fasciaH: 0.25 }),
  // Two storeys of yellow render: lock-ups with maroon steel doors under blue scalloped awnings, a first-floor balcony
  // with a rust-brown steel rail along the front, tall barred windows and doors, a deep parapet carrying a long
  // signboard (left out). ref: SV Sept 2024 (5.57867,-0.25857 h252), (5.57850,-0.25828 h282)
  bld('w1365966714', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#e2b93f', trim: '#d9b23e', win: 'dark', bars: '#5a3a30', winW: 1.4, winH: 1.8, sill: 0.5,
    module: 3.6, front: { facing: 30 }, shops: true, shopModule: 3.2, shutters: ['#6a3a34', '#5a3a30'], shopsClosed: 0.7, shopsGlazed: 0, awnings: ['#3b5fa8'],
    awningD: 1.8, balcony: { floors: [1, 1], depth: 1.3, rail: 'bars', colour: '#7a3a2e' }, parapet: 1.2 }),
  // A lock-up of pale grey corrugated sheet with padlocked double doors and a small grille over them, under a rusty
  // lean-to; between a yellow mobile-money kiosk and the yellow block. ref: SV Sept 2024 (5.57863,-0.25850 h219), (5.57850,-0.25828 h276)
  kernel('ob@-4277.0,-3480.8', '', 1, '#b9bcc4', '#7f6a5c', { roof: 'skillion', pitch: 0.08, groundH: 2.9, eaves: 0.5, wallMat: 'metal' }),
];
