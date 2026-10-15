// Nsawam Road from Tesano (by the H&T warehouse and Ellebal House) south through Kotobabi, Caprice and Accra New Town
// to Kwame Nkrumah Circle, the low frontage (buildings under 7 m within 12 m of the road: kiosks, lock-ups, sheds,
// shelters on posts, one- and two-storey shops), batch low3 (the route streets). Street View look-only, Aug and Oct 2024
// (one near view Mar 2016). Written from the batch file. Brands, signs, billboards and painted adverts are left out; the
// walls and boards under them are drawn.
import { bld, frame, kernel, shed, skip } from '../kit';
import type { Hex, HeroSpec, Side } from '../types';

// A row of lock-ups or kiosks: one storey of shop openings (roller shutters, steel doors, open fronts) on the street
// side, plain walls elsewhere, a low lean-to sheet roof with an overhang; `posts` adds the verandah posts under it.
const lockups = (id: string, sides: Side, wall: Hex, shutters: Hex[], roofColour: Hex, o: { h?: number; module?: number; closed?: number;
  glazed?: number; awnings?: Hex[]; eaves?: number; roof?: 'skillion' | 'hip' | 'gable'; pitch?: number; posts?: Hex } = {}): HeroSpec => {
  const s = bld(id, '', {
    floors: 1, groundH: o.h ?? 3.0, wall, front: sides, shops: sides, shopModule: o.module ?? 2.8, shutters, shopsClosed: o.closed ?? 0.85,
    shopsGlazed: o.glazed ?? 0, awnings: o.awnings, awningD: 1.2, roof: o.roof ?? 'skillion', roofColour, pitch: o.pitch ?? 0.08, eaves: o.eaves ?? 0.8,
    arcade: o.posts ? { depth: (o.eaves ?? 0.8) - 0.3, module: 3.0, colour: o.posts } : undefined,
  });
  const spec: HeroSpec = { ...s, skin: [...s.skin.filter((r) => r.skin.kind === 'shops'), { skin: { kind: 'solid', wall, finish: 'render' } }] };
  if (o.posts && spec.ground?.arcade) spec.ground = { ...spec.ground, arcade: spec.ground.arcade.map((a) => ({ ...a, colW: 0.15 })) };
  return spec;
};

// A roof on posts (a shade, a carport, an open shed, a stall): posts at the module under a fascia, the roof flat, lean-to,
// gabled or vaulted. The open skin draws the posts (the kernel would draw such a roof floating).
const shelter = (id: string, h: number, posts: Hex, roofColour: Hex, o: { roof?: 'flat' | 'skillion' | 'gable' | 'vault'; module?: number;
  colW?: number; fascia?: number; fasciaColour?: Hex; pitch?: number; rise?: number; eaves?: number; across?: boolean } = {}): HeroSpec => {
  const spec: HeroSpec = { id, floors: 1, groundH: h,
    skin: [{ skin: { kind: 'open', module: o.module ?? 3.5, colW: o.colW ?? 0.15, colour: posts, fascia: o.fascia ?? 0.25, fasciaColour: o.fasciaColour ?? roofColour } }] };
  const r = o.roof ?? 'flat';
  if (r === 'flat') spec.roof = { parapet: 0, deck: roofColour };
  else if (r === 'gable') spec.roof = { gables: { n: 1, pitch: o.pitch ?? 0.25, colour: roofColour, along: true, overhang: o.eaves ?? 0.4 } };
  else if (r === 'vault') spec.roof = { vault: { rise: o.rise ?? 0.8, colour: roofColour, finish: 'metal', across: o.across, overhang: o.eaves ?? 0.2 } };
  else {
    spec.roof = { parapet: 0 };
    spec.procedural = { roof: 'skillion', roofMat: 'sheet', roofColour, pitch: o.pitch ?? 0.1, overhang: o.eaves ?? 0.4, roofOnly: true };
  }
  return spec;
};

// A generator dealer's display deck: a dark steel deck on steel columns, lime-green generator sets standing on it.
const GEN: Hex = '#b8d43c';
const genDeck = (id: string): HeroSpec => ({
  id, floors: 1, groundH: 3.0,
  skin: [{ skin: { kind: 'open', module: 3.4, colW: 0.25, colour: '#3a3d40', fascia: 0.45, fasciaColour: '#34373a' } }],
  roof: { parapet: 0, deck: '#45484b', plant: [
    { w: 3.0, d: 1.4, h: 1.8, at: [-3.0, 1.6], colour: GEN }, { w: 3.0, d: 1.4, h: 1.8, at: [0.6, 1.6], colour: GEN },
    { w: 2.4, d: 1.2, h: 1.5, at: [3.4, -1.4], colour: GEN }] },
});

// A derelict concrete shell: weathered grey walls with no openings to the road (the relief lettering on them left out).
const shell = (id: string, h: number): HeroSpec => ({
  id, floors: 1, groundH: h, skin: [{ skin: { kind: 'solid', wall: '#aaa59b', finish: 'concrete' } }], roof: { parapet: 0.2, coping: '#a19c92', deck: '#6f6a60' },
});

// Timber louvred shutters instead of glass in the punched windows (old houses).
const timber = (s: HeroSpec, tint: Hex): HeroSpec => ({
  ...s,
  skin: s.skin.map((r) => (r.skin.kind === 'punched'
    ? { ...r, skin: { ...r.skin, glass: { tint, refl: 0.05, rooms: false, lit: 'never' as const }, louvres: undefined } } : r)),
});

export const specs: HeroSpec[] = [
  // --- Tesano, by the H&T warehouse and Ellebal House ---

  // 7 Nsawam Road: a plot behind a hoarding of blue corrugated sheet; nothing rises above the hoarding at the footprint
  // (trees only; the 6.8 m in the data is a guess). ref: SV Aug 2024 (5.59644,-0.22246 h71; 5.59664,-0.22256 h125)
  skip('w644514093', 'a plot behind a blue sheet hoarding: nothing stands above the hoarding'),
  // A furniture kiosk at 127 Nsawam Road: open to the road on a tiled step, white and green painted sheet walls, a flat
  // teal-green roof with a white fascia. ref: SV Aug 2024 (5.59633,-0.22240 h49; 5.59654,-0.22251 h124)
  lockups('w644514094', { facing: 242 }, '#d6dcd3', ['#5f9484'], '#5f9484', { h: 3.2, module: 3.6, closed: 0, eaves: 0.6, pitch: 0.05 }),
  // A single-storey shop of cream render in front of the salmon two-storey block: dark blue steel doors under a long blue
  // sheet awning. ref: SV Aug 2024 (5.59623,-0.22235 h77; 5.59644,-0.22246 h131)
  lockups('w655101954', { facing: 241 }, '#e3d3a8', ['#2f3a52'], '#9a948a', { h: 3.2, module: 3.0, closed: 0.8, awnings: ['#2f62b0'], pitch: 0.05 }),
  // An upholsterer's open shed at the edge of the drop to the valley: a flat sheet roof on thin steel posts over the
  // furniture, a deep board along its front (the lettering left out). ref: SV Aug 2024 (5.59488,-0.22154 h69;
  // 5.59518,-0.22175 h128)
  shelter('w655101906', 3.4, '#3f3a36', '#8f8a82', { module: 3.2, colW: 0.1, fascia: 0.6, fasciaColour: '#d4d5d2' }),

  // --- Kokomlemle and Kotobabi ---

  // Two kiosks OSM maps beside the road at the blue church (Spirit Revelation Ministries): gone; the roadside railing and
  // the lane in front of the church stand there now. ref: SV Aug 2024 (5.58703,-0.21755 h255 and h250; 5.58678,-0.21753
  // h341; 5.58670,-0.21752 h340)
  skip('w644492149', 'a kiosk no longer there: the roadside railing and the lane by the church'),
  skip('w644492150', 'a kiosk no longer there: the roadside railing and the lane by the church'),
  // A chop bar's shack on the roadside where the land drops away: timber walls, green posts, a rusty lean-to sheet roof.
  // ref: SV Aug 2024 (5.58598,-0.21731 h70; 5.58630,-0.21735 h153)
  kernel('w644492147', '', 1, '#8a7860', '#7c5a45', { roof: 'skillion', groundH: 2.8, pitch: 0.1, eaves: 0.6 }),
  // w649584271, by the foot of the billboard tower past the shacks: below the road's railing where the slope falls away,
  // not made out in either picture. Left to the shell.

  // A two-storey motorbike dealer's block, repainted green since 2016: shops under a deep green fascia canopy (its
  // lettering left out), the upper floor green with white bands and dark windows, a low grey hipped sheet roof with
  // eaves. ref: SV Mar 2016 (5.58492,-0.21706 h56) and Aug 2024 (5.58520,-0.21714 h136)
  bld('ob@338.3,-2766.2', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#5c9e6a', trim: '#e6e6df', ledges: true, win: 'dark', winW: 1.3, winH: 1.3,
    module: 3.2, frame: '#3e4246', front: { facing: 276 }, shops: true, shopModule: 3.4, shutters: ['#8d9196'], shopsClosed: 0.3,
    canopy: { depth: 1.6, colour: '#2f8a55' }, roof: 'hip', roofColour: '#8d8f8c', pitch: 0.15, eaves: 0.8 }),
  // On the traffic island at Caprice: a fenced enclosure under a roof of tilted solar panels on rusty steel posts.
  // ref: SV Aug 2024 (5.58410,-0.21703 h67; 5.58380,-0.21696 h1)
  shelter('ob@337.9,-2862.8', 3.6, '#6a4a3a', '#2e3846', { roof: 'skillion', module: 4.7, colW: 0.12, fascia: 0.15, fasciaColour: '#6a6a66', pitch: 0.25, eaves: 0.3 }),
  // A long two-storey block of pale green render (the south end white and pink): lock-ups with green steel doors and
  // stalls below, grilled green windows and a gallery with white railings upstairs, the roof slab running out over the
  // facade; on the south end of the roof a white stair room carrying a telecom mast (the billboards left out).
  // ref: SV Aug 2024 (5.58410,-0.21703 h230; 5.58380,-0.21696 h296)
  bld('w1474265507', '', { floors: 2, groundH: 3.6, floorH: 3.3, wall: '#a9c79c', trim: '#e6e4da', win: 'clear', winW: 1.4, winH: 1.4, module: 3.4,
    frame: '#4b6e4b', bars: '#3f6e45', front: { facing: 92 }, shops: true, shopModule: 3.2, shutters: ['#3c8a52', '#8d9196'], shopsClosed: 0.6,
    shopsGlazed: 0, balcony: { floors: [1, 1], depth: 1.2, rail: 'bars', colour: '#e6e4da', slab: '#c9c6bb' },
    extra: {
      tiers: [{ floors: [0, 1], cap: { d: 1.0, h: 0.3, colour: '#c9c6bb' } }],
      roof: { parapet: 0.5, coping: '#e6e4da', plant: [{ w: 4, d: 4, h: 2.8, at: [-9.8, -5], colour: '#e9e6e0' }], mast: { h: 15, at: [-9.8, -5] } },
    } }),
  // A bicycle seller's shade: a flat red sheet roof on dark steel posts over rows of bicycles, a pink kiosk at its end.
  // ref: SV Aug 2024 (5.58380,-0.21696 h250; 5.58359,-0.21692 h318)
  shelter('ob@322.4,-2899.3', 3.6, '#3d3f40', '#c4473d', { module: 3.5, colW: 0.15, fascia: 0.35 }),
  // A helmet seller's open shed: a low lean-to of weathered sheet on timber posts and a timber fascia.
  // ref: SV Aug 2024 (5.58349,-0.21690 h246; 5.58329,-0.21686 h326)
  shelter('ob@333.2,-2932.0', 3.2, '#5d4a3a', '#7d6553', { roof: 'skillion', module: 3.2, fascia: 0.35, fasciaColour: '#6e5f50', pitch: 0.08, eaves: 0.5 }),
  // A bicycle shop's open shed beside the purple kiosk: a dark sheet lean-to on grey steel posts, bicycles hung under it.
  // ref: SV Aug 2024 (5.58329,-0.21686 h247; 5.58302,-0.21683 h329)
  shelter('ob@337.2,-2954.0', 3.4, '#7a7c7e', '#6a6560', { roof: 'skillion', module: 3.4, colW: 0.12, fascia: 0.3, fasciaColour: '#5a5552', pitch: 0.08, eaves: 0.5 }),
  // A kiosk of purple-painted corrugated sheet selling bicycle parts, a purple fascia under a low dark lean-to roof.
  // ref: SV Aug 2024 (5.58329,-0.21686 h243; 5.58302,-0.21683 h334)
  kernel('ob@340.0,-2959.1', '', 1, '#6e5f99', '#6b6763', { roof: 'skillion', groundH: 3.4, pitch: 0.08, eaves: 0.7, wallMat: 'metal' }),
  // Green-painted steel lock-ups under a grey-green fabric awning (its lettering left out) and a rusty lean-to roof.
  // ref: SV Aug 2024 (5.58302,-0.21683 h294; 5.58281,-0.21681 h340)
  lockups('ob@340.4,-2977.1', { facing: 88 }, '#3f7b52', ['#3f7b52', '#356b47'], '#7f5f47', { h: 3.0, closed: 0.8, awnings: ['#7f8a7c'] }),
  // A two-storey block of maroon render: closed maroon shop doors below, a gallery with dark steel railings along the
  // first floor, a flat roof. ref: SV Aug 2024 (5.58252,-0.21677 h309; 5.58230,-0.21677 h342)
  bld('ob@340.6,-3025.5', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#8c4d47', trim: '#7a423d', win: 'dark', winW: 1.2, winH: 1.4, module: 3.4,
    frame: '#3e3a38', front: { facing: 88 }, shops: true, shopModule: 3.4, shutters: ['#7a3f3a', '#5f4a44'], shopsClosed: 0.8, shopsGlazed: 0,
    balcony: { floors: [1, 1], depth: 1.4, rail: 'bars', colour: '#3e3a38', slab: '#7a423d' }, parapet: 1.0 }),
  // ob@335.0,-3070.3, behind the long grey compound wall at the junction: only banana plants and trees show above the
  // wall in both pictures. Left to the shell.

  // A row of lock-ups painted rusty orange-brown, green steel doors (sprayed graffiti), under a long pale green lean-to
  // sheet roof with a deep overhang. ref: SV Aug 2024 (5.58235,-0.21672 h115; 5.58268,-0.21671 h161)
  lockups('ob@378.0,-3060.3', { facing: 268 }, '#a8664a', ['#4f7a5a', '#7a5a45'], '#7f9f8a', { h: 3.2, module: 3.2, closed: 0.9, eaves: 1.2 }),
  // A helmet seller's open shop: grey block walls under a blue sheet awning and a rusty lean-to roof.
  // ref: SV Aug 2024 (5.58225,-0.21672 h81; 5.58244,-0.21672 h152)
  lockups('ob@381.5,-3071.4', { facing: 273 }, '#a3a29c', ['#6f6f6c'], '#8a6a52', { h: 3.0, module: 3.6, closed: 0.2, awnings: ['#3f6db0'] }),
  // A motorbike parts shop behind a cage of green steel grilles, purple walls inside, a flat sheet roof with a grey
  // fascia. ref: SV Aug 2024 (5.58215,-0.21672 h73; 5.58244,-0.21672 h157)
  lockups('ob@378.1,-3076.5', { facing: 273 }, '#b9b2a6', ['#3f8a5c'], '#8a8378', { h: 3.2, module: 3.0, closed: 0.5, pitch: 0.05 }),

  // --- Avenor and Accra New Town ---

  // Two storeys of pale grey render with a green band along the parapet and the first floor (a herbal clinic upstairs,
  // its boards left out), a tyre shop under a red sheet awning and a grey sliding gate below.
  // ref: SV Aug 2024 (5.58125,-0.21675 h284; 5.58102,-0.21675 h332)
  bld('ob@338.1,-3169.0', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#dcdcd5', trim: '#4f8a55', ledges: true, win: 'dark', winW: 1.2, winH: 1.4,
    module: 3.2, frame: '#5a5d5e', front: { facing: 89 }, shops: true, shopModule: 3.6, shutters: ['#9a9c9c', '#7d8082'], shopsClosed: 0.4,
    awnings: ['#b04a3c'], parapet: 0.9 }),
  // A helmet stall: open to the road under a pale green sheet roof on posts, walls at its back.
  // ref: SV Aug 2024 (5.58139,-0.21671 h104; 5.58111,-0.21670 h22)
  lockups('ob@380.0,-3168.2', { facing: 267 }, '#cfc6b4', ['#7c7f80'], '#8fb09a', { h: 3.0, module: 2.9, closed: 0.15, eaves: 1.2 }),
  // A kiosk of red-painted sheet under a blue sheet roof and a white awning, helmets hung along the front.
  // ref: SV Aug 2024 (5.58125,-0.21670 h84; 5.58097,-0.21670 h19)
  lockups('ob@379.8,-3177.1', { facing: 274 }, '#b4442f', ['#b4442f'], '#4f78b0', { h: 2.8, module: 2.6, closed: 0.3, awnings: ['#e2e0d8'] }),
  // The gatehouse of the Autofast yard: a grey rendered block beside the gate, its pylon sign left out.
  // ref: SV Aug 2024 (5.58113,-0.21675 h259; 5.58091,-0.21674 h335)
  kernel('ob@343.6,-3193.7', '', 1, '#a9a8a3', '#8f8e89', { roof: 'flat', groundH: 3.8 }),
  // The TotalEnergies station's shop and service bay: one tall storey of white render, glazed shopfronts to the road, a
  // dark band along the parapet, solar panels on the flat roof (the logos left out).
  // ref: SV Aug 2024 (5.58102,-0.21675 h285; 5.58070,-0.21674 h334)
  bld('ob@340.1,-3203.6', '', { floors: 1, groundH: 4.4, wall: '#eeede8', trim: '#5a4a44', win: 'clear', front: { facing: 85 }, shops: { facing: 85 },
    shopModule: 3.6, shutters: ['#9a9c9c'], shopsClosed: 0, shopsGlazed: 0.7, parapet: 1.0,
    extra: { roof: { parapet: 1.0, coping: '#5a4a44', solar: { rows: 2, cols: 8 } } } }),
  // Motorbike and bicycle sellers' sheds: a timber lattice front under a green sheet roof, an open dark shed and green
  // sheet lock-ups under rusty lean-to roofs. ref: SV Aug 2024 (5.58069,-0.21669 h96; 5.58097,-0.21670 h154)
  lockups('ob@384.4,-3240.4', { facing: 274 }, '#8f8a7c', ['#c9b78f', '#3f6e4f'], '#8a6448', { h: 3.0, module: 3.4, closed: 0.4, eaves: 1.0 }),
  // Ramshackle timber sheds of bicycle sellers under rusty, patched corrugated sheet roofs.
  // ref: SV Aug 2024 (5.58049,-0.21669 h68; 5.58076,-0.21669 h150)
  kernel('ob@383.8,-3256.5', '', 1, '#6f6253', '#8b5a3e', { roof: 'hip', groundH: 2.6, pitch: 0.18, eaves: 0.8 }),
  // A two-storey block of pink render: motorbike shops under blue-grey and rusty sheet awnings, a gallery with rust-red
  // steel railings along the first floor, an outside stair at its north end, a flat roof.
  // ref: SV Aug 2024 (5.58010,-0.21667 h48; 5.58036,-0.21668 h151)
  bld('ob@382.8,-3299.1', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#e3aab4', trim: '#d595a0', win: 'dark', winW: 1.2, winH: 1.4, module: 3.4,
    frame: '#4a3a36', front: { facing: 269 }, shops: true, shopModule: 3.4, shutters: ['#6f7376', '#8d9196'], shopsClosed: 0.2, shopsGlazed: 0,
    awnings: ['#7d98b5', '#8a6a52'], balcony: { floors: [1, 1], depth: 1.4, rail: 'bars', colour: '#b0563f', slab: '#d595a0' }, parapet: 0.6 }),
  // A car dealer's yard behind white steel railings: three shades of blue sheet, each a shallow barrel vault on thin
  // steel posts over the cars (the flags left out). ref: SV Aug 2024 (5.57927,-0.21662 h76 and h78; 5.57962,-0.21664
  // h154; 5.57916,-0.21662 h68)
  shelter('ob@387.9,-3388.4', 2.8, '#c9ccd0', '#2f63b0', { roof: 'vault', rise: 0.8, module: 4.0, colW: 0.12, fascia: 0.15 }),
  shelter('ob@389.2,-3393.4', 2.8, '#c9ccd0', '#2f63b0', { roof: 'vault', rise: 0.8, module: 4.0, colW: 0.12, fascia: 0.15 }),
  shelter('ob@389.4,-3400.9', 2.8, '#c9ccd0', '#2f63b0', { roof: 'vault', rise: 1.1, module: 4.0, colW: 0.12, fascia: 0.15, across: true }),
  // C. Woermann's generator displays in front of their building: dark steel decks on columns behind a red brick wall,
  // lime-green generator sets standing on them. ref: SV Aug 2024 (5.57907,-0.21673 h249; 5.57878,-0.21673 h333;
  // 5.57887,-0.21673 h251; 5.57860,-0.21674 h332)
  genDeck('ob@346.5,-3426.4'),
  genDeck('ob@346.2,-3443.8'),
  // The west stair and landing of the footbridge over Nsawam Road, drawn by the footbridge kit (src/roads).
  // ref: SV Aug 2024 (5.57878,-0.21673 h244; 5.57850,-0.21675 h328)
  skip('ob@345.5,-3457.9', 'the footbridge stair and landing, drawn with the footbridge'),
  // East of the road at the footbridge: the fenced car park in front of the blue office block, and the bridge's east
  // stair beside it; no building stands on this footprint. ref: SV Aug 2024 (5.57880,-0.21661 h76; 5.57916,-0.21662 h153)
  skip('ob@390.1,-3443.7', 'a fenced car park and the footbridge stair: no building'),
  // A long row of old lock-ups behind a stained beige parapet wall: timber and red steel doors, blue tarpaulin awnings,
  // a low rusty hipped sheet roof. ref: SV Aug 2024 (5.57806,-0.21661 h129; 5.57768,-0.21660 h42)
  lockups('ob@392.9,-3550.7', { facing: 269 }, '#d6c6a6', ['#7d5a43', '#a8433a', '#8a8c8c'], '#8a5d43', { h: 3.6, module: 3.2, closed: 0.6,
    awnings: ['#3b6fb0'], roof: 'hip', pitch: 0.15, eaves: 0.4 }),
  // An old colonial bungalow behind a pink wall: one tall storey of pale pink render, terracotta-red bays at both ends
  // and red pilasters, brown timber louvred shutters, a loggia of three round arches between the bays, a high rusty
  // hipped sheet roof. ref: SV Aug 2024 (5.57678,-0.21659 h104; 5.57704,-0.21660 h150)
  timber(bld('ob@398.3,-3676.2', '', { floors: 1, groundH: 4.4, wall: '#efd3c4', trim: '#c0473a', pilasters: true, win: 'louvre', winW: 1.1, winH: 2.0,
    sill: 0.9, module: 3.2, frame: '#6d4a35', front: { facing: 267 }, roof: 'hip', roofColour: '#7d4c34', pitch: 0.3, eaves: 1.0,
    extra: { ground: { arcade: [{ sides: 'longest', at: 0.5, w: 6.6, floors: 1, module: 2.2, depth: 0.5, colW: 0.45, colour: '#c0473a', arch: true }] } } }),
    '#7a5640'),
  // The derelict front of an old showroom: a tall blank wall of weathered grey concrete (a relief panel and graffiti on
  // it, left out), roofless behind. ref: SV Aug 2024 (5.57653,-0.21659 h104; 5.57678,-0.21659 h154)
  shell('ob@394.4,-3701.1', 4.8),
  // Its lower neighbour: a weathered concrete wall with raised lettering, a rusty steel gate at its south end.
  // ref: SV Aug 2024 (5.57653,-0.21659 h107; 5.57678,-0.21659 h157)
  shell('ob@392.6,-3710.8', 3.4),
  // A tyre seller's stall: stacked tyres under a maroon gabled sheet roof on posts.
  // ref: SV Aug 2024 (5.57618,-0.21669 h262; 5.57592,-0.21668 h339)
  shelter('ob@356.0,-3738.7', 2.8, '#4a4440', '#7a3a38', { roof: 'gable', pitch: 0.35, module: 3.0, colW: 0.12, fascia: 0.2, eaves: 0.4 }),
  // A cluster of kiosks at 33 Nsawam Road: pink and blue sheet shacks under a pale awning and a food kiosk with glass
  // windows (the painted menu left out), low sheet roofs. ref: SV Aug 2024 (5.57605,-0.21668 h298; 5.57578,-0.21668 h343)
  lockups('ob@356.3,-3751.1', { facing: 88 }, '#c58f9c', ['#3f63a0', '#c58f9c'], '#9b9a92', { h: 3.0, closed: 0.5, glazed: 0.2, awnings: ['#d8d0b8'] }),
  // A row of lock-ups beside the old Subaru showroom: four grey steel double doors between white rendered piers, a rusty
  // lean-to sheet roof on thin posts. ref: SV Aug 2024 (5.57627,-0.21659 h108; 5.57653,-0.21659 h156)
  lockups('ob@393.5,-3739.0', { facing: 269 }, '#d9d4c8', ['#9a9d9e'], '#86634c', { h: 3.2, module: 2.8, closed: 0.95, eaves: 1.1, posts: '#8a8c8c' }),
  // ob@356.8,-3785.0, behind the corrugated sheet fence south of the kiosks: nothing shows above the fence. Left to the
  // shell.

  // --- Odo Rise to Kwame Nkrumah Circle ---

  // The Church of Christ's bookshop kiosk on the corner: timber walls on a raised step, open to the street, a flat green
  // sheet roof with a green fascia. ref: SV Aug 2024 (5.57444,-0.21661 h252; 5.57414,-0.21658 h335)
  lockups('ob@361.6,-3935.3', { facing: 86 }, '#cdb88a', ['#7a6a4f'], '#3f6b4a', { h: 2.8, module: 3.0, closed: 0, eaves: 0.7, pitch: 0.05 }),
  // A provisions kiosk in front of King Gyiman Hotel: white walls, open shelves to the road, a low hipped roof of pale
  // green tile-profile sheet. ref: SV Aug 2024 (5.57440,-0.21655 h99; 5.57476,-0.21657 h162)
  kernel('ob@391.5,-3936.1', '', 1, '#e8e6df', '#9cbfa6', { roof: 'hip', groundH: 2.8, pitch: 0.25, eaves: 0.6 }),
  // A second footprint over the back of the same kiosk (the two overlap). ref: SV Aug 2024 (5.57440,-0.21655 h73;
  // 5.57461,-0.21656 h155)
  skip('ob@394.1,-3936.8', 'the back of the provisions kiosk, a duplicate of its footprint'),
  // The Church of Christ's entrance porch (columns under a gabled pediment), drawn with the church in nsawamRoad6.ts.
  // ref: SV Aug 2024 (5.57423,-0.21659 h247; 5.57393,-0.21656 h326)
  skip('ob@361.1,-3962.8', 'the church porch, drawn with the church'),
  // A carport by the road: a big grey sheet lean-to on timber and steel posts over parked cars and tyres.
  // ref: SV Aug 2024 (5.57407,-0.21652 h93; 5.57440,-0.21655 h143)
  shelter('ob@407.6,-3971.3', 4.0, '#6b5d4c', '#8f8d88', { roof: 'skillion', module: 4.0, colW: 0.2, fascia: 0.3, fasciaColour: '#7a6e60', pitch: 0.1, eaves: 0.6 }),
  // A row of provision and drinks shops (blue and green timber fronts, an orange container) under a deep rusty sheet
  // verandah on timber posts. ref: SV Aug 2024 (5.57381,-0.21648 h46; 5.57398,-0.21651 h142)
  lockups('ob@402.4,-3998.4', { facing: 263 }, '#8e8d80', ['#3f6e8a', '#4f7a4f', '#b0522f'], '#86634c', { h: 3.0, module: 3.0, closed: 0.3,
    eaves: 1.8, posts: '#6b5a48' }),
  // The market by the Circle footbridge: stalls under umbrellas and tarpaulins in front of the market halls, no
  // building. ref: SV Oct 2024 (5.57153,-0.21605 h230; 5.57180,-0.21612 h187)
  skip('ob@428.2,-4266.3', 'market stalls under umbrellas and tarpaulins, not a building'),
  // A building going up beside the C.K. Blessing block: two storeys of bare concrete frame on timber props.
  // ref: SV Oct 2024 (5.57115,-0.21594 h276; 5.57081,-0.21593 h325)
  frame('ob@429.7,-4298.4', 2),
  // An old two-storey row of shops below the Circle flyover: dirty white render, a balustraded parapet of concrete
  // balusters, wide steel-framed windows between plain piers upstairs, a thin slab over the shops (the signboards left
  // out). ref: SV Oct 2024 (5.57093,-0.21582 h94; 5.57122,-0.21591 h139)
  bld('ob@486.9,-4315.7', '', { floors: 2, groundH: 4.0, floorH: 3.6, wall: '#e2dccf', trim: '#d4cdbf', pilasters: true, win: 'clear', winW: 3.0, winH: 1.8,
    sill: 0.7, module: 4.2, frame: '#3b3d3f', front: { facing: 256 }, shops: true, shutters: ['#8d9196', '#b5b8bb'], canopy: { depth: 0.8, colour: '#d4cdbf' },
    parapet: 0.3,
    extra: { roof: { parapet: 0.3, coping: '#d4cdbf', crown: { h: 0.9, inset: 0.05, skin: { kind: 'open', module: 1.2, colW: 0.18, colour: '#d4cdbf', fascia: 0.15, fasciaColour: '#d4cdbf' } } } } }),
  // Circle market: rows of timber stalls under long rusty-red gabled sheet roofs (seen best from the flyover).
  // ref: SV Oct 2024 (5.57040,-0.21562 h75; 5.57015,-0.21562 h23)
  shed('ob@507.3,-4369.8', '', 3.2, '#8b7b64', '#8a4c3e', { roof: 'gable', wallMat: 'block', pitch: 0.25 }),
];
