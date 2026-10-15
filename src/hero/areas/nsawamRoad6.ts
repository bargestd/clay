// Nsawam Road (N6), its southern stretch leaving Kwame Nkrumah Circle northwards: Circle's markets, shops and offices,
// the Accra North Post Office, the Aseda Twin Towers and the old plots of Kokomlemle and Accra New Town, batch 6 (the
// route streets). Street View look-only, Aug and Oct 2024 (one older, blurred capture at the Yas Hotel). Written from the
// batch file. Brands, logos, billboards, banners and painted adverts are left out; the wall under them is drawn.
// Left out (the procedural shell stays), because nothing of them shows from the road: ob@329.9,-3965.6 (behind the
// Church of Christ), w382180448 (behind the gable-fronted shop block and the white red-roofed block),
// ob@526.2,-4309.1 (behind the Circle Mall block and the old balustraded shops).
import { bld, glass, kernel, shophouse, skip } from '../kit';
import type { Hex, HeroSpec, SkinRule } from '../types';

// rules put in front of a helper's own (first match wins): a side or a storey that differs from the rest
const withRules = (s: HeroSpec, ...rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });
// timber louvred shutters, closed: the window panes become flat painted boards (no rooms, no light behind)
const timber = (s: HeroSpec, tint: Hex): HeroSpec => ({
  ...s,
  skin: s.skin.map((r) => (r.skin.kind === 'punched'
    ? { ...r, skin: { ...r.skin, glass: { tint, refl: 0.05, rooms: false, lit: 'never' as const }, louvres: undefined } } : r)),
});

// The Aseda Twin Towers: two seven-storey blocks of blue glass on dark blue mullions, the side walls in gold panels with
// tall narrow blue windows, the top floor stepped back; a faceted glass bay up the middle of the front between gold
// strips rises a storey above the roof; the ground floor is shops behind green steel grilles under a gold fascia.
const ASEDA_GLASS = { tint: '#3360a6' as Hex, refl: 0.55 };
const aseda = (id: string, facing: number, mast: boolean): HeroSpec => ({
  id, name: 'Aseda Twin Towers', floors: 7, groundH: 4.8, floorH: 3.5,
  skin: [
    { sides: { facing }, floors: [0, 0], skin: { kind: 'shops', module: 4.0, pier: '#cfad6c', finish: 'acp', shutters: ['#7f9a84', '#8fa592'], closed: 0.7, openH: 3.4 } },
    { sides: { facing }, skin: { kind: 'curtain', module: 1.5, mullion: '#2b4778', glass: ASEDA_GLASS } },
    { skin: { kind: 'punched', wall: '#d2ae6c', finish: 'acp', module: 2.6, win: [1.0, 2.2], sill: 0.6, reveal: 0.1, frame: '#2b4778', glass: ASEDA_GLASS } },
  ],
  tiers: [{ floors: [0, 5] }, { floors: [6, 6], inset: 1.5 }],
  parts: [{
    anchor: { side: { facing }, at: 0.5, w: 7.5, d: 3.0, out: 1.5 }, floors: [0, 7],
    skin: [{ skin: { kind: 'curtain', module: 1.25, mullion: '#2b4778', glass: ASEDA_GLASS, fins: { every: 6, depth: 0.2, w: 0.6, colour: '#d2ae6c' } } }],
    roof: { parapet: 1.2, coping: '#d2ae6c', ...(mast ? { mast: { h: 14 } } : {}) },
  }],
  roof: { parapet: 1.2, coping: '#d2ae6c' },
});

// The Circle Mall block (its corner sign; the Circle View Clinic upstairs), one block of two footprints running back
// from the road: five storeys of blue-grey render with blue-framed windows, the top storey in bare blockwork, shops
// under blue awnings on the road end, open balconies with steel railings on the first and second floors of the north
// side.
const mall = (id: string, name: string, balconies?: number): HeroSpec => ({
  id, ...(name ? { name } : {}), floors: 5, groundH: 3.8, floorH: 3.0,
  skin: [
    { sides: { facing: 257 }, floors: [0, 0], skin: { kind: 'shops', module: 3.2, pier: '#a4b0bb', finish: 'render', shutters: ['#8d9196', '#6f7f8f'], openH: 2.9 } },
    { floors: [4, 4], skin: { kind: 'punched', wall: '#c3bcae', finish: 'concrete', module: 4.0, win: [1.2, 1.1], sill: 1.0, reveal: 0.15, frame: '#3f5f9a', glass: glass('blue') } },
    { skin: { kind: 'punched', wall: '#a4b0bb', finish: 'render', module: 3.4, win: [1.3, 1.3], sill: 0.9, reveal: 0.15, frame: '#3f5f9a', glass: glass('dark') } },
  ],
  ground: { canopies: [{ sides: { facing: 257 }, depth: 1.6, h: 3.2, colour: '#2f5ea8', slope: 0.5, finish: 'fabric' }] },
  ...(balconies !== undefined ? { balconies: [{ sides: { facing: balconies }, floors: [1, 2] as [number, number], every: 1, w: 1, depth: 1.3, slab: '#b9c0c6' as Hex, rail: 'bars' as const, railColour: '#55585b' as Hex }] } : {}),
  roof: { parapet: 0.9, coping: '#c3bcae' },
});

export const specs: HeroSpec[] = [
  // An open steel shed against the north end of the big warehouse: red posts, a blue fascia, a sheet roof, nothing
  // walled in (a car park beside it).
  // ref: SV Aug 2024 (5.57780,-0.21672 h265)
  {
    id: 'ob@319.7,-3561.3', floors: 1, groundH: 5.0,
    skin: [{ skin: { kind: 'open', module: 4.6, colW: 0.25, colour: '#a6402f', fascia: 0.6, fasciaColour: '#3d68a3' } }],
    roof: { parapet: 0 },
  },
  // The long warehouse on the west side of the road, behind a painted compound wall: two tall storeys of walls painted in
  // big blocks of grey, cream, ochre and blue, a high row of louvred windows, a low gabled sheet roof running the length
  // of the building with its gable ends to the north and south (the lettering on the front left out).
  // ref: SV Aug 2024 (5.57770,-0.21672 h219; 5.57780,-0.21672 h265; 5.57703,-0.21670 h311)
  {
    id: 'w157016110', floors: 2, groundH: 5.0, floorH: 5.5,
    skin: [
      { floors: [1, 1], skin: { kind: 'mosaic', module: 6.4, rows: 1, finish: 'render',
        colours: ['#c9c5bb', '#e1dac8', '#d4a33f', '#c2beb3', '#5d6fa5', '#e6dfcd', '#d9ae4c'],
        windows: { every: 2, w: 4.0, h: 1.1, sill: 3.6, frame: '#55595c', glass: glass('louvre') } } },
      { skin: { kind: 'mosaic', module: 6.4, rows: 1, finish: 'render',
        colours: ['#c9c5bb', '#e1dac8', '#d4a33f', '#c2beb3', '#5d6fa5', '#e6dfcd', '#d9ae4c'] } },
    ],
    roof: { gables: { n: 1, pitch: 0.2, colour: '#8e908d', along: true, overhang: 0.5 } },
  },
  // A new office block of six storeys: on the road a curtain wall of blue glass on grey mullions (its middle bay is the
  // next footprint), the other sides white aluminium panels with wide blue windows; the top floor set back in dark grey
  // under a projecting grey roof slab; the ground floor open on white columns for parking.
  // ref: SV Aug 2024 (5.57743,-0.21660 h122; 5.57781,-0.21660 h152)
  {
    id: 'ob@402.8,-3611.7', floors: 6, groundH: 4.5, floorH: 3.4,
    skin: [
      { sides: { facing: 268 }, skin: { kind: 'curtain', module: 1.5, mullion: '#9aa1a7', glass: glass('blue') } },
      { skin: { kind: 'punched', wall: '#eceeed', finish: 'acp', module: 3.0, win: [2.2, 1.6], sill: 0.8, reveal: 0.12, frame: '#9aa1a7', glass: glass('blue') } },
    ],
    tiers: [
      { floors: [0, 4] },
      { floors: [5, 5], inset: 2.0, skin: [{ skin: { kind: 'ribbon', band: '#6d7276', finish: 'acp', glassH: 1.8, sill: 0.6, module: 1.6, mullion: '#3a3d40', glass: glass('dark'), bandD: 0.1 } }] },
    ],
    ground: { colonnade: { inset: 2.5, module: 6.0, colW: 0.6, colour: '#e6e6e2' } },
    roof: { parapet: 1.1, coping: '#7c8186', canopy: { overhang: 2.6, t: 0.6, colour: '#7c8186' } },
  },
  // The middle bay of the office's front, standing forward of the rest: a tall panel of blue glass in a white frame set
  // in grey aluminium panels, five storeys over the open ground floor.
  // ref: SV Aug 2024 (5.57730,-0.21660 h105; 5.57756,-0.21660 h152)
  {
    id: 'ob@395.9,-3619.4', floors: 5, groundH: 4.5, floorH: 3.4,
    skin: [
      { sides: { facing: 268 }, floors: [1, 4], skin: { kind: 'curtain', module: 1.6, mullion: '#e9ebec', mullionW: 0.1, glass: glass('blue'), fins: { every: 4, depth: 0.15, w: 1.6, colour: '#7f858b' } } },
      { skin: { kind: 'solid', wall: '#7f858b', finish: 'acp', panel: [1.2, 0.8], joint: '#5f6469' } },
    ],
    ground: { colonnade: { inset: 2.5, module: 5.0, colW: 0.6, colour: '#e6e6e2' }, skin: [{ skin: { kind: 'curtain', module: 2.0, mullion: '#8d9297', glass: glass('dark') } }] },
    roof: { parapet: 1.1, coping: '#7f858b' },
  },
  // Ewo Bannerman Memorial (its name on the gable): three storeys of off-white render with deep slab ledges at each
  // floor, wide dark windows, a gable of red-brown sheet with its end to the road; grilles on the ground floor.
  // ref: SV Aug 2024 (5.57717,-0.21660 h100; 5.57743,-0.21660 h141)
  bld('ob@405.9,-3636.0', 'Ewo Bannerman Memorial', { floors: 3, groundH: 3.4, floorH: 3.1, wall: '#ebe5d6', trim: '#e3dccb', ledges: true,
    win: 'dark', winW: 1.8, winH: 1.5, module: 3.4, frame: '#3a3a38', front: { facing: 268 }, roof: 'gable', roofColour: '#7c3b2f', pitch: 0.45, eaves: 0.7 }),
  // An old two-storey house in salmon-pink render between grey concrete piers, a deep concrete ledge along the first
  // floor, closed timber louvred shutters, a hipped grey sheet roof with deep eaves, behind a high compound wall.
  // ref: SV Aug 2024 (5.57691,-0.21660 h105; 5.57730,-0.21660 h147)
  timber(bld('ob@401.2,-3658.4', '', { floors: 2, groundH: 3.5, floorH: 3.3, wall: '#e3b9a1', trim: '#a8a49b', pilasters: true,
    win: 'louvre', winW: 1.5, winH: 1.5, module: 3.0, frame: '#55504a', front: { facing: 267 }, canopy: { depth: 0.9, colour: '#a8a49b' },
    roof: 'hip', roofColour: '#78726a', pitch: 0.25, eaves: 0.9 }), '#5f544b'),
  // ref: SV Aug 2024 (5.57656,-0.21669 h273; 5.57631,-0.21669 h315)
  skip('ob@335.6,-3695.6', 'the filling station forecourt and its garden: nothing stands here'),
  // The filling station's canopy: orange columns and a deep orange fascia over a pale underside.
  // ref: SV Aug 2024 (5.57644,-0.21669 h259; 5.57618,-0.21669 h317)
  {
    id: 'ob@343.5,-3713.7', floors: 1, groundH: 5.6,
    skin: [{ skin: { kind: 'open', module: 6.9, colW: 0.6, colour: '#e0582c', fascia: 1.1, fasciaColour: '#e2582b' } }],
    roof: { parapet: 0 },
  },
  // A two-storey block of spare-parts shops: the shops along the road under a blue sheet canopy, the upper storey of the
  // north part clad in rusty brown sheeting, the south part cream render with small windows, a grey parapet over all.
  // ref: SV Aug 2024 (5.57602,-0.21658 h128; 5.57640,-0.21659 h156)
  {
    id: 'ob@406.8,-3784.6', floors: 2, groundH: 4.4, floorH: 3.8,
    skin: [
      { sides: { facing: 269 }, floors: [0, 0], skin: { kind: 'shops', module: 3.6, pier: '#d6cfbd', finish: 'render', shutters: ['#8d9196', '#b8b4aa', '#6f7f8f'], openH: 3.0 } },
      { sides: { facing: 269 }, skin: { kind: 'solid', wall: '#7c5545', finish: 'ribbed' } },
      { skin: { kind: 'punched', wall: '#d6cfbd', finish: 'render', module: 4.8, win: [1.0, 0.9], sill: 1.5, reveal: 0.15, frame: '#4a4d50', glass: glass('dark') } },
    ],
    parts: [{
      anchor: { side: { facing: 269 }, at: 0.82, w: 16, d: 8, out: 0.1 }, floors: [1, 1],
      skin: [{ skin: { kind: 'punched', wall: '#d6cfbd', finish: 'render', module: 3.4, win: [1.0, 1.0], sill: 1.2, reveal: 0.15, frame: '#4a4d50', glass: glass('dark') } }],
      roof: { parapet: 1.5, coping: '#cfc8b6' },
    }],
    ground: { canopies: [{ sides: { facing: 269 }, depth: 2.6, h: 3.6, colour: '#4f6f8f', finish: 'sheet', slope: 0.4 }] },
    roof: { parapet: 1.5, coping: '#cfc8b6' },
  },
  // 33 Nsawam Road: three storeys of dirty cream render, long balconies with brown steel railings across both upper
  // floors, tall doors onto them, shops with grey shutters below, a low hipped grey sheet roof with eaves.
  // ref: SV Aug 2024 (5.57477,-0.21664 h269; 5.57455,-0.21663 h328)
  bld('w761509889', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#ddd6c5', trim: '#cbc4b3', win: 'dark', winW: 1.5, winH: 2.1, sill: 0.2,
    module: 3.3, frame: '#4a4440', front: { facing: 88 }, shops: true, shutters: ['#8a8d90', '#6f7377', '#a0a3a6'],
    balcony: { floors: [1, 2], depth: 1.2, rail: 'bars', colour: '#6b4a3a' }, roof: 'hip', roofColour: '#8b8b87', pitch: 0.15, eaves: 0.8 }),
  // Yas Hotel: three storeys of white render under a steep dark blue-grey sheet roof, its gable end to the road with a
  // tall strip of blue glass up the middle, small blue-framed windows along the side towards J.A. Kufuor Avenue.
  // ref: SV (older capture, 5.57455,-0.21663 h261); Aug 2024 (5.57423,-0.21659 h311)
  bld('w761509891', 'Yas Hotel', { floors: 3, groundH: 3.4, floorH: 3.2, wall: '#eeede9', win: 'blue', winW: 0.9, winH: 1.2, module: 2.8,
    frame: '#2f4f9a', front: { facing: 90 }, roof: 'gable', roofColour: '#3e4654', pitch: 0.4, eaves: 0.5,
    extra: { parts: [{ anchor: { side: { facing: 90 }, at: 0.5, w: 3.6, d: 0.6, out: 0.4 }, floors: [1, 2],
      skin: [{ skin: { kind: 'curtain', module: 1.2, mullion: '#2f4f9a', glass: glass('blue') } }], roof: { parapet: 0.3, coping: '#eeede9' } }] } }),
  // Nsawam Road Church of Christ: four storeys of beige render between darker pilasters and string courses, under a
  // gable that faces the road with blue glass blocks in it; a gabled porch on round columns at the entrance (its
  // lettering left out).
  // ref: SV Aug 2024 (5.57423,-0.21659 h248; 5.57393,-0.21656 h304)
  bld('ob@348.4,-3967.3', 'Nsawam Road Church of Christ', { floors: 4, groundH: 3.6, floorH: 3.3, wall: '#ddcdb0', trim: '#c7b698',
    pilasters: true, ledges: true, win: 'dark', winW: 1.4, winH: 1.5, module: 3.2, frame: '#4d4a45', front: { facing: 88 },
    roof: 'gable', roofColour: '#8b857b', pitch: 0.4, eaves: 0.4,
    extra: { ground: { arcade: [{ sides: { facing: 88 }, at: 0.45, w: 8.5, floors: 1, module: 2.8, depth: 3.2, colW: 0.5, colour: '#e8dfcc' }] } } }),
  // An old two-storey shophouse: cream render peeling to pink, brown timber louvred shutters, a hipped grey sheet roof
  // with deep eaves, bookshops and phone shops under sheet awnings.
  // ref: SV Aug 2024 (5.57405,-0.21657 h231; 5.57370,-0.21653 h313)
  timber(shophouse('ob@361.6,-3992.7', '', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#dfcfae', trim: '#d6c5a3', winW: 1.3, winH: 1.6,
    module: 3.2, frame: '#6b4b33', front: { facing: 86 }, pilasters: false, awnings: ['#7d7a72', '#8a6f5a'], roofColour: '#6e6a63', eaves: 1.0 }), '#7a5135'),
  // The Aseda Twin Towers (the name on the building), north and south blocks.
  // ref: SV Aug 2024 (5.57363,-0.21652 h267; 5.57336,-0.21647 h319; 5.57345,-0.21648 h237; 5.57370,-0.21653 h201)
  aseda('w1003701675', 81, true),
  aseda('w1003701674', 80, false),
  // Three storeys of phone shops: peach render, a walkway with steel railings along the first floor, a long balcony
  // with a solid salmon balustrade along the second, shops below (the rooftop billboard left out).
  // ref: SV Aug 2024 (5.57312,-0.21632 h67; 5.57331,-0.21638 h115)
  bld('w1003701676', '', { floors: 3, groundH: 4.2, floorH: 3.2, wall: '#e9cfae', trim: '#dba287', win: 'dark', winW: 1.5, winH: 1.3, module: 3.4,
    frame: '#3f5a46', front: { facing: 260 }, shops: true, shutters: ['#9a9da0', '#7b7f84'],
    balcony: { floors: [1, 2], depth: 1.5, rail: 'solid', colour: '#dba287' } }),
  // Accra North Post Office: an H of four storeys; the long faces a 1960s concrete grid of fins and slab edges round
  // bands of grey precast louvres and windows, the ends in faded pink render with small windows, a red stair head on
  // the roof; the ground floor white with barred windows in red frames. The giant billboard over the front is left out.
  // ref: SV Oct 2024 (5.57286,-0.21634 h219; 5.57269,-0.21637 h208; 5.57189,-0.21614 h251; 5.57171,-0.21609 h286)
  {
    id: 'p157016114', name: 'Accra North Post Office', floors: 4, groundH: 4.2, floorH: 3.5,
    skin: [
      { floors: [0, 0], skin: { kind: 'punched', wall: '#ecebe6', finish: 'render', module: 3.6, win: [1.6, 1.4], sill: 0.9, reveal: 0.15, frame: '#b8322e', glass: glass('dark'), bars: '#3a3a3a' } },
      { sides: { facing: 347, spread: 35 }, skin: { kind: 'punched', wall: '#d8a8a5', finish: 'render', module: 4.0, win: [0.8, 0.9], sill: 1.2, reveal: 0.12, frame: '#4a4a48', glass: glass('dark') } },
      { sides: { facing: 167, spread: 35 }, skin: { kind: 'punched', wall: '#d8a8a5', finish: 'render', module: 4.0, win: [0.8, 0.9], sill: 1.2, reveal: 0.12, frame: '#4a4a48', glass: glass('dark') } },
      { skin: { kind: 'frame', frame: '#c4bfb5', finish: 'concrete', module: 3.6, colW: 0.3, colD: 0.45, slabH: 0.35, slabD: 0.25, recess: 0.2,
        infill: { kind: 'ribbon', band: '#aaa59b', finish: 'louvre', glassH: 1.3, sill: 1.0, module: 1.8, mullion: '#4a4a48', glass: glass('dark'), bandD: 0.04 } } },
    ],
    roof: { parapet: 1.0, coping: '#c4bfb5', plant: [{ w: 6, d: 4, h: 4.0, colour: '#c8473f' }] },
  },
  // Hunts Point Plaza (its name on the front): four storeys of coral-red render with bright red corner strips, small
  // white-framed sliding windows, phone shops below under green and blue awnings (billboards on the roof left out).
  // ref: SV Oct 2024 (5.57270,-0.21620 h93; 5.57242,-0.21617 h42)
  bld('ob@449.6,-4130.3', 'Hunts Point Plaza', { floors: 4, groundH: 4.0, floorH: 3.0, wall: '#d9676c', trim: '#d4343b', win: 'clear', winW: 1.3, winH: 1.3,
    module: 3.6, frame: '#efefec', front: { facing: 255 }, shops: true, shutters: ['#8d9196', '#6f7f8f'], awnings: ['#2f7d50', '#3a6fb0'], parapet: 0.8 }),
  // Two storeys of orange render with barred windows and an outside steel stair to an upper balcony, shops below under
  // a rusty sheet canopy on posts (the barber's sign over the front left out).
  // ref: SV Oct 2024 (5.57242,-0.21617 h86; 5.57270,-0.21620 h127)
  bld('ob@452.9,-4152.6', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#de8b5c', trim: '#d8d2c4', win: 'dark', winW: 1.4, winH: 1.3, module: 3.2,
    frame: '#3a3a3a', bars: '#2e2e2e', front: { facing: 253 }, shops: true, awnings: ['#8a7a66'], awningD: 2.4, parapet: 0.6 }),
  // Danicom House (its name on the top), with the GCB Bank's banking hall: three storeys with rounded fronts in bands of
  // silver aluminium panels and dark ribbon windows, a tall silver parapet, a strip of blue tiles at the south corner,
  // the side and back in cream render with small windows. The curved fronts are drawn straight.
  // ref: SV Oct 2024 (5.57213,-0.21613 h67; 5.57242,-0.21617 h112)
  {
    id: 'ob@463.4,-4172.3', name: 'Danicom House, GCB Bank', floors: 3, groundH: 4.2, floorH: 3.5,
    skin: [
      { sides: { facing: 260, spread: 60 }, skin: { kind: 'ribbon', band: '#a9adb1', finish: 'acp', glassH: 1.6, sill: 0.9, module: 1.6, mullion: '#3e4246', glass: glass('dark'), bandD: 0.15 } },
      { skin: { kind: 'punched', wall: '#ece5d2', finish: 'render', module: 3.4, win: [0.8, 0.9], sill: 1.2, reveal: 0.12, frame: '#3e4246', glass: glass('dark') } },
    ],
    blades: [{ side: { facing: 260 }, at: 0.95, floors: [0, 2], w: 2.5, d: 0.4, colour: '#3d5fa8' }],
    roof: { parapet: 1.8, coping: '#a9adb1' },
  },
  // Two long single-storey buildings of white render running back from the road behind the filling station, their
  // gable ends to the road: the north one under a blue-grey sheet roof, the south one under weathered brown-grey sheets.
  // ref: SV Oct 2024 (5.57198,-0.21616 h251; 5.57189,-0.21614 h251; 5.57143,-0.21603 h317)
  kernel('w501851830', '', 1, '#e9e6dd', '#5f6f82', { roof: 'gable', groundH: 5.0, pitch: 0.3, eaves: 0.5 }),
  kernel('w157016124', '', 1, '#e6e2d8', '#6c6a65', { roof: 'gable', groundH: 5.0, pitch: 0.3, eaves: 0.5 }),
  // The filling station's canopy by the KFC: white columns, a white fascia with a red band.
  // ref: SV Oct 2024 (5.57194,-0.21609 h89; 5.57223,-0.21616 h138)
  {
    id: 'w356781452', floors: 1, groundH: 5.4,
    skin: [{ skin: { kind: 'open', module: 7.4, colW: 0.7, colour: '#e3e2de', fascia: 1.1, fasciaColour: '#ecebe7', stripe: '#cc3b31' } }],
    roof: { parapet: 0 },
  },
  // KFC: a single-storey restaurant glazed on its front, the rest in charcoal panels with a deep charcoal fascia.
  // ref: SV Oct 2024 (5.57185,-0.21607 h63; 5.57213,-0.21613 h109)
  {
    id: 'w356781453', name: 'KFC', floors: 1, groundH: 4.0,
    skin: [
      { sides: { facing: 256 }, skin: { kind: 'curtain', module: 2.0, mullion: '#3b3d40', glass: glass('clear', { lit: 'always' }) } },
      { skin: { kind: 'solid', wall: '#3d4044', finish: 'acp' } },
    ],
    roof: { parapet: 1.4, coping: '#3d4044' },
  },
  // The filling station's canopy across the road: a thin flat white canopy on slender white columns.
  // ref: SV Oct 2024 (5.57171,-0.21609 h286; 5.57143,-0.21603 h317)
  {
    id: 'w607251193', floors: 1, groundH: 5.6,
    skin: [{ skin: { kind: 'open', module: 7.0, colW: 0.45, colour: '#dcdcd8', fascia: 0.8, fasciaColour: '#e9e9e5' } }],
    roof: { parapet: 0 },
  },
  // Four storeys of pale yellow render with green-framed windows, a pale green ground floor of phone shops (the big
  // billboard over the front left out).
  // ref: SV Oct 2024 (5.57166,-0.21602 h102; 5.57131,-0.21593 h42)
  bld('w356781451', '', { floors: 4, groundH: 4.0, floorH: 3.2, wall: '#ddd197', trim: '#d2c68c', win: 'clear', winW: 1.7, winH: 1.3, module: 3.4,
    frame: '#3f6b4f', front: { facing: 256 }, shops: true, base: '#b9d1b6', shutters: ['#9a9da0', '#7b7f84'], parapet: 0.8 }),
  // A single tall storey of cream render under a green sheet gable, its gable end to the road behind the market stalls.
  // ref: SV Oct 2024 (5.57153,-0.21605 h248; 5.57180,-0.21612 h218)
  kernel('w356749404', '', 1, '#ebe6d8', '#4e7a58', { roof: 'gable', groundH: 4.6, pitch: 0.4, eaves: 0.4 }),
  // At the end of the lane beside the yellow block: two storeys of cream render under a hipped grey sheet roof.
  // ref: SV Oct 2024 (5.57148,-0.21597 h72)
  kernel('w382180490', '', 2, '#e2dbc6', '#86857f', { roof: 'hip', pitch: 0.25, eaves: 0.6 }),
  // Two storeys of phone shops with the gable end to the road: the upper storey and gable faced in buff brick-look
  // tiles with one wide window, a gabled grey sheet roof with deep white eaves, awnings over the shops.
  // ref: SV Oct 2024 (5.57127,-0.21600 h276; 5.57127,-0.21600 h270)
  {
    id: 'w356749405', floors: 2, groundH: 4.2, floorH: 3.4,
    skin: [
      { sides: { facing: 80 }, floors: [0, 0], skin: { kind: 'shops', module: 3.4, pier: '#e8e6e0', finish: 'render', shutters: ['#9a9da0', '#5d7fa3'], openH: 3.0 } },
      { sides: { facing: 80 }, skin: { kind: 'punched', wall: '#d4ae88', finish: 'tile', module: 5.0, win: [1.8, 1.0], sill: 1.0, reveal: 0.12, frame: '#e9e8e4', glass: glass('clear') } },
      { skin: { kind: 'punched', wall: '#e8e6e0', finish: 'render', module: 4.8, win: [0.9, 1.1], sill: 0.9, reveal: 0.15, frame: '#5a5d60', glass: glass('dark') } },
    ],
    ground: { canopies: [{ sides: { facing: 80 }, depth: 1.6, h: 3.4, colour: '#8e8a7e', colours: ['#8e8a7e', '#3f5f8f', '#b0a999'], slope: 0.55, finish: 'fabric' }] },
    roof: { parapet: 0 },
    procedural: { roof: 'gable', roofMat: 'sheet', roofColour: '#8f8f8b', wall: '#d4ae88', pitch: 0.35, overhang: 0.9, roofOnly: true },
  },
  // An old two-storey building of stained cream render, small dark windows, a long thin concrete canopy over the shops
  // (a chemist's among them), a hipped grey-brown sheet roof with eaves.
  // ref: SV Oct 2024 (5.57131,-0.21593 h42; 5.57148,-0.21597 h72)
  shophouse('w356780339', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#ddd5c1', trim: '#d0c7b2', win: 'dark', winW: 1.2, winH: 1.3, module: 3.6,
    frame: '#4a4440', pilasters: false, ledges: false, front: { facing: 255 }, canopy: { depth: 1.2, colour: '#cfc8b6' }, roofColour: '#76716a', eaves: 0.8 }),
  // A white block of three storeys under a maroon hipped sheet roof, running back from the road; its narrow end on the
  // road (the next footprint) has shops and a barred balcony behind signboards (left out).
  // ref: SV Oct 2024 (5.57100,-0.21598 h317; 5.57091,-0.21596 h319)
  bld('w382180504', '', { floors: 3, groundH: 3.6, floorH: 3.1, wall: '#e9e8e3', win: 'dark', winW: 1.3, winH: 1.3, module: 3.6, frame: '#5a4636',
    roof: 'hip', roofColour: '#8b3a30', pitch: 0.2, eaves: 0.5 }),
  // ref: SV Oct 2024 (5.57115,-0.21594 h271; 5.57091,-0.21596 h319)
  bld('w356749406', '', { floors: 3, groundH: 3.8, floorH: 3.1, wall: '#e9e8e3', win: 'dark', winW: 1.2, winH: 1.3, module: 3.4, frame: '#5a4636',
    front: 'all', shops: { facing: 78 }, shutters: ['#9a9da0', '#7d8186'], balcony: { sides: { facing: 78 }, floors: [1, 1], depth: 1.0, rail: 'bars', colour: '#3a3a3a' },
    roof: 'hip', roofColour: '#8b3a30', pitch: 0.2, eaves: 0.5 }),
  // Two tall storeys of phone shops under a hipped roof of pale blue-grey sheet with deep eaves: a walkway with steel
  // railings and an outside stair along the first floor on the road and on the alley beside Circle Mall, glazed
  // shopfronts upstairs and down (the signboards left out).
  // ref: SV Oct 2024 (5.57122,-0.21591 h59; 5.57103,-0.21585 h2; 5.57093,-0.21582 h12)
  bld('w356780340', '', { floors: 2, groundH: 4.2, floorH: 3.8, wall: '#ddd6c6', win: 'clear', winW: 2.6, winH: 2.2, sill: 0.3, module: 3.4,
    frame: '#5a5d60', front: { facing: 212, spread: 50 }, shops: { facing: 212, spread: 50 }, shutters: ['#9a9da0', '#7d8186'],
    balcony: { sides: { facing: 212, spread: 50 }, floors: [1, 1], depth: 1.6, rail: 'bars', colour: '#55585b' },
    roof: 'hip', roofColour: '#b3bfc8', pitch: 0.2, eaves: 1.4 }),
  // A church in a two-storey white building (a Gospel Light International Church banner on it): green-tinted windows in
  // brown frames upstairs, one arched, a deep cream concrete band over the ground floor, a plain parapet with a water
  // tank and the stubs of columns for a further floor.
  // ref: SV Oct 2024 (5.57097,-0.21591 h267; 5.57091,-0.21596 h299)
  bld('w157016126', '', { floors: 2, groundH: 3.8, floorH: 3.6, wall: '#ebeae6', trim: '#e3dcc8', win: 'green', winW: 2.4, winH: 1.6, module: 3.6,
    frame: '#6b4c33', front: { facing: 77 }, canopy: { depth: 1.4, colour: '#e3dcc8' }, parapet: 1.3, plant: 1 }),
  // The Circle Mall block, north and south halves.
  // ref: SV Oct 2024 (5.57103,-0.21585 h70; 5.57093,-0.21582 h70; 5.57122,-0.21591 h111; 5.57093,-0.21582 h12)
  mall('ob@506.5,-4291.4', '', 346),
  mall('ob@507.0,-4299.3', 'Circle Mall'),
  // An old block of faded salmon render: shops behind the market stalls, a walkway with steel railings along the first
  // floor, its wall pierced with panels of decorative screen blocks and glass blocks, a set-back top storey under a
  // projecting slab; the north side painted green with big louvred openings (the billboards on top left out).
  // ref: SV Oct 2024 (5.57081,-0.21593 h241; 5.57049,-0.21586 h293; 5.57097,-0.21591 h267)
  withRules(bld('w356766271', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#d6a291', trim: '#c9c2b5', ledges: true, win: 'clear', winW: 2.4, winH: 1.5,
    module: 4.5, frame: '#4d4f50', front: { facing: 78 }, shops: true, shutters: ['#8d9196', '#a0a3a6'],
    balcony: { floors: [1, 1], depth: 1.4, rail: 'bars', colour: '#3f4143', slab: '#c9c2b5' }, parapet: 0.8,
    extra: { tiers: [{ floors: [0, 1] }, { floors: [2, 2], inset: 1.5 }] } }),
  { sides: { facing: 348 }, skin: { kind: 'punched', wall: '#86ad7f', finish: 'render', module: 4.5, win: [2.0, 1.2], sill: 1.2, reveal: 0.15, frame: '#5f6a5c', glass: glass('louvre'), louvres: 6 } }),
  // An old two-storey row of shops at the circle: dirty white render, a balustraded parapet of concrete balusters, wide
  // steel-framed windows between plain piers upstairs, shops below under red and blue awnings.
  // ref: SV Oct 2024 (5.57079,-0.21572 h107; 5.57093,-0.21582 h85)
  bld('ob@493.0,-4342.5', '', { floors: 2, groundH: 4.0, floorH: 3.6, wall: '#dfdbd1', trim: '#d3cec3', pilasters: true, win: 'clear', winW: 3.0, winH: 1.8,
    sill: 0.7, module: 4.2, frame: '#3b3d3f', front: { facing: 256 }, shops: true, shutters: ['#8d9196', '#b5b8bb'], awnings: ['#c75f58', '#3d63a8'], parapet: 0.3,
    extra: { roof: { parapet: 0.3, coping: '#d3cec3', crown: { h: 0.9, inset: 0.05, skin: { kind: 'open', module: 1.2, colW: 0.18, colour: '#d3cec3', fascia: 0.15, fasciaColour: '#d3cec3' } } } } }),
];
