// Dr. Busia High Street from Obetsebi Lamptey Circle west towards Kaneshie Market, batch 6 (the route streets): the
// banks at Kaneshie (ADB, Societe Generale, UBA, Access), galleried shop blocks, two fuel stations, old factory sheds
// and two unfinished concrete frames. Street View look-only, Aug and Sept 2024 (one Feb 2016 view). Written from the
// batch file. Brands, logos, billboards and signboards are left out; the wall or panel under them is drawn. The fuel
// stations keep their canopy and fascia paint.
import { bld, frame, glass, kernel, shed } from '../kit';
import type { Hex, HeroSpec, PunchedSkin, SkinRule } from '../types';

/** Extra skin rules ahead of a spec's own (the first match wins): a ground floor or one face drawn differently. */
const withRules = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });

/** The same punched walls in another colour on some floors (a bare block top storey, an upper floor painted grey). */
function paintFloors(s: HeroSpec, floors: [number, number], wall: Hex): HeroSpec {
  const painted: SkinRule[] = s.skin.filter((r) => r.skin.kind === 'punched')
    .map((r) => ({ ...r, floors, skin: { ...(r.skin as PunchedSkin), wall } }));
  return { ...s, skin: [...painted, ...s.skin] };
}

const ACP = '#b6b9bb';
const ACCESS_ORANGE = '#e0662f';

export const specs: HeroSpec[] = [
  // w746935044, the U-shaped block 60 m back from the road, is hidden behind the three-storey block below and the
  // two-storey shops beside it in both pictures: left to the procedural shell.

  // Three storeys facing a roadside market: shops under red and green awnings, a first floor of cream render with barred
  // windows behind a deep balcony with dark rails and a maroon slab edge, a top storey of bare grey block that is still
  // an open veranda between round columns, and a grey sheet roof with a gable over the middle of the front.
  // ref: SV Aug 2024 (5.56458,-0.23479 h188), (5.56445,-0.23460 h222)
  paintFloors(bld('w746935043', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#e2d9c8', trim: '#a35d63', win: 'dark', winW: 1.2, winH: 1.3, module: 3.0,
    front: { facing: 32 }, shops: true, shopModule: 3.2, shutters: ['#8e9294', '#6f7477'], awnings: ['#b8433b', '#3e8a4c', '#c9c2b2'],
    balcony: { floors: [1, 2], rail: 'bars', colour: '#5a3f3b', depth: 1.8 }, roof: 'hip', roofColour: '#7d7f7e', pitch: 0.3, eaves: 0.6 }), [2, 2], '#978f82'),
  // Across the market north of the road: a cream two-storey house with its gable end to the road, a balcony on the
  // first floor and a rusty sheet roof (the pharmacy is a shop inside). Seen from 40 to 60 m over the stalls.
  // ref: SV Aug 2024 (5.56457,-0.23466 h27), (5.56472,-0.23490 h65)
  kernel('ob@-1611.1,-4985.6', '', 2, '#e2d2a3', '#86644c', { roof: 'gable', pitch: 0.25 }),
  // Two storeys of white-grey render: shops behind grey roller shutters and one glazed boutique, a balcony with grey
  // rails across the first floor in front of barred windows, a low green sheet roof behind a deep eave.
  // ref: SV Aug 2024 (5.56438,-0.23450 h228), (5.56422,-0.23423 h266)
  bld('ob@-1624.0,-5067.9', '', { floors: 2, groundH: 4.0, floorH: 3.3, wall: '#e2e0da', trim: '#d0cec8', win: 'dark', winW: 1.5, winH: 1.4, module: 3.0, bars: '#2f3133',
    front: { facing: 31 }, shops: true, shopModule: 3.6, shutters: ['#9b9e9f', '#7f8385'], balcony: { floors: [1, 1], rail: 'bars', colour: '#55595d', depth: 1.4 },
    roof: 'hip', roofColour: '#4f7b56', pitch: 0.15, eaves: 0.8 }),
  // The ADB branch (its sign says Kaneshie Branch): sage-green render under a steep green sheet roof with its gable end
  // on the road, a row of white-framed barred windows across the first floor, the banking hall and ATM below; the small
  // gabled porch over the door is left out.
  // ref: SV Aug 2024 (5.56438,-0.23450 h197), (5.56422,-0.23423 h252)
  withRules(bld('w746935042', 'ADB, Kaneshie branch', { floors: 2, groundH: 4.2, floorH: 3.4, wall: '#a9c6b4', trim: '#98b8a5', win: 'clear', winW: 1.1, winH: 1.3,
    module: 1.5, frame: '#e9ece8', bars: '#e9ece8', front: { facing: 33 }, roof: 'gable', roofColour: '#3d7559', pitch: 0.65, eaves: 0.5 }),
  [{ sides: { facing: 33 }, floors: [0, 0], skin: { kind: 'punched', wall: '#a9c6b4', module: 4.0, win: [1.8, 2.4], sill: 0.3, reveal: 0.2, frame: '#e9ece8',
    glass: glass('clear', { lit: 'always' }) } }]),
  // North of the road behind a breeze-block wall: a two-storey house of grey-white render, two recessed balconies with
  // blue walls either side of an ornamental grille window, a low brown hipped roof.
  // ref: SV Aug 2024 (5.56430,-0.23421 h37), (5.56445,-0.23445 h81)
  kernel('ob@-1554.4,-5035.4', '', 2, '#dbd7ce', '#8b6a53', { roof: 'hip', pitch: 0.25, eaves: 0.6, groundH: 3.4, floorH: 3.1 }),
  // Societe Generale Ghana (the name on its fascia): grey granite cladding, two storeys of dark-framed glass over the
  // entrance between two pink columns that carry the fascia, a curved glass corner where the front steps back, a red
  // framed glass door below and a grey sheet roof gabled to the road. The red logo blades are left out.
  // ref: SV Aug 2024 (5.56412,-0.23406 h215), (5.56398,-0.23380 h260)
  bld('ob@-1575.7,-5098.6', 'Societe Generale Ghana', { floors: 3, groundH: 4.2, floorH: 3.3, wall: '#a19c97', finish: 'stone', roof: 'gable', roofColour: '#8e908f',
    pitch: 0.45, eaves: 0.3, extra: {
      skin: [
        { sides: { runs: [1] }, floors: [1, 2], skin: { kind: 'curtain', module: 1.5, mullion: '#2e3236', glass: glass('dark') } },
        { sides: { runs: [2] }, skin: { kind: 'curtain', module: 1.3, mullion: '#2e3236', glass: glass('dark') } },
        { sides: { runs: [1] }, floors: [0, 0], skin: { kind: 'punched', wall: '#a19c97', finish: 'stone', module: 5.3, win: [2.6, 2.7], sill: 0.15, reveal: 0.3,
          frame: '#b8322f', glass: glass('clear', { lit: 'always' }), lights: 3 } },
        { skin: { kind: 'punched', wall: '#a19c97', finish: 'stone', module: 4.5, win: [1.0, 1.2], sill: 1.0, reveal: 0.15, frame: '#3e4246', glass: glass('dark') } },
      ],
      ground: {
        arcade: [{ sides: { runs: [1] }, w: 4.6, floors: 3, module: 4.6, depth: 1.3, colW: 0.45, colour: '#d3909b' }],
        // the white fascia the columns carry, over the arcade's lintel
        canopies: [{ sides: { runs: [1] }, depth: 1.45, h: 9.7, t: 1.25, colour: '#ebe9e4' }],
      },
    } }),
  // North of the road: a three-storey box with a thin parapet, painted teal with the southern half of its west face in
  // olive yellow, dark-framed sliding windows on the upper floors; its ground floor is hidden by a shop shed in front.
  // ref: SV Aug 2024 (5.56405,-0.23379 h31), (5.56418,-0.23400 h71)
  bld('ob@-1507.9,-5053.0', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#2f8a77', win: 'clear', winW: 1.7, winH: 1.2, module: 3.4, frame: '#2a2d30',
    front: 'all', parapet: 0.4, extra: { parts: [{
      anchor: { side: { facing: 257 }, at: 0.75, w: 7.6, d: 0.4, out: 0.06 }, floors: [0, 2],
      skin: [
        { sides: { facing: 257 }, skin: { kind: 'punched', wall: '#b6b742', module: 3.4, win: [1.7, 1.2], sill: 0.9, reveal: 0.15, frame: '#2a2d30', glass: glass('clear') } },
        { skin: { kind: 'solid', wall: '#b6b742' } },
      ],
      roof: { parapet: 0.4, coping: '#b6b742' },
    }] } }),
  // On the corner of Abose Street: a faded pale-green block of the 1960s or 70s, three storeys at the corner and two
  // further east, shops under blue awnings, a balcony with grey rails along the first floor of both street faces, a top
  // floor of arched openings with grilles (drawn as windows) and an outside stair.
  // ref: SV Aug 2024 (5.56359,-0.23317 h203), (5.56344,-0.23294 h237)
  bld('w825031757', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#dfe4d8', trim: '#d2d7cb', win: 'dark', winW: 1.4, winH: 1.4, module: 3.0,
    front: { facing: 350, spread: 60 }, shops: true, shopModule: 3.4, shutters: ['#8f9396', '#6f7477'], awnings: ['#2f5f9e', '#3b6aa8'], awningD: 1.6,
    balcony: { floors: [1, 1], rail: 'bars', colour: '#a5a9a6', depth: 1.4 },
    extra: { tiers: [{ floors: [0, 1] }, { floors: [2, 2], cut: { side: { facing: 120, spread: 30 }, d: 8, deck: '#9b978e', rail: '#dfe4d8' } }] } }),
  // North of the road: a row of single-storey shops and kiosks with open fronts under one low rusty sheet roof.
  // ref: SV Aug 2024 (5.56353,-0.23294 h39), (5.56367,-0.23316 h80)
  kernel('ob@-1412.4,-5116.5', '', 1, '#c4b49c', '#8a7562', { roof: 'gable', pitch: 0.12, groundH: 3.0, eaves: 0.9 }),
  // Two tall storeys of weathered cream render: shops below a fascia of signboards, a deep first-floor gallery with
  // grey rails in front of barred windows, and the flat roof slab projecting over the gallery on round columns (the
  // columns are left out).
  // ref: SV Aug 2024 (5.56334,-0.23279 h241), (5.56321,-0.23256 h281)
  bld('w746935039', '', { floors: 2, groundH: 4.4, floorH: 3.6, wall: '#dbd4c1', trim: '#cec7b4', win: 'clear', winW: 1.6, winH: 1.5, module: 3.2, frame: '#d9d9d6',
    front: { facing: 33 }, shops: true, shopModule: 3.4, shutters: ['#8d9092', '#a4a7a8'], balcony: { floors: [1, 1], rail: 'bars', colour: '#8d9195', depth: 1.8 },
    parapet: 0.3, extra: { ground: { canopies: [{ sides: { facing: 33 }, depth: 2.0, h: 7.7, t: 0.35, colour: '#cec7b4' }] } } }),
  // The Goil fuel station: a canopy in the brand's orange on orange columns over the pumps (the logo left out).
  // ref: SV Aug 2024 (5.56321,-0.23256 h180), (5.56304,-0.23229 h247)
  { id: 'w591551045', name: 'BoilMax', floors: 1, groundH: 5.8,
    skin: [{ skin: { kind: 'open', module: 7.5, colW: 0.6, colour: '#e0662f', fascia: 1.1, fasciaColour: '#e86a30' } }],
    roof: { parapet: 0, deck: '#dd6a3a' } },
  // Behind the Goil canopy: the station's service building, one tall storey of grey render with an orange band round
  // the parapet and a few small white-framed windows.
  // ref: SV Aug 2024 (5.56309,-0.23237 h201), (5.56294,-0.23212 h234)
  bld('ob@-1390.4,-5240.4', '', { floors: 1, groundH: 4.6, wall: '#8e9396', trim: '#e2683c', win: 'clear', winW: 1.0, winH: 1.2, module: 4.0, frame: '#e9e9e6',
    front: { facing: 37 }, parapet: 0.7 }),
  // North of the road behind the market's sheds: cream render, two storeys over the whole plan and a third at the west
  // end under a low gabled sheet roof, with two arched openings on its top floor; the east end's roof carries the
  // bare posts and beams of a storey never finished (left out).
  // ref: SV Aug 2024 (5.56315,-0.23231 h40), (5.56331,-0.23256 h67)
  bld('w606687252', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#e1d3ab', win: 'dark', winW: 1.1, winH: 1.3, module: 3.0, frame: '#4a4740',
    front: { facing: 215, spread: 45 }, parapet: 0.5, extra: { parts: [{
      anchor: { side: { facing: 249 }, at: 0.5, w: 9.8, d: 14, out: 0 }, floors: [2, 2],
      roof: { gables: { n: 1, pitch: 0.25, colour: '#8a8378', along: true, overhang: 0.5 } },
    }] } }),
  // A two-storey shop block in white render: roller shutters and a glazed phone shop below, a first-floor gallery with
  // blue rails in front of blue-glazed shopfronts and offices, the flat roof slab projecting over the gallery on thin
  // blue posts (the microfinance office is a tenant).
  // ref: SV Aug 2024 (5.56299,-0.23221 h184), (5.56282,-0.23193 h260)
  bld('w606687251', '', { floors: 2, groundH: 4.2, floorH: 3.6, wall: '#e7e5df', trim: '#d9d7d1', win: 'blue', winW: 2.2, winH: 2.0, sill: 0.5, module: 2.8,
    frame: '#c9ccd0', front: { facing: 30 }, shops: true, shopModule: 3.4, shutters: ['#9fa2a3', '#83878a'],
    balcony: { floors: [1, 1], rail: 'bars', colour: '#2f56a6', depth: 1.8 }, parapet: 0.3,
    extra: { ground: { canopies: [{ sides: { facing: 30 }, depth: 2.0, h: 7.5, t: 0.3, colour: '#e2e0da' }] } } }),
  // w823953876, a narrow block behind the UBA and the shop block, is hidden behind them in both pictures: left out.

  // UBA: a plain white three-storey box with a thin parapet, three windows a floor on the road (red frames on the
  // first floor), the banking hall glazed in red-framed glass below; flags, sign and ATM totem left out.
  // ref: SV Aug 2024 (5.56282,-0.23193 h202), (5.56299,-0.23221 h151)
  withRules(bld('w591551047', 'UBA', { floors: 3, groundH: 4.2, floorH: 3.3, wall: '#edece8', win: 'clear', winW: 1.9, winH: 1.5, module: 4.8, frame: '#9e3a34',
    front: { facing: 32 }, parapet: 0.6 }),
  [{ sides: { facing: 32 }, floors: [0, 0], skin: { kind: 'curtain', module: 1.6, mullion: '#c0392f', mullionW: 0.1, glass: glass('clear', { lit: 'always' }) } }]),
  // An L of three storeys round a yard beside the UBA: its wing on the road is clad in grey aluminium panels with two
  // storeys of pale blue glass across most of the front; the wing's yard side and the long block at the back are white
  // render with rows of small windows.
  // ref: SV Aug 2024 (5.56273,-0.23177 h217), (5.56259,-0.23153 h264); (5.56268,-0.23169 h214)
  {
    id: 'w591551046', name: '', floors: 3, groundH: 4.2, floorH: 3.4,
    skin: [
      { sides: { facing: 32 }, floors: [1, 2], skin: { kind: 'punched', wall: ACP, finish: 'acp', module: 10.6, win: [6.2, 3.0], sill: 0.2, reveal: 0.1, frame: '#6f767c',
        glass: glass('blue', { tint: '#6a8aa3', refl: 0.6 }), lights: 4 } },
      { sides: { facing: 32 }, floors: [0, 0], skin: { kind: 'punched', wall: ACP, finish: 'acp', module: 3.5, win: [2.0, 2.5], sill: 0.3, reveal: 0.15, frame: '#5b6166', glass: glass('dark') } },
      { sides: { facing: 122 }, skin: { kind: 'punched', wall: ACP, finish: 'acp', module: 6.0, win: [1.0, 1.3], sill: 1.0, reveal: 0.1, frame: '#5b6166', glass: glass('dark') } },
      { skin: { kind: 'punched', wall: '#e9e7e1', module: 3.0, win: [1.3, 1.2], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: glass('dark') } },
    ],
    roof: { parapet: 0.9, coping: '#d6d6d3' },
  },
  // w823953880, a strip behind the L above, is hidden in both pictures: left out.

  // North of the road behind a red sheet hoarding: an unfinished concrete frame of three storeys, open on the ground
  // floor, some blockwork on the first, starter bars and mesh on the roof.
  // ref: SV Aug 2024 (5.56281,-0.23173 h37), (5.56296,-0.23198 h74)
  frame('ob@-1282.3,-5189.7', 3, { infill: '#8f8b82', frame: '#a8a399', floorH: 3.4 }),
  // Three storeys faced in white glazed tiles with blue bands at every floor and blue-framed windows in recessed bays,
  // a phone shop with a glazed door below; galleries with blue rails run along its east side over the yard, but the
  // pack counts that side as shared with a neighbour, so they are not drawn.
  // ref: SV Aug 2024 (5.56268,-0.23169 h200), (5.56255,-0.23145 h265)
  bld('w591551044', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#eceef0', finish: 'tile', trim: '#3a68b8', ledges: true, win: 'clear', winW: 1.5, winH: 1.4,
    module: 3.8, frame: '#e9ebec', front: { facing: 34 }, shops: true, shopModule: 4.0, shutters: ['#e2e2df'], parapet: 0.6 }),
  // w823953879, a strip behind the Access Bank, is hidden in both pictures: left out.

  // Access Bank: a white three-storey L whose wing on the road is clad in grey panels, with two storeys of blue-green
  // glass in an orange frame over a glazed lobby up a flight of steps; the long east side is white render with pairs of
  // windows and a strip of blue mosaic. The green sign panel and the logos are left out.
  // ref: SV Aug 2024 (5.56255,-0.23145 h231), (5.56240,-0.23121 h267)
  {
    id: 'w591551043', name: 'Access Bank', floors: 3, groundH: 4.4, floorH: 3.5, plinth: 0.8,
    skin: [
      { sides: { runs: [2] }, floors: [1, 2], skin: { kind: 'solid', wall: ACP, finish: 'acp', panel: [1.5, 1.2], joint: '#9a9ea1' } },
      { sides: { runs: [2] }, floors: [0, 0], skin: { kind: 'punched', wall: '#ebe9e4', module: 4.6, win: [2.4, 2.8], sill: 0.1, reveal: 0.2, frame: '#7a8085',
        glass: glass('clear', { lit: 'always' }), lights: 2 } },
      { skin: { kind: 'punched', wall: '#ecebe7', module: 3.2, win: [1.2, 1.4], sill: 0.9, reveal: 0.15, frame: '#e4e6e6', glass: glass('blue') } },
    ],
    parts: [
      { anchor: { side: { runs: [2] }, at: 0.5, w: 6.0, d: 0.3, out: 0.08 }, floors: [1, 2],
        skin: [{ skin: { kind: 'solid', wall: ACCESS_ORANGE, finish: 'acp' } }], roof: { parapet: 0 } },
      { anchor: { side: { runs: [2] }, at: 0.5, w: 5.0, d: 0.3, out: 0.16 }, floors: [1, 2], floorH: 3.2,
        skin: [{ skin: { kind: 'curtain', module: 1.25, mullion: '#4a5258', glass: glass('green', { tint: '#3d6b78' }) } }], roof: { parapet: 0 } },
    ],
    roof: { parapet: 1.0, coping: ACP },
  },
  // Behind a hoarding: the shop that stood here is gone and a new building is going up, one storey of blockwork walls
  // with starter bars for its columns.
  // ref: SV Aug 2024 (5.56250,-0.23137 h190), (5.56235,-0.23112 h248)
  kernel('w823953881', '', 1, '#a19c92', '#8f8a80', { roof: 'flat', wallMat: 'block', groundH: 3.0 }),
  // North of the road: one of a row of old factory sheds, a tall single storey of beige render with high louvred vents,
  // a brown sheet roof gabled to the road and an open-sided lean-to on posts at its end.
  // ref: SV Aug 2024 (5.56250,-0.23123 h43), (5.56261,-0.23141 h76)
  shed('w510573837', '', 5.0, '#b3a68e', '#7b604b', { roof: 'gable', wallMat: 'render', pitch: 0.35 }),
  // An unfinished concrete frame of three storeys over tyre sellers' sheds, steel decking on the top slab, starter bars
  // above.
  // ref: SV Sept 2024 (5.56213,-0.23095 h238), Aug 2024 (5.56200,-0.23071 h272)
  frame('w823953890', 3, { infill: '#8c877d', frame: '#a39e94', floorH: 3.4 }),
  // The next two factory sheds, side by side: beige render, gable ends to the road under low grey-brown sheet roofs,
  // rows of dark window openings low down.
  // ref: SV Aug 2024 (5.56234,-0.23095 h24 and h42), (5.56244,-0.23114 h63 and h74)
  shed('w510573836', '', 4.8, '#c3b89e', '#7d6f60', { roof: 'gable', wallMat: 'render', pitch: 0.25 }),
  shed('w510573835', '', 5.4, '#c5bba2', '#7a6e62', { roof: 'gable', wallMat: 'render', pitch: 0.25 }),
  // The TotalEnergies station: a flat canopy with a white fascia on slim grey columns over the pumps (brand left out).
  // ref: SV Aug 2024 (5.56165,-0.23014 h290), (5.56180,-0.23039 h267)
  { id: 'w632373606', name: 'Subtotal', floors: 1, groundH: 5.4,
    skin: [{ skin: { kind: 'open', module: 7.0, colW: 0.4, colour: '#c3c6c8', fascia: 0.9, fasciaColour: '#e8e9e7' } }],
    roof: { parapet: 0, deck: '#d8d9d7' } },
  // The Shell station north of the road has no canopy now: a single storey of white render, the shop with a glass front
  // and a lube bay, each under the brand's yellow fascia; one pump island stands in front.
  // ref: SV Aug 2024 (5.56190,-0.23013 h326), (5.56205,-0.23035 h12)
  bld('w632373604', 'Shell', { floors: 1, groundH: 4.4, wall: '#ebeae6', front: { facing: 211 }, shops: true, shopModule: 5.0, shutters: ['#d8d8d4'], parapet: 0.5,
    extra: { ground: { canopies: [{ sides: { facing: 211 }, depth: 0.3, h: 3.0, t: 0.8, colour: '#efbe2d' }] } } }),
  // w1295112042, w1295112041 and w823953887 stand behind the long three-storey shop block below and cannot be seen in
  // any of their pictures (the block fills them): left to the procedural shell.

  // The long shop block those pictures show (not in the batch: its height data says 6 m, but it has three storeys):
  // maroon roller doors on the ground floor, a gallery with white rails in front of maroon doors on the first, a grey
  // top floor with small windows, steel stairs at both ends.
  // ref: SV Aug 2024 (5.56171,-0.23024 h221; 5.56170,-0.23021 h202), Feb 2016 (5.56157,-0.22995 h242)
  paintFloors(bld('w746615625', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#e8e6e1', win: 'dark', winW: 1.3, winH: 1.3, module: 3.6, frame: '#2d2f31',
    front: { facing: 31 }, shops: true, shopModule: 3.6, shutters: ['#8b3a36', '#7a312e'], balcony: { floors: [1, 1], rail: 'bars', colour: '#dcdcd9', depth: 1.6 },
    parapet: 0.4 }), [2, 2], '#9b9b97'),
  // Behind the Total station's office: a small two-storey house of bare brown block under a rusty red hipped roof,
  // mostly hidden. Low confidence.
  // ref: SV Aug 2024 (5.56176,-0.23033 h225)
  kernel('ob@-1167.6,-5364.3', '', 2, '#a68b70', '#8b4c39', { roof: 'hip', pitch: 0.25 }),
  // The Total station's office: one storey of charcoal render with a white parapet band and a stone-clad corner, a
  // dark door to the road (the station's name and the bank kiosk in front are left out).
  // ref: SV Aug 2024 (5.56176,-0.23033 h228), (5.56159,-0.23003 h267)
  bld('ob@-1162.2,-5355.7', '', { floors: 1, groundH: 3.6, wall: '#4b4b4e', trim: '#e7e7e4', win: 'dark', winW: 1.0, winH: 2.1, sill: 0.1, module: 5.0,
    front: { facing: 30 }, parapet: 1.3 }),
  // At the circle, north of the road: three storeys of stained cream render, the ground floor of tyre and parts shops
  // set back behind columns under the floor above, a strip of windows on the first floor and narrow windows between
  // maroon fins above; the empty billboard frames on its roof are left out.
  // ref: SV Aug 2024 (5.56167,-0.22971 h14), (5.56181,-0.22997 h69)
  bld('w632373603', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#d9d0bc', trim: '#7c4a46', pilasters: true, win: 'clear', winW: 0.9, winH: 1.6, module: 1.4,
    frame: '#3b3d3f', front: { facing: 212 }, shops: true, shutters: ['#5c5f62', '#8b8f92'],
    extra: { ground: { colonnade: { inset: 1.8, module: 4.5, colW: 0.45, colour: '#cfc6b1' } }, roof: { parapet: 0.8, coping: '#d9d0bc' } } }),
  // At the circle: one tall storey of shops in white render with a red base, under a low dark sheet roof; a band of
  // billboards on frames hides its front above the shops (left out).
  // ref: SV Aug 2024 (5.56118,-0.22958 h227)
  bld('w879391536', '', { floors: 1, groundH: 4.4, wall: '#e5e1d9', front: { facing: 28 }, shops: true, shopModule: 3.4, shutters: ['#7f8487', '#a0a4a6'],
    roof: 'gable', roofColour: '#5e5954', pitch: 0.15, eaves: 0.5 }),
];
