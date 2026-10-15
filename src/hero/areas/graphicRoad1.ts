// Graphic Road, its western stretch from Obetsebi Lamptey Circle down towards the Korle Lagoon bridges, batch 1 (the
// route streets): car showrooms, workshops, warehouses and a few old plazas. Street View look-only, Feb and Mar 2016,
// Aug and Sept 2024. Written from the batch file. Brands, logos, billboards and the printed film on new cladding are
// left out; the wall or panel under them is drawn.
import { bld, frame, glass, kernel, shed, skip } from '../kit';
import type { Hex, HeroSpec, Side, SkinRule } from '../types';

// a showroom's ground floor: tall clear glass between piers, lit like a shop
const SHOW = glass('clear', { lit: 'always' });
const showGlass = (sides: Side, module: number, pier: Hex): SkinRule => ({
  sides, floors: [0, 0], skin: { kind: 'curtain', module, mullion: pier, mullionW: 0.45, mullionD: 0.2, glass: SHOW },
});
// vents and breeze-block openings: dark holes, no rooms behind
const HOLE = { tint: '#1e2124' as Hex, refl: 0.05, rooms: false, lit: 'never' as const };

export const specs: HeroSpec[] = [
  // At the circle, beside the flyover road: a row of single-storey shops and stalls under rusty sheet roofs; nothing
  // taller stands here in 2024 (the tower behind is further back), though the height data says 11 m. Low confidence.
  // ref: SV Aug 2024 (5.56110,-0.22935 h202), Feb 2016 (5.56106,-0.22900 h233)
  kernel('ob@-1045.4,-5448.9', '', 1, '#a99d8a', '#7c5d47', { roof: 'gable', pitch: 0.2, groundH: 3.2 }),
  // Two storeys in mint green facing the circle, dark green shutters on the shops below, a few windows with air
  // conditioners above, a low dark sheet roof behind a thin eave.
  // ref: SV Aug 2024 (5.56110,-0.22935 h190)
  bld('w879391535', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#a8d39f', win: 'clear', winW: 1.3, winH: 1.3, module: 3.4, front: { facing: 31 },
    shops: true, shutters: ['#2f6e5c', '#3e7f6a'], roof: 'hip', roofColour: '#6b6862', pitch: 0.15, eaves: 0.4 }),
  // A car showroom going up in 2024: one tall glazed storey behind square piers on the road and round the corner
  // towards the circle, a deep band of new cladding (still in its printed film) above; the steel frame on its roof
  // carries a billboard and is left out.
  // ref: SV Aug 2024 (5.56119,-0.22872 h8), (5.56140,-0.22901 h61)
  {
    id: 'ob@-959.4,-5356.3', name: '', floors: 2, groundH: 4.8, floorH: 2.6,
    skin: [
      showGlass({ facing: 263 }, 4.5, '#c9ccce'),
      { sides: { facing: 263 }, floors: [1, 1], skin: { kind: 'solid', wall: '#dde0e3', finish: 'acp', panel: [1.25, 2.6], joint: '#b3b7ba' } },
      { skin: { kind: 'solid', wall: '#d5d1c9', finish: 'render' } },
    ],
    roof: { parapet: 0.3, coping: '#dde0e3' },
  },
  // Two storeys beside the flyover: green roller shutters on the ground floor, white walls above (lilac at one end)
  // with a few windows, a rusty gabled sheet roof seen from the flyover.
  // ref: SV Aug 2024 (5.56098,-0.22870 h238), Mar 2016 (5.56092,-0.22865 h234)
  bld('w879757412', '', { floors: 2, groundH: 3.6, wall: '#ebe8e2', win: 'clear', winW: 1.2, winH: 1.3, module: 3.2, front: { facing: 28 },
    shops: true, shutters: ['#3f8050', '#4f8f5e'], roof: 'gable', roofColour: '#8b7c6b', pitch: 0.2, eaves: 0.5 }),
  // The two-storey tyre shop of 2016 is gone: in 2024 five storeys of red-brown brick infill go up in a concrete frame
  // with its edges rendered terracotta, big openings not yet glazed, scaffolding on the street side.
  // ref: SV Aug 2024 (5.56098,-0.22870 h238) and (5.56085,-0.22849 h283); Mar 2016 (5.56092,-0.22865 h234)
  bld('w879757411', '', { floors: 5, groundH: 3.8, floorH: 3.2, wall: '#a8714f', finish: 'brick', trim: '#c96a3c', ledges: true,
    win: 'dark', winW: 1.8, winH: 1.6, module: 3.4, front: { facing: 76 }, parapet: 0.3 }),
  // Stallion Motors Ghana: a showroom of tall glass between grey piers under a band of grey cladding panels; behind it
  // a block of raw concrete rises a storey higher with a row of small vents.
  // ref: SV Aug 2024 (5.56106,-0.22849 h12), (5.56123,-0.22881 h52)
  {
    id: 'w631316960', name: 'Stallion Motors Ghana', floors: 2, groundH: 5.0, floorH: 2.8,
    skin: [
      showGlass({ facing: 218 }, 5.0, '#cdd0d1'),
      { sides: { facing: 218 }, floors: [1, 1], skin: { kind: 'solid', wall: '#c8cbcc', finish: 'acp', panel: [1.6, 2.8], joint: '#97999b' } },
      { skin: { kind: 'solid', wall: '#bab2a5', finish: 'concrete' } },
    ],
    parts: [{ anchor: { side: { facing: 38 }, at: 0.5, w: 49, d: 37.5, out: 0.05 }, floors: [2, 2],
      skin: [{ skin: { kind: 'punched', wall: '#bdb3a2', finish: 'concrete', module: 4.0, win: [1.5, 0.6], sill: 1.6, reveal: 0.15, frame: '#5a5650', glass: HOLE } }],
      roof: { parapet: 0.5, coping: '#b3a997' } }],
    roof: { parapet: 0.25, coping: '#c8cbcc' },
  },
  // Behind Quartey Memorial Plaza: in 2016 a dark, unfinished two-storey concrete block (open bays, a tyre shop under
  // it); hidden by the plaza in 2024. Low confidence.
  // ref: SV Mar 2016 (5.56057,-0.22810 h280), Feb 2016 (5.56065,-0.22823 h244)
  frame('w879757413', 2, { infill: '#6f6b64', frame: '#8e8a82' }),
  // Quartey Memorial Plaza (its name is on the front): three storeys of cream render, blue roller doors on the shops,
  // a walkway balcony with blue railings along the first floor over a pink band, blue-framed windows, a rusty hipped
  // roof with deep eaves and a blue fascia.
  // ref: SV Aug 2024 (5.56085,-0.22849 h194), Mar 2016 (5.56071,-0.22833 h245)
  bld('w879757409', 'Quartey Memorial Plaza', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#ece6d8', trim: '#e8c7b4', win: 'clear', frame: '#2f5d9e',
    winW: 1.0, winH: 1.3, module: 2.6, front: { facing: 75 }, shops: true, shutters: ['#2f5d9e', '#3b6fb5'],
    balcony: { floors: [1, 1], depth: 1.5, rail: 'bars', colour: '#2f5d9e', slab: '#e8c7b4' }, roof: 'hip', roofColour: '#93684f', pitch: 0.25, eaves: 1.0 }),
  // Two storeys of cream render under a scalloped coral-red band at the roof and another over the ground floor; a long
  // ribbon of windows upstairs on the road, a glazed banking hall and shops below, an outside stair at the east end.
  // (CalBank was here in 2016; the bank has since moved to the cream block further east.)
  // ref: SV Feb 2016 (5.56021,-0.22758 h243), Aug 2024 (5.56004,-0.22722 h272)
  {
    id: 'ob@-878.0,-5522.5', name: '', floors: 2, groundH: 4.0, floorH: 3.6,
    skin: [
      { sides: { facing: 29 }, floors: [0, 0], skin: { kind: 'curtain', module: 3.0, mullion: '#cfc8bd', mullionW: 0.3, glass: SHOW } },
      { sides: { facing: 29 }, skin: { kind: 'ribbon', band: '#ece6dc', finish: 'render', glassH: 1.8, sill: 0.9, module: 1.6, mullion: '#e3ddd3', glass: glass('dark'), bandD: 0.1 } },
      { skin: { kind: 'punched', wall: '#ece6dc', finish: 'render', module: 3.6, win: [1.2, 1.2], sill: 1.0, reveal: 0.15, frame: '#5a5a58', glass: glass('dark') } },
    ],
    ground: { canopies: [{ sides: { facing: 29 }, depth: 1.2, h: 3.4, t: 0.6, colour: '#cf4b3f' }] },
    roof: { parapet: 0, crown: { h: 1.2, inset: 0, skin: { kind: 'solid', wall: '#cf4b3f', finish: 'render' } } },
  },
  // An unfinished office block behind blue hoarding: five storeys of bare concrete with rows of wide unglazed
  // openings, deep cantilevered balconies with solid parapets at the west end, a stair tower at the east end.
  // ref: SV Aug 2024 (5.56074,-0.22801 h72), (5.56115,-0.22865 h99)
  bld('w746960111', '', { floors: 5, groundH: 4.0, floorH: 3.4, wall: '#aaa090', finish: 'concrete', win: 'dark', winW: 2.4, winH: 1.3, sill: 1.0,
    module: 3.8, front: { facing: 211 }, balcony: { sides: { facing: 302 }, floors: [1, 4], every: 2, w: 2, depth: 1.8, rail: 'solid', colour: '#b9af9f', slab: '#b3a998' },
    plant: 1, parapet: 0.6 }),
  // Francopat (its name is on the gable wall): a tall single storey of pink render under a grey hipped sheet roof,
  // behind a pink compound wall.
  // ref: SV Aug 2024 (5.56008,-0.22728 h224), (5.55990,-0.22699 h251)
  kernel('ob@-846.9,-5568.9', 'Francopat', 1, '#e0a7bd', '#77787a', { roof: 'hip', groundH: 6.5, pitch: 0.22 }),
  // CalBank's Graphic Road branch (the pylon of 2016 named it): two storeys of cream render, a glazed banking hall with
  // a yellow canopy over the door and the ATM, a recessed balcony with lattice panels and wide dark windows above.
  // ref: SV Aug 2024 (5.55975,-0.22677 h228), (5.55961,-0.22653 h261)
  {
    id: 'ob@-778.5,-5586.8', name: 'CalBank, Graphic Road', floors: 2, groundH: 4.2, floorH: 3.4,
    skin: [
      { sides: { facing: 31 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#d9d2bf', mullionW: 0.25, glass: SHOW } },
      { sides: { facing: 31 }, skin: { kind: 'punched', wall: '#ece3cc', finish: 'render', module: 4.2, win: [3.4, 2.0], sill: 0.6, reveal: 0.2, frame: '#4a4440', glass: glass('dark') } },
      { skin: { kind: 'punched', wall: '#ece3cc', finish: 'render', module: 4.5, win: [1.2, 1.2], sill: 1.0, reveal: 0.15, frame: '#4a4440', glass: glass('dark') } },
    ],
    balconies: [{ sides: { facing: 31 }, floors: [1, 1], every: 2, w: 1, depth: 1.0, slab: '#e2d8c0', rail: 'solid', railColour: '#e6dcc4' }],
    ground: { canopies: [{ sides: { facing: 31 }, at: 0.45, w: 7, depth: 1.2, h: 3.4, t: 0.5, colour: '#dfae22' }] },
    roof: { parapet: 0.9, coping: '#e2d8c0' },
  },
  // A long warehouse set back behind a wall and a yard: a white base with a band of breeze-block vents, light grey
  // ribbed metal cladding above, a low sheet roof.
  // ref: SV Aug 2024 (5.56011,-0.22714 h47), (5.55956,-0.22623 h349)
  {
    id: 'w613966241', name: '', floors: 2, groundH: 3.0, floorH: 6.5,
    skin: [
      { floors: [0, 0], skin: { kind: 'punched', wall: '#e6e4de', finish: 'render', module: 2.4, win: [1.8, 0.5], sill: 2.0, reveal: 0.1, frame: '#e6e4de', glass: HOLE } },
      { skin: { kind: 'solid', wall: '#d3d5d4', finish: 'ribbed' } },
    ],
    roof: { parapet: 0 },
    procedural: { roof: 'gable', roofMat: 'sheet', roofColour: '#a3a5a3', wall: '#d3d5d4', pitch: 0.1, overhang: 0.4, roofOnly: true },
  },
  // Three storeys painted royal blue, groups of light blue panes in white frames, a pale blue band over the ground
  // floor; the corner towards the road is covered by a painted truck advert (left out).
  // ref: SV Aug 2024 (5.55972,-0.22671 h205), (5.55957,-0.22647 h250)
  bld('w879759224', '', { floors: 3, groundH: 4.0, wall: '#22429c', win: 'mirror', frame: '#eef0f0', winW: 3.0, winH: 1.4, module: 4.2, front: { facing: 80 },
    canopy: { depth: 0.8, colour: '#3d8fd2' } }),
  // Silver Star Auto (its name is on the fascia): three storeys clad in pale steel-blue panels, windows recessed in
  // bands behind square columns, a glazed showroom below, the roof slab projecting all round.
  // ref: SV Aug 2024 (5.55978,-0.22659 h52), (5.55956,-0.22623 h349)
  {
    id: 'w746960112', name: 'Silver Star Auto', floors: 3, groundH: 4.5, floorH: 3.4,
    skin: [
      showGlass({ facing: 208 }, 3.6, '#8d9db0'),
      { skin: { kind: 'ribbon', band: '#9fb0c4', finish: 'acp', glassH: 1.7, sill: 0.9, module: 1.8, mullion: '#4c5866', glass: glass('dark'), bandD: 0.3 } },
    ],
    roof: { parapet: 0, canopy: { overhang: 1.5, t: 0.5, colour: '#9fb0c4', h: 0.1 } },
  },
  // Platinum Motors (the name over its showroom): six storeys of grey concrete with red floor bands and small windows
  // in groups, a glazed showroom on the road; its east end is still an open frame of red-edged slabs. The red steel
  // pergola on the roof, the tyre-centre signs and the fuel station canopy in front are left out.
  // ref: SV Aug 2024 (5.55943,-0.22624 h231), (5.55923,-0.22589 h262)
  {
    id: 'w746960158', name: 'Platinum Motors', floors: 6, groundH: 5.0, floorH: 3.3,
    skin: [
      showGlass({ facing: 32 }, 4.0, '#b5322a'),
      { sides: { facing: 122 }, floors: [1, 5], skin: { kind: 'frame', frame: '#b8342b', finish: 'concrete', module: 4.5, colW: 0.45, colD: 0.1, slabH: 0.45, slabD: 0.15, recess: 4.0,
        infill: { kind: 'solid', wall: '#7c776f', finish: 'concrete' } } },
      { skin: { kind: 'punched', wall: '#9d978c', finish: 'concrete', module: 3.0, win: [1.4, 0.9], sill: 1.0, reveal: 0.2, frame: '#3a3633', glass: glass('dark', { lit: 'never' }),
        ledge: { d: 0.25, h: 0.35, colour: '#b8342b' } } },
    ],
    roof: { parapet: 1.0, coping: '#b8342b' },
  },
  // A Peugeot showroom (Silver Star Auto): one tall glazed storey between navy piers under a deep navy fascia, a
  // brown sheet roof rising behind it.
  // ref: SV Aug 2024 (5.55916,-0.22577 h228), (5.55902,-0.22554 h258)
  {
    id: 'w882483427', name: '', floors: 2, groundH: 4.4, floorH: 2.0,
    skin: [
      showGlass({ facing: 74 }, 3.8, '#1e2a50'),
      { sides: { facing: 74 }, floors: [1, 1], skin: { kind: 'solid', wall: '#1f2b52', finish: 'acp', panel: [1.25, 2.0], joint: '#151d38' } },
      { skin: { kind: 'solid', wall: '#d8d4cb', finish: 'render' } },
    ],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#a17c5f', wall: '#d8d4cb', pitch: 0.18, overhang: 0.3, roofOnly: true },
  },
  // A single-storey store of faded blue render behind a blue compound wall, low vaulted roofs showing over its parapet.
  // ref: SV Aug 2024 (5.55937,-0.22591 h51); the near view (h14) is blocked by a tyre stall
  shed('w746960114', '', 5.5, '#4d8dbf', '#9a9590', { roof: 'gable', wallMat: 'render', pitch: 0.1 }),
  // A warehouse yard: a tall shed of grey ribbed metal with a low pitched roof, fronted by single-storey white blocks
  // with breeze-block panels and blue bases.
  // ref: SV Aug 2024 (5.55894,-0.22520 h16), (5.55921,-0.22564 h56)
  {
    id: 'w746960115', name: '', floors: 2, groundH: 3.2, floorH: 4.5,
    skin: [
      { floors: [0, 0], skin: { kind: 'punched', wall: '#ebe9e4', finish: 'render', module: 2.6, win: [1.6, 1.2], sill: 0.9, reveal: 0.12, frame: '#ebe9e4', glass: HOLE } },
      { skin: { kind: 'solid', wall: '#a8aaa7', finish: 'ribbed' } },
    ],
    roof: { parapet: 0 },
    procedural: { roof: 'gable', roofMat: 'sheet', roofColour: '#8f918e', wall: '#a8aaa7', pitch: 0.12, overhang: 0.5, roofOnly: true },
  },
  // Japan Motors' service centre: one long storey under a broad rusty sheet roof (solar panels on it), a white fascia
  // over a glazed front on the road.
  // ref: SV Aug 2024 (5.55859,-0.22483 h235), (5.55840,-0.22453 h264)
  {
    id: 'w879757633', name: '', floors: 2, groundH: 3.8, floorH: 1.6,
    skin: [
      showGlass({ facing: 29 }, 4.0, '#d8d8d5'),
      { sides: { facing: 29 }, floors: [1, 1], skin: { kind: 'solid', wall: '#ecebe8', finish: 'acp', panel: [1.25, 1.6] } },
      { skin: { kind: 'solid', wall: '#dedbd3', finish: 'render' } },
    ],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#9c7a5e', wall: '#dedbd3', pitch: 0.14, overhang: 0.8, roofOnly: true },
  },
  // Kia Motors (OSM): a single storey of mid-blue render with dark windows under a grey hipped sheet roof, inside a
  // blue-walled compound.
  // ref: SV Aug 2024 (5.55887,-0.22509 h47), (5.55901,-0.22531 h80)
  kernel('w770232924', 'Kia Motors', 1, '#7aa6d1', '#6f6a64', { roof: 'hip', pitch: 0.25, groundH: 3.6 }),
  // A long two-storey block of white render with blue-framed windows behind the blue compound, a water tank on a stand.
  // Seen only over the compound wall; low confidence.
  // ref: SV Aug 2024 (5.55887,-0.22509 h35) and (5.55887,-0.22509 h47)
  bld('w878728193', '', { floors: 2, groundH: 3.4, wall: '#e9e7e1', win: 'clear', frame: '#2f5ea8', winW: 1.2, winH: 1.3, module: 3.2, front: { facing: 301 }, plant: 1, parapet: 0.5 }),
  // Japan Motors (its name is on the front): three storeys, a glazed showroom below, two floors of continuous window
  // bands between white cladding bands, a white stair tower on the roof.
  // ref: SV Aug 2024 (5.55840,-0.22453 h227), (5.55822,-0.22424 h258)
  {
    id: 'w879757629', name: 'Japan Motors', floors: 3, groundH: 4.6, floorH: 3.4,
    skin: [
      showGlass({ facing: 30 }, 4.0, '#c9cbcc'),
      { skin: { kind: 'ribbon', band: '#e4e5e4', finish: 'acp', glassH: 1.9, sill: 0.8, module: 1.6, mullion: '#3f4448', glass: glass('dark'), bandD: 0.25 } },
    ],
    roof: { parapet: 0.9, coping: '#e4e5e4', plant: [{ w: 5, d: 5, h: 4.5, colour: '#eeeeec' }] },
  },
  // Rana Motors (its name is on the front): a showroom of white walls and wide glass on the road, and behind it big
  // workshop sheds in three bays under terracotta-coloured sheet roofs, their white gable ends on the road (drawn as
  // hipped roofs: the parts take no gables).
  // ref: SV Aug 2024 (5.55836,-0.22426 h5), (5.55870,-0.22481 h61), (5.55887,-0.22509 h47)
  {
    id: 'w878728195', name: 'Rana Motors', floors: 1, groundH: 6.5,
    skin: [
      { sides: { facing: 211 }, skin: { kind: 'punched', wall: '#e9e6df', finish: 'render', module: 7.0, win: [5.2, 3.6], sill: 0.4, reveal: 0.2, frame: '#3e4246', glass: SHOW } },
      { skin: { kind: 'solid', wall: '#e2ded5', finish: 'render' } },
    ],
    parts: [0.17, 0.5, 0.83].map((at) => ({
      anchor: { side: { facing: 211 }, at, w: 24, d: 77, out: -0.4 }, floors: [0, 0] as [number, number],
      skin: [{ skin: { kind: 'solid' as const, wall: '#e2ded5' as Hex } }],
      roof: { hip: { pitch: 0.28, overhang: 0.8, colour: '#c39a7c' as Hex, finish: 'metal' as const } },
    })),
    roof: { parapet: 0, deck: '#b8957a' },
  },
  // A narrow two-storey block in front of the sheds (a truck and bus service in 2024, under a tyre billboard in 2016):
  // cream walls with dark windows upstairs, a weathered grey-green fascia band over the open ground floor.
  // ref: SV Feb 2016 (5.55819,-0.22402 h12), Aug 2024 (5.55836,-0.22426 h60)
  bld('ob@-441.0,-5691.7', '', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#dcd5c4', win: 'dark', frame: '#8a2f2a', winW: 1.5, winH: 1.3, module: 3.2,
    front: { facing: 211 }, shops: true, shutters: ['#8b9187'], base: '#8b9187' }),
  skip('ob@-438.6,-5686.6', 'duplicate of the front block ob@-441.0,-5691.7'),
  // A tall white single-storey workshop with its gable end on the road, a couple of small barred windows high up, a
  // rusty sheet roof.
  // ref: SV Aug 2024 (5.55815,-0.22394 h23), (5.55829,-0.22415 h52)
  shed('w883249986', '', 6.5, '#e9e7e2', '#8d6248', { roof: 'gable', wallMat: 'render', pitch: 0.3 }),
  // A grey blockwork shed with its gable towards the road, at the back of an open yard.
  // ref: SV Aug 2024 (5.55808,-0.22383 h34)
  shed('w883249991', '', 5.5, '#a19f99', '#76736d', { roof: 'gable', wallMat: 'block', pitch: 0.25 }),
  // Honda (OSM): two storeys of silver cladding bands, a glazed showroom between grey piers, a band of dark windows
  // upstairs under a deep fascia; billboard frames on the roof left out.
  // ref: SV Aug 2024 (5.55756,-0.22316 h241), (5.55774,-0.22345 h185)
  {
    id: 'w770232918', name: 'Honda', floors: 2, groundH: 4.8, floorH: 4.2,
    skin: [
      showGlass({ facing: 345 }, 3.6, '#b4b8bb'),
      { skin: { kind: 'ribbon', band: '#c9cccd', finish: 'acp', glassH: 1.6, sill: 1.2, module: 1.6, mullion: '#3d4246', glass: glass('dark'), bandD: 0.3 } },
    ],
    roof: { parapet: 1.0, coping: '#c9cccd' },
  },
  // Toyota Ghana (OSM Toyota; "Toyota Ghana Co. Ltd." on the front): two storeys of pale grey cladding, a glazed
  // showroom below, a row of windows with bronze blinds upstairs; a steel shade frame on the roof left out.
  // ref: SV Aug 2024 (5.55776,-0.22328 h37), (5.55802,-0.22373 h83)
  {
    id: 'w746960156', name: 'Toyota Ghana', floors: 2, groundH: 4.6, floorH: 3.8,
    skin: [
      showGlass({ facing: 210 }, 3.6, '#c4c6c7'),
      { sides: { facing: 210 }, skin: { kind: 'punched', wall: '#d3d5d6', finish: 'acp', module: 4.4, win: [2.2, 1.3], sill: 1.0, reveal: 0.12, frame: '#8f4a32', glass: glass('bronze') } },
      { skin: { kind: 'solid', wall: '#cdd0d1', finish: 'acp' } },
    ],
    roof: { parapet: 0.8, coping: '#d3d5d6' },
  },
  // One of a row of long strips with their ends on the road: here a double-height front clad in red panels over
  // glazed shops, and at the back a three-storey block of beige render under a brown pitched roof.
  // ref: SV Aug 2024 (5.55746,-0.22299 h218), (5.55762,-0.22324 h178)
  {
    id: 'w770232913', name: '', floors: 2, groundH: 4.0, floorH: 3.8,
    skin: [
      { sides: { facing: 29 }, floors: [0, 0], skin: { kind: 'shops', module: 3.6, pier: '#2a2a2c', finish: 'acp', shutters: ['#c62a2a', '#3a3a3c'], glazed: 0.5, openH: 3.0 } },
      { sides: { facing: 29 }, floors: [1, 1], skin: { kind: 'solid', wall: '#d8262a', finish: 'acp', panel: [1.2, 1.2], joint: '#a81d20' } },
      { skin: { kind: 'solid', wall: '#d9c6a6', finish: 'render' } },
    ],
    parts: [{ anchor: { side: { facing: 210 }, at: 0.5, w: 11, d: 22 }, floors: [2, 2],
      skin: [{ skin: { kind: 'punched', wall: '#d9c6a6', finish: 'render', module: 3.6, win: [1.2, 1.2], sill: 1.0, reveal: 0.15, frame: '#5a524a', glass: glass('dark') } }],
      roof: { hip: { pitch: 0.4, overhang: 0.5, colour: '#8a6650', finish: 'metal' } } }],
    roof: { parapet: 0.2, coping: '#d8262a' },
  },
  // The tall middle strip of the row: three storeys of beige render with its gable on the road, a brown grille door,
  // a big round arch over the first floor and a grid of brown glass panels above it, a brown sheet roof.
  // ref: SV Aug 2024 (5.55733,-0.22276 h202), (5.55718,-0.22252 h241)
  bld('w770232916', '', { floors: 3, groundH: 4.0, floorH: 3.4, wall: '#d8c3a2', trim: '#c9b08c', win: 'bronze', winW: 2.4, winH: 1.8, module: 3.0,
    front: { facing: 32 }, shops: true, shutters: ['#7a3b2a'], roof: 'gable', roofColour: '#8b6b55', pitch: 0.35, eaves: 0.5 }),
  // A 1970s-looking office block behind tall trees (a Toyota Ghana pylon at its gate): three storeys, dark glass set
  // back behind deep slab edges with glass balustrades on the west and south, a very deep fascia slab at the top, a
  // plain white end block with small windows to the east.
  // ref: SV Aug 2024 (5.55743,-0.22274 h36), (5.55764,-0.22309 h72)
  {
    id: 'w1106792776', name: '', floors: 3, groundH: 4.2, floorH: 3.8,
    skin: [
      { floors: [0, 0], skin: { kind: 'solid', wall: '#b9b2a4', finish: 'concrete' } },
      { sides: { facing: 235 }, skin: { kind: 'curtain', module: 2.0, mullion: '#4e4c48', glass: glass('dark', { tint: '#34403f' }) } },
      { skin: { kind: 'punched', wall: '#e6e4de', finish: 'render', module: 4.5, win: [1.4, 1.2], sill: 1.0, reveal: 0.15, frame: '#5a5a58', glass: glass('dark') } },
    ],
    balconies: [{ sides: { facing: 235 }, floors: [1, 2], every: 1, w: 1, depth: 1.6, slab: '#cfc6b4', rail: 'glass', railColour: '#b9c4c6' }],
    roof: { parapet: 0, canopy: { overhang: 1.8, t: 1.2, colour: '#cfc6b4', h: 0 } },
  },
  // w746949823 (the big block east of the Toyota offices, 103 x 63 m) is left out: both views show only the tall
  // trees along its fence. ref: SV Sept 2024 (5.55716,-0.22235 h56), (5.55678,-0.22169 h359)
];
