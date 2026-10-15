// Kwame Nkrumah Avenue from Kwame Nkrumah Circle south through Adabraka to Kantamanto, the low frontage (buildings under
// 7 m within 12 m of the avenue: kiosks, lock-ups, sheds, one- and two-storey shops and shophouses), batch low1 (the
// route streets). Street View look-only, Sept and Oct 2024. Written from the batch file. Brands, signs, billboards and
// painted adverts are left out; the walls under them are drawn.
import { bld, glass, kernel, ribbons, shed, shophouse, skip } from '../kit';
import type { Hex, HeroSpec, Side, SkinRule } from '../types';

// Rules put ahead of the kit's own (the first rule that matches wins).
const lead = (s: HeroSpec, ...rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });
// Shops along an upper gallery.
const gallery = (sides: Side, floors: [number, number], pier: Hex, shutters: Hex[], module: number): SkinRule =>
  ({ sides, floors, skin: { kind: 'shops', module, pier, shutters, openH: 2.5, glazed: 0.1 } });

// A row of lock-up shops: one storey of roller shutters (mostly down) on the street sides, blank walls elsewhere, a low
// lean-to sheet roof with a deep overhang.
const lockups = (id: string, sides: Side, wall: Hex, shutters: Hex[], roofColour: Hex, o: { h?: number; eaves?: number; awnings?: Hex[] } = {}): HeroSpec => {
  const s = bld(id, '', {
    floors: 1, groundH: o.h ?? 3.0, wall, front: sides, shops: sides, shopModule: 2.8, shutters, shopsClosed: 0.85, shopsGlazed: 0,
    awnings: o.awnings, awningD: 1.2, roof: 'skillion', roofColour, pitch: 0.08, eaves: o.eaves ?? 0.8,
  });
  return { ...s, skin: [...s.skin.filter((r) => r.skin.kind === 'shops'), { skin: { kind: 'solid', wall, finish: 'render' } }] };
};

export const specs: HeroSpec[] = [
  // At the taxi rank on the Circle's south-west side: a row of stalls under one long low roof of blue-painted sheet on
  // green posts, a small cream kiosk walled in boards at its end. ref: SV Oct 2024 (5.56913,-0.21472 h166), Sept 2024
  // (5.56908,-0.21495 h110)
  kernel('ob@591.0,-4535.8', '', 1, '#d8d2c0', '#4b7096', { roof: 'skillion', groundH: 2.9, pitch: 0.08, eaves: 0.7 }),
  // w888012144, the kiosk at the kerb by the Absa branch: the near pano stands on the flyover ramp above it and the far
  // one looks along the ramp; it is not made out in either. Left to the shell.

  // On the open lot west of the avenue: a fruit seller's cart under a pink canopy and umbrellas, no building.
  // ref: SV Oct 2024 (5.56798,-0.21509 h248; 5.56820,-0.21521 h186)
  skip('ob@525.5,-4654.1', 'a fruit cart under a pink canopy on the open lot, not a building'),
  // 14 Kwame Nkrumah Avenue: lock-up shops at the corner, steel grilles and a grey roller shutter, a dark rusty lean-to
  // roof. ref: SV Sept 2024 (5.56638,-0.21474 h242; 5.56607,-0.21466 h321)
  lockups('w376647932', { facing: 77 }, '#a8a49b', ['#b8bbbc', '#8e9396'], '#5f5047', { h: 3.2 }),
  // A small old house behind a pink-white compound wall with a breeze-block top: a rusty hipped sheet roof.
  // ref: SV Sept 2024 (5.56488,-0.21434 h86; 5.56463,-0.21427 h10)
  kernel('w457033975', '', 1, '#ddd0c6', '#8b5b3f', { roof: 'hip', groundH: 3.0, pitch: 0.3 }),
  // The green corner shop at the side street: one storey painted green, big grilled windows in white surrounds, a rusty
  // red hipped sheet roof. ref: SV Sept 2024 (5.56448,-0.21421 h68; 5.56420,-0.21414 h13)
  kernel('w457039049', '', 1, '#4f8a50', '#a2603f', { roof: 'hip', groundH: 3.4, pitch: 0.25 }),
  // 33 Kwame Nkrumah Avenue: a row of one-storey shops along the avenue (a maroon shop with an arched door, teal and grey
  // shutters) under low sheet roofs, and set back behind them the upper storey of a cream house under a grey hipped
  // roof. ref: SV Sept 2024 (5.56429,-0.21416 h254; 5.56402,-0.21411 h305)
  bld('w457046313', '', {
    floors: 1, groundH: 3.4, wall: '#a8a2a7', win: 'clear', winW: 1.6, winH: 1.3, module: 3.4,
    front: { facing: 74, spread: 30 }, shops: { facing: 74, spread: 30 }, shopModule: 3.6, shutters: ['#3f8f80', '#9aa39c', '#8d8f93'], shopsGlazed: 0,
    roof: 'hip', roofColour: '#7d6b5f', pitch: 0.12, eaves: 0.6,
    // the house's upper storey: 12.5 m along the avenue, 10 m deep, its front about 4.5 m behind the shops
    extra: { parts: [{ rect: [-3.4, -1.2, 10, 12.5], floors: [1, 1],
      skin: [{ skin: { kind: 'punched', wall: '#e4dab6', finish: 'render', module: 3.2, win: [1.3, 1.3], sill: 0.9, frame: '#5a4a3a', glass: glass('dark') } }],
      roof: { hip: { pitch: 0.3, overhang: 0.6, colour: '#9c9e9a', finish: 'metal' } } }] },
  }),
  // The corner of Momotse Street: two storeys of cream render on an L plan, dark-framed casements, a green sheet canopy
  // over the side wing's ground floor, a hipped roof of dark grey-brown tiles. ref: SV Sept 2024 (5.56429,-0.21416 h95;
  // 5.56402,-0.21411 h25)
  kernel('w457039047', '', 2, '#e6dbb1', '#6c635a', { roof: 'hip', roofMat: 'tile', pitch: 0.4, groundH: 3.4, floorH: 3.1 }),
  // Behind a grey compound wall: a beige one-storey hall with its gable to the avenue, half hidden by a mango tree.
  // ref: SV Sept 2024 (5.56420,-0.21414 h244; 5.56393,-0.21408 h306)
  kernel('w356993669', '', 1, '#d9c9a4', '#7f766a', { roof: 'gable', groundH: 3.8, pitch: 0.3 }),
  // 123 Kwame Nkrumah Avenue: a narrow old house end-on to the avenue behind a painted wall, dirty white, a rusty hipped
  // sheet roof. ref: SV Sept 2024 (5.56324,-0.21389 h69; 5.56296,-0.21380 h18)
  kernel('w884930312', '', 1, '#ddd8cc', '#8b5a3e', { roof: 'hip', groundH: 3.2, pitch: 0.3 }),
  // A cream one-storey shop with its gable end to the avenue, big shop windows, a red-brown sheet roof.
  // ref: SV Sept 2024 (5.56286,-0.21377 h83; 5.56251,-0.21368 h16)
  kernel('w884930322', '', 1, '#e3d5bd', '#9a3f35', { roof: 'gable', groundH: 3.2, pitch: 0.35 }),
  // 38 Kwame Nkrumah Avenue: a small white bungalow behind a blue wall with an ochre breeze-block top, a grey-brown gable
  // sheet roof. ref: SV Sept 2024 (5.56268,-0.21372 h238; 5.56241,-0.21365 h311)
  kernel('ob@679.1,-5247.1', '', 1, '#e6e2d8', '#8f8574', { roof: 'gable', groundH: 3.0, pitch: 0.3 }),
  // At the corner of Chartfield Street: an old cream bungalow set back from the avenue, a high rusty hipped sheet roof
  // with a louvred gablet at the ridge (the gablet not drawn), a food kiosk under a red awning in front.
  // ref: SV Sept 2024 (5.56130,-0.21335 h55; 5.56111,-0.21328 h13)
  kernel('w879763910', '', 1, '#e0d3b4', '#8e5a3f', { roof: 'hip', groundH: 3.6, pitch: 0.35, eaves: 0.7 }),
  // 61 Kwame Nkrumah Avenue: a white rendered kiosk with a flat roof, a barred shop window to the avenue.
  // ref: SV Sept 2024 (5.55848,-0.21254 h245; 5.55874,-0.21261 h184)
  kernel('ob@813.3,-5707.1', '', 1, '#e8e6e0', '#a9a7a2', { roof: 'flat', groundH: 3.0 }),
  // Roxy bus stop (its name on the sign): a long open shelter, thin steel posts and a flat red sheet roof over benches
  // (the advert panels left out). ref: SV Sept 2024 (5.55759,-0.21230 h274; 5.55732,-0.21222 h323)
  {
    id: 'w890328244', name: 'Roxy bus stop', floors: 1, groundH: 3.0,
    skin: [{ skin: { kind: 'open', module: 3.4, colW: 0.12, colour: '#5f625f', fascia: 0.35, fasciaColour: '#b5504b' } }],
    roof: { parapet: 0 },
  },
  // Behind Roxy bus stop: a long old two-storey block of yellowed cream render (OSM calls it a hut, and the kernel drew a
  // pale blue metal shed), a stepped parapet, few small louvred windows upstairs, shop doors behind the shelter.
  // ref: SV Sept 2024 (5.55759,-0.21230 h215)
  bld('w776795996', '', {
    floors: 2, groundH: 3.6, floorH: 3.2, wall: '#d8c8a2', trim: '#cbb98f', win: 'louvre', winW: 1.6, winH: 1.1, module: 4.4,
    frame: '#5c5a52', front: { facing: 74 }, shops: { facing: 74 }, shopModule: 3.4, shopsClosed: 0.6, shopsGlazed: 0, parapet: 0.9,
  }),
  // The front block of the old cinema hall south of Roxy bus stop (OSM has it and the hall as roof parts, which the
  // kernel drew as roofs floating on nothing): two storeys of white render framed in green, the upper floor one band
  // of windows (film posters in them, left out), glazed shops under a grey sheet canopy, satellite dishes on the flat
  // roof (not drawn). ref: SV Sept 2024 (5.55725,-0.21220 h265; 5.55696,-0.21212 h330), satellite
  bld('p776795995', '', {
    floors: 2, groundH: 3.6, floorH: 3.0, wall: '#eef0ec', trim: '#3b9a52', pilasters: true, ledges: true, win: 'dark', winW: 1.5,
    winH: 1.4, module: 1.7, front: { facing: 74 }, shops: { facing: 74 }, shopModule: 3.2, shopsClosed: 0, shopsGlazed: 0.8,
    canopy: { depth: 1.4, colour: '#b4b8b6' }, parapet: 0.4,
  }),
  // The hall behind it: a brown gabled sheet roof over a long hall, its walls hidden from the avenue (cream render
  // and high louvred windows assumed). ref: satellite
  bld('p776795994', '', {
    floors: 1, groundH: 6.2, wall: '#e3dccb', win: 'louvre', winW: 1.2, winH: 0.9, sill: 4.4, module: 6.0, roof: 'gable',
    roofColour: '#8b7158', pitch: 0.18, eaves: 0.5,
  }),
  // 47 Kwame Nkrumah Avenue: two storeys of white render between green pilasters, louvred windows in pairs, shops with
  // arched windows along the avenue, a hipped roof of beige-brown sheet. ref: SV Sept 2024 (5.55695,-0.21212 h276;
  // 5.55676,-0.21207 h313)
  bld('w776795989', '', {
    floors: 2, groundH: 3.8, floorH: 3.4, wall: '#ebe9e3', trim: '#3f7a4d', pilasters: true, win: 'louvre', winW: 1.3, winH: 1.4, module: 5.0, perModule: 2,
    shops: { facing: 74 }, shopModule: 3.6, shutters: ['#3f7a4d', '#9a9c9c'], roof: 'hip', roofColour: '#9c8b70', pitch: 0.25, eaves: 0.8,
  }),
  // The two-storey south part of the Absa Avenue Central block: weathered grey concrete, a tall blank ground floor (a
  // church's entrance porch on it), one floor of barred strip windows behind a projecting slab.
  // ref: SV Sept 2024 (5.55558,-0.21171 h55; 5.55529,-0.21163 h11)
  lead(ribbons('p772867062', '', { floors: 2, band: '#bdbcb4', finish: 'concrete', glass: 'clear', glassH: 1.5, groundH: 4.2, floorH: 3.4, bandD: 0.9 }),
    { floors: [0, 0], skin: { kind: 'solid', wall: '#b3b1a9', finish: 'concrete' } }),
  // Akosombo Textiles Ltd (its name in raised letters on the fascia): a tall single storey of grey-green concrete with a
  // cut corner and a grilled corner door, big barred windows (posters over them left out), a deep projecting sea-green
  // fascia. ref: SV Oct 2024 (5.55357,-0.21110 h83; 5.55325,-0.21102 h24)
  bld('p773055349', 'Akosombo Textiles Ltd', {
    floors: 1, groundH: 4.2, wall: '#a9b3ad', trim: '#7d9d93', win: 'clear', winW: 2.8, winH: 1.4, sill: 1.2, module: 3.8, bars: '#8f9496',
    front: { facing: 290, spread: 60 },
    extra: { roof: { parapet: 1.2, coping: '#7d9d93', canopy: { overhang: 1.0, t: 1.1, h: 0.05, colour: '#7d9d93' } } },
  }),
  // The ATL block behind it on the avenue: big grilled shopfronts between square concrete piers, the upper floor a
  // concrete screen of square openings in panels of white and sea-green, a sea-green fascia with rounded ends.
  // ref: SV Oct 2024 (5.55348,-0.21108 h120; 5.55311,-0.21099 h37)
  {
    id: 'p773055350', floors: 2, groundH: 4.2, floorH: 3.8,
    skin: [
      { sides: { facing: 256 }, floors: [0, 0], skin: { kind: 'shops', module: 3.8, pier: '#a9b0ab', finish: 'concrete', shutters: ['#4f5557', '#666c6e'], openH: 3.2, closed: 0.7, glazed: 0 } },
      { floors: [0, 0], skin: { kind: 'solid', wall: '#a9b0ab', finish: 'concrete' } },
      { skin: { kind: 'mosaic', module: 2.2, colours: ['#d8d5cb', '#5f8b7e'], finish: 'precast',
        windows: { every: 1, w: 1.3, h: 1.3, sill: 1.1, frame: '#55605c', glass: glass('dark') } } },
    ],
    roof: { parapet: 0.9, coping: '#6f978b', canopy: { overhang: 0.3, t: 0.9, h: 0, colour: '#6f978b' } },
  },
  // A long one-storey block on the pavement: cream render between dark blue pilasters, small timber windows, a flat roof
  // behind a parapet with a dark blue coping. ref: SV Sept 2024 (5.55093,-0.21061 h45; 5.55119,-0.21065 h142)
  bld('ob@1049.1,-6522.7', '', {
    floors: 1, groundH: 4.0, wall: '#ddd0a6', trim: '#27324f', pilasters: true, win: 'clear', frame: '#7a5d3e', winW: 1.0, winH: 1.2, sill: 1.3,
    module: 3.6, front: { facing: 262 }, parapet: 0.4,
  }),
  // The long colonial block on the avenue south of Tudu Road: two tall storeys of pale yellow render over a blue-painted
  // dado (drawn as a 1.5 m storey of its own, so the walls carry on to the roof), grey timber louvred shutters, a dark
  // grey hipped sheet roof with deep eaves. ref: SV Sept 2024 (5.55005,-0.21049 h23; 5.55053,-0.21056 h138)
  lead(bld('w315898829', '', {
    floors: 3, groundH: 1.5, floorH: 3.5, wall: '#eedf9f', win: 'louvre', frame: '#7d8187', winW: 1.2, winH: 1.6, sill: 0.6, module: 4.0,
    roof: 'hip', roofColour: '#4f5154', pitch: 0.3, eaves: 0.9,
  }), { floors: [0, 0], skin: { kind: 'solid', wall: '#2d419c', finish: 'render' } }),
  // A derelict two-storey concrete frame, its bays boarded with weathered plywood, sheet and slats, a blue-painted base,
  // a flat roof (the billboard on its end left out). ref: SV Sept 2024 (5.54973,-0.21043 h48; 5.54993,-0.21041 h143)
  {
    id: 'w772928281', floors: 2, groundH: 3.8, floorH: 3.6, plinth: 0.6, plinthWall: { colour: '#3f5c9c', finish: 'render' },
    skin: [{ skin: { kind: 'frame', frame: '#b7b1a5', finish: 'concrete', module: 4.2, colW: 0.4, colD: 0.1, slabH: 0.45, slabD: 0.1, recess: 0.3,
      infill: { kind: 'solid', wall: '#8b8072', finish: 'concrete' } } }],
    roof: { parapet: 0.9, coping: '#b7b1a5' },
  },
  // Behind a white wall with a blue base: a cabin of pale grey sheet panels on blue posts, a red-brown lean-to sheet roof.
  // ref: SV Sept 2024 (5.54961,-0.21041 h60; 5.54983,-0.21044 h154)
  kernel('w776167668', '', 1, '#d8dad6', '#7a3d32', { roof: 'skillion', groundH: 4.0, pitch: 0.08, eaves: 0.5, wallMat: 'metal' }),
  // w388245684, the long one-storey shed west of the avenue behind the orange market block: hidden by the market blocks
  // in both its pictures and its neighbours'. Left to the shell.

  // A long whitewashed block shed running back from the avenue, its gable end on the pavement with a blue base, a dark
  // gable sheet roof. ref: SV Sept 2024 (5.54936,-0.21038 h75; 5.54983,-0.21044 h132)
  shed('w381386703', '', 4.2, '#e4e2dc', '#5b5751', { roof: 'gable', wallMat: 'block', pitch: 0.28 }),
  // 21 Kwame Nkrumah Avenue: a two-storey market unit of grey concrete, shops behind roller shutters on both floors, the
  // upper ones along a gallery with steel pipe rails (the rebar on its roof not drawn).
  // ref: SV Sept 2024 (5.54927,-0.21049 h258; 5.54898,-0.21046 h322)
  lead(bld('ob@1037.5,-6719.7', '', {
    floors: 2, groundH: 3.8, floorH: 3.3, wall: '#c9c5bc', trim: '#b9b4a9', front: { facing: 99 }, shops: { facing: 99 }, shopModule: 2.5,
    shutters: ['#a3a6a7', '#8f9294'], shopsClosed: 0.6, balcony: { sides: { facing: 99 }, floors: [1, 1], depth: 1.6, rail: 'bars', colour: '#a9acae', slab: '#c4c0b7' },
    parapet: 0.3,
  }), gallery({ facing: 99 }, [1, 1], '#c9c5bc', ['#a3a6a7', '#8f9294'], 2.5)),
  // An open concrete shed (a yard's garage): a deep slab on square beige columns, open to the avenue, dark inside.
  // ref: SV Sept 2024 (5.54928,-0.21037 h112; 5.54961,-0.21041 h146)
  {
    id: 'w381386705', floors: 1, groundH: 5.4,
    skin: [{ skin: { kind: 'open', module: 5.4, colW: 0.55, colour: '#cfc7b4', fascia: 0.9, fasciaColour: '#d4ccb9' } }],
    roof: { parapet: 0, deck: '#9a958b' },
  },
  // Kantamanto's edge: a row of lock-ups (roller shutters, open stalls) running back from the avenue, the shutters on
  // its north side and its avenue end, under a low grey-green lean-to sheet roof on posts (the billboards on it left
  // out). ref: SV Sept 2024 (5.54834,-0.21024 h244; 5.54861,-0.21026 h189)
  lockups('ob@1073.5,-6827.3', { facing: 30, spread: 75 }, '#9b9a93', ['#c6c7c5', '#b2b4b3', '#3f6e4f'], '#7e8580', { h: 3.2, eaves: 1.2 }),
  // Lock-ups clad in red-brown tile-profile sheet under a grey hipped sheet roof, shutters on the far side under a green
  // roof. ref: SV Sept 2024 (5.54816,-0.21043 h108; 5.54789,-0.21050 h36)
  kernel('w776167665', '', 1, '#94473a', '#7b7e78', { roof: 'hip', groundH: 3.0, pitch: 0.25, wallMat: 'metal' }),
  // A row of green-painted steel lock-ups with grey roller shutters along Kimberly Avenue, a rusty sheet roof.
  // ref: SV Sept 2024 (5.54781,-0.21054 h106; 5.54756,-0.21065 h55)
  lockups('ob@1065.9,-6880.8', 'all', '#2f7a52', ['#a9abab', '#9c9e9f'], '#7b5e4a'),
  // 107 Kwame Nkrumah Avenue (the address on the panos), west side: two storeys, the shops (pharmacies) behind an arcade
  // of pink- and blue-painted columns under a deep pink slab with a rounded corner, the upper floor white with big
  // windows behind grilles, a hipped sheet roof with exposed rafters. ref: SV Sept 2024 (5.54730,-0.21009 h306;
  // 5.54758,-0.21013 h223)
  shophouse('w381385602', '', {
    floors: 2, groundH: 4.2, floorH: 3.4, wall: '#e8e6e0', trim: '#d58b93', win: 'clear', winW: 2.0, winH: 1.5, module: 3.4, bars: '#9ea0a0',
    front: { facing: 80 }, shops: { facing: 80 }, shopModule: 3.4, shutters: ['#8f9295', '#5f7fae', '#a7a9aa'], pilasters: false, ledges: false,
    arcade: { depth: 2.4, module: 3.8, colour: '#d48a93' }, canopy: { depth: 2.6, colour: '#d48a93' }, roofColour: '#8b8c88', eaves: 1.0, pitch: 0.2,
  }),
  // On the island between the avenue and Kimberly Avenue: a curved row of green-painted stalls and lock-ups under blue
  // and green tarpaulins, a low rusty sheet roof (the billboard left out). ref: SV Sept 2024 (5.54746,-0.21067 h123;
  // 5.54712,-0.21063 h31)
  lockups('w776164034', 'all', '#3f7f55', ['#3e7a52', '#4a8a60', '#a9abab'], '#7a6e62', { awnings: ['#2f62a8', '#3a8a55'] }),
  // An old two-storey block, dirty white: shops behind shutters and grilles under a flat concrete canopy, small barred
  // windows above, a low grey hipped sheet roof. ref: SV Sept 2024 (5.54710,-0.21007 h56; 5.54739,-0.21011 h135)
  bld('w388248512', '', {
    floors: 2, groundH: 4.0, floorH: 3.2, wall: '#dcd8cd', trim: '#cfcabd', win: 'clear', winW: 1.2, winH: 1.0, sill: 1.0, module: 3.0, bars: '#8e9092',
    front: { facing: 262 }, shops: { facing: 262 }, shopModule: 3.4, shutters: ['#a5a8a9', '#8f9396'], canopy: { depth: 1.2, colour: '#d3cfc4' },
    roof: 'hip', roofColour: '#6f716e', pitch: 0.2, eaves: 0.6,
  }),
  // Along the road west of the market block: a row of green steel lock-ups, one orange shutter, blue and green
  // tarpaulin awnings, rusty sheet roofs. ref: SV Sept 2024 (5.54681,-0.21043 h6; 5.54664,-0.21021 h327)
  lockups('w776164033', { facing: 263 }, '#3c7a50', ['#3d7b52', '#c4562f', '#3a6a48'], '#7b6250', { awnings: ['#2f5fae', '#3f8a5a'] }),
  // The market block between the two roads: two storeys of cream render, plain windows above, shops all round under
  // sheet lean-tos, a grey hipped sheet roof (a curved corner balcony at the south end not drawn).
  // ref: SV Sept 2024 (5.54673,-0.21029 h13; 5.54664,-0.21021 h327)
  bld('w388248509', '', {
    floors: 2, groundH: 3.8, floorH: 3.3, wall: '#e3dccb', trim: '#d6cebb', win: 'clear', winW: 1.6, winH: 1.3, module: 3.4,
    shops: 'all', shopModule: 3.2, shutters: ['#a3a6a7', '#8c9093', '#c4562f'], shopsClosed: 0.5, roof: 'hip', roofColour: '#8c8f8c', pitch: 0.18, eaves: 0.6,
  }),
  // The corner shop at its south end: one storey behind a white grille, painted all over in panels of red, orange and
  // green (the shop's colours; its name and lettering left out), a tall panelled fascia.
  // ref: SV Sept 2024 (5.54677,-0.21036 h20; 5.54673,-0.21029 h13)
  lead(bld('w776164032', '', {
    floors: 2, groundH: 3.2, floorH: 1.6, wall: '#dc4a2e', front: 'all', shops: 'all', shopModule: 3.2, shutters: ['#c9cbcb', '#bfc1c1'], shopsGlazed: 0,
    parapet: 0.2,
  }), { floors: [1, 1], skin: { kind: 'mosaic', module: 1.8, colours: ['#d93b2e', '#e8672a', '#8fae3c'], finish: 'render' } }),
  // A salmon-pink one-storey shop with a stair to the roof, roller shutters under a blue sheet awning (the billboard on
  // the roof left out). ref: SV Sept 2024 (5.54684,-0.21001 h56)
  bld('ob@1120.0,-6979.3', '', {
    floors: 1, groundH: 4.2, wall: '#dfa58c', front: { facing: 262 }, shops: { facing: 262 }, shopModule: 3.4, shutters: ['#9fa2a3', '#8c8f91'],
    awnings: ['#3c6fb4'], awningD: 1.6, parapet: 0.8,
  }),
  // 3 Kwame Nkrumah Avenue: a one-storey row of shops behind a colonnade of square white piers under a deep slab, dark
  // blue doors, a tall red-brown fascia (its painted shop name left out), a flat roof.
  // ref: SV Sept 2024 (5.54652,-0.20997 h109; 5.54633,-0.20993 h29)
  lead(bld('w320540170', '', {
    floors: 2, groundH: 3.6, floorH: 1.8, wall: '#e8e5dd', front: { facing: 262 }, shops: { facing: 262 }, shopModule: 3.4, shutters: ['#2f3f6a', '#3a4b78'],
    shopsClosed: 0.6, shopsGlazed: 0, parapet: 0.3, extra: { ground: { colonnade: { inset: 2.2, module: 3.4, colW: 0.5, colour: '#e3e0d8' } } },
  }), { sides: { facing: 262 }, floors: [1, 1], skin: { kind: 'solid', wall: '#b5574b', finish: 'render' } },
  { floors: [1, 1], skin: { kind: 'solid', wall: '#e8e5dd', finish: 'render' } }),
  // 12 Kwame Nkrumah Avenue: one tall storey, a fascia of pale grey cladding panels (the brand letters left out) over a
  // shaded walkway on square clad columns, cream walls with shuttered doors behind. ref: SV Sept 2024 (5.54622,-0.20992
  // h57; 5.54593,-0.20988 h13)
  {
    id: 'w772924262', floors: 2, groundH: 3.6, floorH: 3.6,
    skin: [
      { floors: [1, 1], skin: { kind: 'solid', wall: '#d9dbd9', finish: 'acp', panel: [2.4, 1.2], joint: '#9c9e9e' } },
      { sides: { facing: 262 }, floors: [0, 0], skin: { kind: 'shops', module: 3.0, pier: '#ddd2b6', shutters: ['#d6caad', '#cbbd9e'], closed: 0.85, glazed: 0 } },
      { skin: { kind: 'solid', wall: '#ddd2b6', finish: 'render' } },
    ],
    ground: { colonnade: { inset: 1.8, module: 4.6, colW: 0.6, colour: '#d2d4d2' } },
    roof: { parapet: 0.2, coping: '#d9dbd9' },
  },
  // 223 Kwame Nkrumah Avenue: a colonial shophouse, the upper floor pale yellow behind a balustraded verandah carried
  // on deep blue square columns and beams over the shops (brown timber doors), a low grey hipped sheet roof.
  // ref: SV Sept 2024 (5.54584,-0.20987 h54; 5.54612,-0.20990 h140)
  shophouse('w772918180', '', {
    floors: 2, groundH: 4.2, floorH: 3.4, wall: '#e9d692', trim: '#dcc785', pilasters: false, ledges: false, win: 'clear', winW: 1.2, winH: 1.5, module: 3.0,
    front: { facing: 263 }, shops: { facing: 263 }, shopModule: 3.4, shutters: ['#6b4a35', '#5a3e2e', '#4a5a8a'],
    arcade: { depth: 2.2, module: 4.2, colour: '#2d3c8c' },
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 2.2, rail: 'bars', colour: '#efe4b8', slab: '#2d3c8c' },
    roofColour: '#8a8c88', eaves: 0.5, pitch: 0.2,
  }),
  // In Rawlings Park: a small white kiosk on a stone plinth, a flat roof with a projecting fascia painted in the flag's
  // red, gold and green. ref: SV Sept 2024 (5.54529,-0.20976 h73; 5.54501,-0.20972 h11)
  bld('ob@1143.2,-7155.2', '', {
    floors: 1, groundH: 3.0, wall: '#e8e6e0', win: 'clear', winW: 0.9, winH: 1.0, module: 3.0,
    extra: { roof: { parapet: 0.8, coping: '#c0453c', canopy: { overhang: 0.35, t: 0.4, h: 0, colour: '#2f7d4f' } } },
  }),
  // The corner of Selwyn Market Street: a 1930s block of two storeys, the ground floor cream with moulded relief panels
  // over shops behind grilles and blue piers under blue awnings, the upper floor a band of white-framed windows between
  // blue sheet panels, a grey hipped sheet roof edged blue. ref: SV Sept 2024 (5.54501,-0.20972 h284; 5.54547,-0.20979 h218)
  bld('w776163268', '', {
    floors: 2, groundH: 4.4, floorH: 3.4, wall: '#4769b0', base: '#ebdfaa', trim: '#ebdfaa', ledges: true, win: 'clear', frame: '#e6e3da',
    winW: 1.8, winH: 1.6, sill: 0.8, module: 2.6, front: 'all', shops: { facing: 125, spread: 60 }, shopModule: 3.6, shutters: ['#3a5aa6', '#56595c'],
    awnings: ['#3561ae'], roof: 'hip', roofColour: '#7f8584', pitch: 0.18, eaves: 0.6,
  }),
  // 39 Kwame Nkrumah Avenue: two storeys of broad terracotta pilasters between ochre panels, one small window per bay
  // above, shops behind steel doors with small sheet hoods, a projecting beige roof slab. ref: SV Sept 2024
  // (5.54484,-0.20969 h99; 5.54439,-0.20964 h23)
  bld('w776162335', '', {
    floors: 2, groundH: 4.0, floorH: 3.6, wall: '#c9b67a', trim: '#b4613f', pilasters: true, win: 'dark', winW: 1.4, winH: 1.3, sill: 1.0, module: 3.6,
    front: { facing: 305, spread: 60 }, shops: { facing: 305, spread: 60 }, shopModule: 3.6, shutters: ['#9a9c9c', '#7d8184'], shopsClosed: 0.6,
    extra: { roof: { parapet: 0.6, coping: '#cbbf9e', canopy: { overhang: 0.9, t: 0.35, h: 0.25, colour: '#cbbf9e' } } },
  }),
  // 33 Kwame Nkrumah Avenue, west side: a colonial shophouse, the upper floor cream with tall narrow grey-green louvred
  // shutters over a moulded cornice, shops with brown timber doors under red and beige awnings, a red-brown hipped sheet
  // roof with deep eaves. ref: SV Sept 2024 (5.54439,-0.20964 h299; 5.54412,-0.20960 h333)
  shophouse('w776162327', '', {
    floors: 2, groundH: 4.0, floorH: 3.6, wall: '#e7dfc8', trim: '#d6ccb2', pilasters: false, ledges: true, win: 'louvre', frame: '#7f9a8a',
    winW: 0.9, winH: 2.2, sill: 0.4, module: 2.4, front: { facing: 81 }, shops: { facing: 81 }, shopModule: 3.4, shutters: ['#5c4030', '#6b4a36'],
    shopsClosed: 0.7, awnings: ['#b0473f', '#c9b48a'], roofColour: '#9a5a45', eaves: 0.9, pitch: 0.25,
  }),
  // A grey steel lock-up with a roller shutter beside it, a small lean-to sheet roof.
  // ref: SV Sept 2024 (5.54439,-0.20964 h256; 5.54412,-0.20960 h326)
  kernel('w776162328', '', 1, '#a3a6a6', '#7d6a5a', { roof: 'skillion', groundH: 3.0, pitch: 0.08, wallMat: 'metal' }),
  // On the pavement by FirstBank: a white pagoda tent and stalls, no building.
  // ref: SV Sept 2024 (5.54403,-0.20958 h73; 5.54430,-0.20963 h144)
  skip('ob@1167.0,-7290.7', 'a white pagoda tent and stalls on the pavement, not a building'),
];
