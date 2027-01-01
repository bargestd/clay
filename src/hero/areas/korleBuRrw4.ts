// Guggisberg Avenue west of the Korle Bu Teaching Hospital, through Korle Bu and Mamprobi to the police station, and
// the southern end of Ring Road West by the Korle Lagoon, batch 4 (the route streets). Street View look-only, Aug 2024.
// Written from the batch file. Brands, logos, billboards and shop signs are left out; the wall or panel under them is
// drawn. The hospital's own blocks are in korleBu.ts.
import { bld, glass, kernel } from '../kit';
import type { Glass, HeroSpec, SkinRule } from '../types';

// breeze-block vents: dark holes, no rooms behind
const HOLE: Glass = { tint: '#1e2124', refl: 0.05, rooms: false, lit: 'never' };

/** Rules that win over the helper's own (a front painted differently, a glazed bay). */
const pre = (s: HeroSpec, ...rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });

export const specs: HeroSpec[] = [
  // ---- Guggisberg Avenue, south side, from the hospital west

  // 56 Guggisberg Avenue: three storeys of white render, a continuous balcony with a solid white upstand along the
  // front on each upper floor, louvre and barred glass windows behind them, a tall pinkish-beige parapet with the
  // building's lettering (not legible enough to name); pharmacy, laboratory and shop doors on the ground floor.
  // ref: SV Aug 2024 (5.53579,-0.22836 h192), (5.53586,-0.22807 h231)
  bld('w882028282', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#ecebe6', trim: '#d9bfae', win: 'louvre', winW: 1.4, winH: 1.4, module: 2.8,
    frame: '#e2e2de', front: { facing: 347 }, shops: true, shopModule: 3.0, shutters: ['#2f5f9e', '#cdb79a'],
    balcony: { floors: [1, 2], every: 2, w: 2, depth: 1.2, rail: 'solid', colour: '#ecebe6', slab: '#e2e0da' }, parapet: 1.8 }),
  // The Korle Bu Total fuel station canopy: a flat canopy on grey columns, a pale grey fascia with the brand's red band
  // (the logos left out). ref: SV Aug 2024 (5.53567,-0.22893 h160), (5.53571,-0.22873 h216)
  { id: 'w514757265', name: 'Korle Bu Subtotal', floors: 1, groundH: 5.0,
    skin: [{ skin: { kind: 'open', module: 7.5, colW: 0.45, colour: '#8e9295', fascia: 0.9, fasciaColour: '#e9e9e6', stripe: '#d42a2a' } }],
    roof: { parapet: 0, deck: '#e4e4e1' } },
  // 62 Guggisberg Avenue: a two-storey house of pale grey render with white quoins and bands, dark-framed windows with
  // grilles, under a low hipped roof of pale grey sheet, behind a white wall.
  // ref: SV Aug 2024 (5.53553,-0.22958 h156), (5.53557,-0.22937 h214)
  kernel('w1297354953', '', 2, '#dfdfdb', '#b5ae9e', { roof: 'hip', pitch: 0.2, eaves: 0.6, groundH: 3.4, floorH: 3.2 }),
  // Two storeys of white render under a steep red sheet gable facing the street; a veranda across the upper floor with
  // purple railings, glazed and open medical-supply shops below under a rusty sheet awning.
  // ref: SV Aug 2024 (5.53522,-0.23100 h156), (5.53518,-0.23119 h107)
  bld('w1297382958', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#ebe8e2', win: 'clear', frame: '#ececea', winW: 1.4, winH: 1.5, module: 3.0,
    front: { facing: 353 }, shops: true, shopsGlazed: 0.4, awnings: ['#94653f'],
    balcony: { floors: [1, 1], every: 3, w: 3, depth: 1.5, rail: 'bars', colour: '#6b3f8e', slab: '#e6e2dc' },
    roof: 'gable', roofColour: '#a8584a', pitch: 0.45, eaves: 0.5 }),
  // Set back behind a grey gate: two storeys of blue-grey render with a red band, an outside stair with white rails,
  // under a grey hipped sheet roof. ref: SV Aug 2024 (5.53516,-0.23129 h162)
  kernel('w1010503618', '', 2, '#8d949b', '#6f706c', { roof: 'hip', pitch: 0.22, eaves: 0.6 }),
  // The back of the pale green block at the corner of Okomfo Akuyea Street (its three-storey street front, balconies and
  // shops are w1010503608, korleBuRrw5.ts; this spec first drew the front here too): a plain two-storey wing in the same
  // green render along the side street, timber-framed windows, a hipped roof of green sheet.
  // ref: SV Aug 2024 (5.53509,-0.23160 h151), (5.53513,-0.23140 h212)
  bld('w1010503609', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#a9c3a3', trim: '#99b694', win: 'clear', frame: '#6b5a45', winW: 1.4, winH: 1.4,
    module: 3.4, roof: 'hip', roofColour: '#62806c', pitch: 0.2, eaves: 0.8 }),
  // Tithe House (its name on a plaque at the top), with the FirstBank Ghana branch on the ground floor: three storeys of
  // white render, the two upper floors of the front glazed in a grid of pale glass, a tall white parapet carrying the
  // tenants' signs; the bank's grey cladding frame round its door (its blue and yellow brand trim left out); small
  // windows down the long east side. The telecom mast rising behind it is not part of it.
  // ref: SV Aug 2024 (5.53504,-0.23188 h156), (5.53509,-0.23160 h204)
  { id: 'ob@-1299.2,-8322.6', name: 'Tithe House, FirstBank Ghana', floors: 3, groundH: 4.2, floorH: 3.3,
    skin: [
      { sides: { facing: 349 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#3d4248', mullionW: 0.1, glass: glass('clear', { lit: 'always' }) } },
      { sides: { facing: 349 }, skin: { kind: 'curtain', module: 1.25, mullion: '#d6d9da', mullionW: 0.07, transom: 1.65, glass: { tint: '#b3c3c7', refl: 0.3 } } },
      { skin: { kind: 'punched', wall: '#ecebe6', finish: 'render', module: 3.2, win: [1.3, 1.3], sill: 0.9, reveal: 0.12, frame: '#cfd0cc', glass: glass('clear') } },
    ],
    parts: [{ anchor: { side: { facing: 349 }, at: 0.3, w: 6.5, d: 1.0, out: 0.7 }, floors: [0, 0],
      skin: [{ skin: { kind: 'solid', wall: '#7a7e83', finish: 'acp', panel: [1.2, 0.6], joint: '#5d6166' } }],
      roof: { parapet: 0.6, coping: '#7a7e83' } }],
    roof: { parapet: 1.6, coping: '#ecebe6' } },
  // West of the bank on the pavement: a row of derelict one-storey lock-ups, dirty white walls and timber doors under a
  // rusty lean-to sheet roof. ref: SV Aug 2024 (5.53504,-0.23188 h158), (5.53507,-0.23170 h214)
  kernel('w1010503610', '', 1, '#d8d2c4', '#8a6b50', { roof: 'skillion', pitch: 0.08, groundH: 3.2, eaves: 0.6 }),
  // 101 Guggisberg Avenue: a narrow three-storey block end-on to the street; its street end is painted red, with a
  // balcony on black steel bars on each upper floor between grey concrete columns, the long sides white render with
  // small windows, under a deep-eaved hipped roof of green sheet.
  // ref: SV Aug 2024 (5.53497,-0.23199 h178), (5.53507,-0.23170 h221)
  pre(bld('w1010500544', '', { floors: 3, groundH: 3.4, floorH: 3.2, wall: '#ecebe6', win: 'dark', frame: '#3a3a3a', winW: 1.2, winH: 1.4, module: 3.2,
    front: { facing: 348 }, balcony: { floors: [1, 2], every: 3, w: 3, depth: 1.6, rail: 'bars', colour: '#1f1f1f', slab: '#5d5f60' },
    roof: 'hip', roofColour: '#6e8b6e', pitch: 0.2, eaves: 1.0 }),
  { sides: { facing: 348 }, floors: [1, 2], skin: { kind: 'punched', wall: '#b8432f', finish: 'render', module: 3.2, win: [1.2, 1.4], sill: 0.9, reveal: 0.15,
    frame: '#e6d9b0', glass: glass('dark') } }),
  // A bank branch (its brand sign left out): three storeys of white square tiles, a tall middle bay of blue glass with
  // the banking hall's glazing below it, two pairs of white columns rising the full height in front of it, blue-glazed
  // windows down the sides, under a hipped roof of red tiles.
  // ref: SV Aug 2024 (5.53488,-0.23240 h154), (5.53493,-0.23219 h207)
  { id: 'ob@-1366.7,-8332.5', floors: 3, groundH: 4.2, floorH: 3.4,
    skin: [
      { sides: { facing: 350 }, skin: { kind: 'solid', wall: '#efefeb', finish: 'tile' } },
      { skin: { kind: 'punched', wall: '#efefeb', finish: 'tile', module: 3.4, win: [1.6, 1.4], sill: 0.9, reveal: 0.12, frame: '#2b4f8c', glass: glass('blue') } },
    ],
    parts: [{ anchor: { side: { facing: 350 }, at: 0.5, w: 6.0, d: 1.0, out: 0.3 }, floors: [0, 2],
      skin: [
        { floors: [0, 0], skin: { kind: 'curtain', module: 1.5, mullion: '#2c3440', glass: glass('dark', { lit: 'always' }) } },
        { skin: { kind: 'curtain', module: 1.5, mullion: '#2c3440', glass: glass('blue') } },
      ],
      roof: { parapet: 1.0, coping: '#efefeb' } }],
    // the columns in two pairs, one each side of the glass
    ground: { arcade: [
      { sides: { facing: 350 }, at: 0.26, w: 1.3, floors: 3, module: 1.2, depth: 2.2, colW: 0.7, colour: '#f4f3ef' },
      { sides: { facing: 350 }, at: 0.74, w: 1.3, floors: 3, module: 1.2, depth: 2.2, colW: 0.7, colour: '#f4f3ef' },
    ] },
    roof: { parapet: 0, hip: { pitch: 0.35, overhang: 0.6, colour: '#a2483b', finish: 'tile' } } },

  // ---- Guggisberg Avenue, north side, Korle Bu to Mamprobi

  // The fire station: three storeys of white render picked out in red (red bands at the floors, red piers between the
  // bays, a red coping), rows of dark windows in white frames, a flat roof; behind a white wall with the station's
  // gatehouse and an unfinished concrete frame beside it. ref: SV Aug 2024 (5.53484,-0.23259 h335), (5.53491,-0.23229 h306)
  bld('w683348609', '', { floors: 3, groundH: 3.6, floorH: 3.3, wall: '#efede7', trim: '#b33a30', win: 'dark', frame: '#e8e8e4', winW: 2.2, winH: 1.4,
    module: 3.7, front: { facing: 169 }, ledges: true, pilasters: true, parapet: 0.9 }),
  // The Electricity Company's Korle Bu district office: two storeys of cream render, rows of dark louvred windows, a
  // recessed entrance between slim piers, under a big hipped roof of green sheet.
  // ref: SV Aug 2024 (5.53472,-0.23316 h332), (5.53466,-0.23345 h8)
  bld('w298258039', 'ECG Korle Bu District Office', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#eedfb9', win: 'louvre', frame: '#4a4a48', winW: 1.4,
    winH: 1.4, module: 3.2, front: { facing: 170 }, roof: 'hip', roofColour: '#6f9a7c', pitch: 0.25, eaves: 0.9 }),
  // Behind the office's gate to the west: a one-storey cream building under a hipped roof of sandy sheet.
  // ref: SV Aug 2024 (5.53466,-0.23345 h342), (5.53472,-0.23316 h305)
  kernel('w298258040', '', 1, '#eedfb9', '#c8a876', { roof: 'hip', pitch: 0.3, groundH: 3.6, eaves: 0.6 }),

  // ---- Guggisberg Avenue, south side, Korle Bu to Mamprobi

  // A small one-storey shop of cream render under a grey lean-to sheet roof, beside the timber roof deck of a chop bar.
  // ref: SV Aug 2024 (5.53470,-0.23325 h156), (5.53466,-0.23345 h102)
  kernel('ob@-1457.6,-8339.0', '', 1, '#e3d7bf', '#b2aea4', { roof: 'skillion', pitch: 0.08, groundH: 3.0, eaves: 0.8 }),
  // 93 Guggisberg Avenue: three storeys of weathered grey-beige render, a balcony with orange-yellow steel railings on
  // each upper floor (the top floor a veranda between columns), barred windows, a deep-eaved hipped roof of grey sheet;
  // a hair salon behind white grilles and a lock-up below. ref: SV Aug 2024 (5.53456,-0.23390 h141), (5.53464,-0.23355 h217)
  bld('w1297368402', '', { floors: 3, groundH: 4.0, floorH: 3.2, wall: '#bdb19c', trim: '#cfc6b4', win: 'dark', bars: '#e9e7e2', winW: 1.6, winH: 1.5,
    module: 3.2, front: { facing: 348 }, shops: true, shopsGlazed: 0.3, shutters: ['#e6e4de'],
    roof: 'hip', roofColour: '#7b766d', pitch: 0.22, eaves: 0.9,
    // orange-yellow rails on the first floor, white on the top floor
    extra: { balconies: [
      { sides: { facing: 348 }, floors: [1, 1], every: 2, w: 2, depth: 1.4, slab: '#bfb5a2', rail: 'bars', railColour: '#d39c3c' },
      { sides: { facing: 348 }, floors: [2, 2], every: 2, w: 2, depth: 1.4, slab: '#bfb5a2', rail: 'bars', railColour: '#e8e6e0' },
    ] } }),
  // Two storeys of yellow render with a red-brown west end: a balcony along the whole front walled in crazy-paving
  // stone, a low-pitched sheet roof with deep eaves; lock-ups, a boutique under a green awning and blue kiosks below.
  // ref: SV Aug 2024 (5.53444,-0.23446 h136), (5.53450,-0.23419 h204)
  bld('w1297368400', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#d8b65f', trim: '#b39a7e', win: 'dark', winW: 1.4, winH: 1.3, module: 3.2,
    front: { facing: 348 }, shops: true, shopsClosed: 0.5, awnings: ['#2e5fa8', '#3c7d5c'],
    balcony: { floors: [1, 1], every: 2, w: 2, depth: 1.6, rail: 'solid', colour: '#b49b80', slab: '#b49b80' },
    roof: 'hip', roofColour: '#857b6e', pitch: 0.15, eaves: 0.9 }),
  // 124 Guggisberg Avenue: two storeys of cream render, wide aluminium-framed windows, a hipped roof of rusty sheet with
  // deep eaves; shops below (a forex bureau, medical supplies) behind a white panel fascia.
  // ref: SV Aug 2024 (5.53436,-0.23475 h181)
  bld('w1297368407', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#e9dec5', win: 'clear', frame: '#b9bab6', winW: 1.8, winH: 1.2, module: 3.4,
    front: { facing: 346 }, shops: true, shopsClosed: 0.3, roof: 'hip', roofColour: '#8b5a3d', pitch: 0.2, eaves: 1.0 }),

  // ---- Mamprobi, north side

  // A vendor's shed on the pavement in front of the church hall: timber lattice and plank walls, partly open, under a
  // lean-to sheet roof. ref: SV Aug 2024 (5.53422,-0.23544 h335), (5.53428,-0.23518 h281)
  { id: 'ob@-1720.1,-8369.4', floors: 1, groundH: 2.8,
    skin: [{ skin: { kind: 'open', module: 3.4, colW: 0.15, colour: '#7a5c40', fascia: 0.7, fasciaColour: '#9b7f5f' } }],
    roof: { parapet: 0, deck: '#a39a7c' } },
  // A Presbyterian church hall: a long two-storey building of tan facing brick, tall windows in rows, a gallery with a
  // steel railing along the upper floor, under a big gabled roof of lichen-green sheet with deep white-edged eaves.
  // ref: SV Aug 2024 (5.53412,-0.23593 h356), (5.53420,-0.23554 h317)
  bld('w1297368396', '', { floors: 2, groundH: 4.2, floorH: 4.0, wall: '#c9a37b', finish: 'brick', trim: '#d8c7ad', win: 'dark', frame: '#4a3a2e',
    winW: 2.0, winH: 1.6, module: 3.2, front: { facing: 168 },
    balcony: { floors: [1, 1], every: 3, w: 3, depth: 1.6, rail: 'bars', colour: '#a9a395', slab: '#cdbfa8' },
    roof: 'gable', roofColour: '#a7b26c', pitch: 0.3, eaves: 0.9 }),

  // ---- Mamprobi, south side

  // An office of two tall storeys (its company sign left out): the upper floor of the front a grid of green-tinted glass
  // in a royal-blue frame, standing out over white columns and the glazed ground floor; the rest of the walls white
  // square tiles with blue-framed windows. ref: SV Aug 2024 (5.53412,-0.23593 h156), (5.53418,-0.23564 h195)
  { id: 'w1297415005', floors: 2, groundH: 4.2, floorH: 4.0,
    skin: [
      { sides: { facing: 351 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#2f6cb8', mullionW: 0.1, glass: glass('clear', { lit: 'always' }) } },
      { skin: { kind: 'punched', wall: '#e8eaec', finish: 'tile', module: 4.5, win: [2.4, 1.3], sill: 1.0, reveal: 0.12, frame: '#2f6cb8', glass: glass('blue') } },
    ],
    parts: [{ anchor: { side: { facing: 351 }, at: 0.36, w: 18, d: 1.0, out: 1.8 }, floors: [1, 1],
      skin: [{ skin: { kind: 'curtain', module: 1.3, mullion: '#2f6cb8', mullionW: 0.08, glass: { tint: '#4d7d84', refl: 0.5 } } }],
      roof: { parapet: 0.8, coping: '#2f6cb8' } }],
    ground: { arcade: [{ sides: { facing: 351 }, at: 0.36, w: 18, floors: 1, module: 3.6, depth: 1.6, colW: 0.4, colour: '#f2f2f0' }] },
    roof: { parapet: 0.8, coping: '#2f6cb8' } },

  // ---- Mamprobi, north side, at Eduardo Road

  // Two storeys of pink render with white window surrounds, a balcony with dark ornamental railings, a hipped roof of
  // dark grey sheet with a little gablet; shops under green and red awnings below.
  // ref: SV Aug 2024 (5.53397,-0.23672 h9), (5.53404,-0.23641 h289)
  bld('w1297391432', '', { floors: 2, groundH: 4.0, floorH: 3.3, wall: '#e3a9bb', trim: '#f1ede6', surrounds: true, win: 'clear', frame: '#8a6b4a',
    winW: 1.0, winH: 1.4, module: 3.0, front: { facing: 166 }, shops: true, awnings: ['#2f7b58', '#c8362f'],
    balcony: { floors: [1, 1], every: 2, w: 2, depth: 1.2, rail: 'lattice', colour: '#3b3431', slab: '#e8dcd4' },
    roof: 'hip', roofColour: '#5e5d5a', pitch: 0.25, eaves: 0.8 }),

  // ---- Mamprobi, south side, at Eduardo Road

  // Mamprobi Post Office (a Fidelity Bank branch in its east end): one tall storey under a row of ten concrete barrel
  // vaults running back from the street, their ends overhanging a deep porch on pink columns; white walls with a band of
  // louvres high up and maroon panels below. ref: SV Aug 2024 (5.53389,-0.23709 h206), (5.53397,-0.23672 h234)
  bld('w514562927', 'Mamprobi Post Office', { floors: 1, groundH: 4.8, wall: '#eceae4', trim: '#e3a0a6', win: 'louvre', winW: 1.6, winH: 1.0,
    sill: 2.6, module: 2.2, front: { facing: 346 }, shops: true, shopModule: 4.47, shutters: ['#a5262c'], shopsClosed: 0.7, shopsGlazed: 0.15,
    arcade: { depth: 2.4, module: 4.47, colour: '#e3a0a6' }, vault: { rise: 1.6, colour: '#8d8073', finish: 'tile', n: 10, overhang: 2.4 } }),
  // Behind the shed row on the corner: a one-storey workshop painted green, open to the street under a grey lean-to
  // sheet roof, a water tank on top. ref: SV Aug 2024 (5.53374,-0.23776 h16), (5.53368,-0.23807 h62)
  kernel('ob@-1966.4,-8423.4', '', 1, '#2f6e47', '#8e8b84', { roof: 'skillion', pitch: 0.06, groundH: 3.2, eaves: 0.9 }),
  // Behind a breeze-block wall: a one-storey house of salmon render under an old hipped roof of grey sheet.
  // ref: SV Aug 2024 (5.53370,-0.23799 h5)
  kernel('ob@-1988.9,-8416.8', '', 1, '#d6b1a0', '#78756e', { roof: 'hip', pitch: 0.22, groundH: 3.3, eaves: 0.6 }),
  // ob@-2000.6,-8417.5 (10 x 5 m, behind the church gate west of the house) is not seen: left to the shell.

  // The Mamprobi Shell station canopy: a long flat canopy on white columns, a yellow fascia with a red stripe (the
  // brand's paint, the logos left out). ref: SV Aug 2024 (5.53374,-0.23768 h186), (5.53370,-0.23799 h124)
  { id: 'ob@-1965.0,-8457.9', name: 'Mamprobi Snail', floors: 1, groundH: 5.6,
    skin: [{ skin: { kind: 'open', module: 7.5, colW: 0.5, colour: '#efefec', fascia: 1.0, fasciaColour: '#f3c316', stripe: '#d62b1f' } }],
    roof: { parapet: 0, deck: '#ecebe8' } },
  // A long school block behind a cream wall: two storeys of ochre render, a gallery along the upper floor with a
  // white breeze-block balustrade over a colonnade, dark windows, a flat roof slab overhanging all round, a stair head.
  // ref: SV Aug 2024 (5.53364,-0.23852 h136), (5.53366,-0.23816 h216)
  bld('ob@-2031.1,-8474.0', '', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#d7b46a', trim: '#ebe5d6', win: 'dark', frame: '#3b3a38', winW: 1.6, winH: 1.5,
    module: 3.4, front: { facing: 4 }, balcony: { floors: [1, 1], every: 3, w: 3, depth: 2.0, rail: 'lattice', colour: '#e9e4d8', slab: '#d2b06a' },
    arcade: { depth: 2.0, module: 3.4, colour: '#d7b46a' },
    extra: { roof: { parapet: 0.4, coping: '#ebe5d6', canopy: { overhang: 2.3, t: 0.3, colour: '#e3d9c0', h: 0 }, plant: [{ w: 3.2, d: 3.0, h: 2.8, at: [-18, 0], colour: '#a9a59c' }] } } }),
  // ob@-2046.7,-8496.3 (19 x 11 m, behind the ochre block) is hidden by it in both views: left to the shell.

  // The school's gatehouse by the road: one storey of cream render under a rusty red sheet gable.
  // ref: SV Aug 2024 (5.53370,-0.23887 h210), (5.53364,-0.23860 h259)
  kernel('ob@-2098.7,-8455.5', '', 1, '#ecdca8', '#8e4b33', { roof: 'gable', pitch: 0.35, groundH: 3.4, eaves: 0.6 }),
  // EP Church School: a long block of four storeys in bare grey concrete, its end on the road walled in breeze-block
  // vent panels with a stair tower rising above the roof, galleries with white balusters down its east side.
  // ref: SV Aug 2024 (5.53370,-0.23887 h201), (5.53363,-0.23844 h236)
  pre(bld('w679321947', 'EP Church School', { floors: 4, groundH: 3.4, floorH: 3.2, wall: '#a8a49b', finish: 'concrete', win: 'dark', winW: 1.6, winH: 1.2,
    module: 3.2, front: { facing: 102 }, balcony: { sides: { facing: 102 }, floors: [1, 3], every: 3, w: 3, depth: 1.8, rail: 'bars', colour: '#e8e6e0', slab: '#a8a49b' },
    parapet: 0.6, plant: 1 }),
  { sides: { facing: 12 }, skin: { kind: 'punched', wall: '#a8a49b', finish: 'concrete', module: 3.2, win: [2.4, 0.9], sill: 1.2, reveal: 0.1, frame: '#8f8b83', glass: HOLE } }),
  // Mamprobi Police Station: one storey of white render with a blue base, under a grey hipped sheet roof, across a dirt
  // yard under trees from the road. ref: SV Aug 2024 (5.53391,-0.23961 h203), (5.53384,-0.23936 h235)
  kernel('ob@-2192.7,-8457.9', 'Mamprobi Police Station', 1, '#eeeeea', '#7c7e7f', { roof: 'hip', pitch: 0.25, groundH: 3.4, eaves: 0.7 }),

  // ---- Ring Road West, west side, at the Korle Lagoon: a school compound behind a yellow and blue wall

  // A long one-storey classroom block of yellow render with breeze-block vents, under a low dark grey sheet roof with a
  // blue fascia. ref: SV Aug 2024 (5.53455,-0.22151 h295), (5.53382,-0.22163 h345)
  kernel('w1297385570', '', 1, '#e6c56c', '#5f6568', { roof: 'hip', pitch: 0.15, groundH: 3.8, eaves: 0.7 }),
  // Four storeys of stained cream render (OSM's four levels; the wall hides the ground floor), rows of dark louvred
  // windows, gabled roofs of blue sheet. ref: SV Aug 2024 (5.53370,-0.22165 h261), (5.53323,-0.22173 h308)
  bld('w769801768', '', { floors: 4, groundH: 3.3, floorH: 3.0, wall: '#d6c697', win: 'louvre', frame: '#3c3c3a', winW: 1.8, winH: 1.2, module: 3.4,
    roof: 'gable', roofColour: '#3f66a6', pitch: 0.25, eaves: 0.7 }),
  // Three storeys of cream render, big louvred windows in white frames in a steady row, gabled roofs of grey sheet.
  // ref: SV Aug 2024 (5.53346,-0.22169 h260), (5.53301,-0.22177 h323)
  bld('w1297375379', '', { floors: 3, groundH: 3.4, floorH: 3.2, wall: '#e4d29c', win: 'louvre', frame: '#f0eee8', winW: 2.0, winH: 1.3, module: 3.8,
    roof: 'gable', roofColour: '#8e8a7f', pitch: 0.22, eaves: 0.7 }),
];
